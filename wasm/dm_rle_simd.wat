;; dm_rle_simd.wat - Pure hand-written WAT + WebAssembly SIMD128
;; PackBits-style run-length codec with v128 16-byte run detection and fill.
;;
;; Memory layout:
;;   4 pages (256 KiB); no internal scratch region required.
;;
;; Wire format:
;;   Header byte h:
;;     0x80..0xff : run of ((h & 0x7f) + 3) copies of the single next byte (3..130 bytes)
;;     0x00..0x7f : literal copy of (h + 1) following bytes (1..128 bytes)
;;
;; Exports:
;;   memory
;;   rle_encode(src, len, dst, cap) -> i32
;;     Returns encoded byte count, 0 for len == 0, or -1 on negative args / cap overflow.
;;   rle_decode(src, len, dst, cap) -> i32
;;     Returns decoded byte count, 0 for len == 0, or -1 on negative args,
;;     truncated input, or cap overflow.

(module
  (memory (export "memory") 4)

  ;; Count contiguous bytes equal to b starting at src + pos, capped at max_run.
  (func $count_run
    (param $ptr i32) (param $max_run i32) (param $b i32)
    (result i32)
    (local $v_b v128)
    (local $n i32)
    (local $mask i32)
    (local $neq i32)

    (local.set $v_b (i8x16.splat (local.get $b)))
    (local.set $n (i32.const 0))

    ;; 16-byte SIMD128 run scan.
    (block $v_done
      (loop $v_lp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $max_run) (local.get $n)) (i32.const 16)))
        (local.set $mask
          (i8x16.bitmask
            (i8x16.eq (v128.load align=1 (i32.add (local.get $ptr) (local.get $n))) (local.get $v_b))))
        (if (i32.ne (local.get $mask) (i32.const 0xffff))
          (then
            (local.set $neq (i32.xor (local.get $mask) (i32.const 0xffff)))
            (return (i32.add (local.get $n) (i32.ctz (local.get $neq))))))
        (local.set $n (i32.add (local.get $n) (i32.const 16)))
        (br $v_lp)))

    ;; Scalar tail (0..15 bytes).
    (block $t_done
      (loop $t_lp
        (br_if $t_done (i32.ge_u (local.get $n) (local.get $max_run)))
        (br_if $t_done (i32.ne (i32.load8_u (i32.add (local.get $ptr) (local.get $n))) (local.get $b)))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $t_lp)))

    (local.get $n))

  ;; Encode src[0..len) to dst[0..cap).
  (func (export "rle_encode")
    (param $src i32) (param $len i32) (param $dst i32) (param $cap i32)
    (result i32)
    (local $in_pos i32)
    (local $out_pos i32)
    (local $rem i32)
    (local $max_run i32)
    (local $b i32)
    (local $run i32)
    (local $lit_start i32)
    (local $lit_len i32)
    (local $k i32)

    (if (i32.or (i32.lt_s (local.get $len) (i32.const 0))
                (i32.lt_s (local.get $cap) (i32.const 0)))
      (then (return (i32.const -1))))
    (if (i32.eq (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $in_pos) (local.get $len)))
        (local.set $rem (i32.sub (local.get $len) (local.get $in_pos)))
        (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $in_pos))))
        (local.set $max_run (select (i32.const 130) (local.get $rem) (i32.gt_u (local.get $rem) (i32.const 130))))
        (local.set $run (call $count_run (i32.add (local.get $src) (local.get $in_pos)) (local.get $max_run) (local.get $b)))

        (if (i32.ge_u (local.get $run) (i32.const 3))
          (then
            ;; Emit run token: [0x80 | (run - 3), byte]
            (if (i32.gt_u (i32.add (local.get $out_pos) (i32.const 2)) (local.get $cap))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $out_pos))
              (i32.or (i32.const 0x80) (i32.sub (local.get $run) (i32.const 3))))
            (i32.store8 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (i32.const 1))) (local.get $b))
            (local.set $out_pos (i32.add (local.get $out_pos) (i32.const 2)))
            (local.set $in_pos (i32.add (local.get $in_pos) (local.get $run))))
          (else
            ;; Accumulate literals until next run >= 3 or lit_len == 128.
            (local.set $lit_start (local.get $in_pos))
            (local.set $lit_len (i32.const 0))
            (block $lit_done
              (loop $lit_lp
                (br_if $lit_done (i32.ge_u (local.get $in_pos) (local.get $len)))
                (br_if $lit_done (i32.ge_u (local.get $lit_len) (i32.const 128)))
                (local.set $rem (i32.sub (local.get $len) (local.get $in_pos)))
                (if (i32.ge_u (local.get $rem) (i32.const 3))
                  (then
                    (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $in_pos))))
                    (if (i32.and
                          (i32.eq (local.get $b) (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $in_pos) (i32.const 1)))))
                          (i32.eq (local.get $b) (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $in_pos) (i32.const 2))))))
                      (then (br $lit_done)))))
                (local.set $in_pos (i32.add (local.get $in_pos) (i32.const 1)))
                (local.set $lit_len (i32.add (local.get $lit_len) (i32.const 1)))
                (br $lit_lp)))

            ;; Emit literal token: [lit_len - 1, bytes...]
            (if (i32.gt_u (i32.add (i32.add (local.get $out_pos) (i32.const 1)) (local.get $lit_len)) (local.get $cap))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $out_pos))
              (i32.sub (local.get $lit_len) (i32.const 1)))
            (local.set $out_pos (i32.add (local.get $out_pos) (i32.const 1)))

            ;; Copy literals (16-byte SIMD chunks + scalar tail).
            (local.set $k (i32.const 0))
            (block $cpv_done
              (loop $cpv
                (br_if $cpv_done (i32.lt_u (i32.sub (local.get $lit_len) (local.get $k)) (i32.const 16)))
                (v128.store align=1 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k)))
                  (v128.load align=1 (i32.add (local.get $src) (i32.add (local.get $lit_start) (local.get $k)))))
                (local.set $k (i32.add (local.get $k) (i32.const 16)))
                (br $cpv)))
            (block $cpt_done
              (loop $cpt
                (br_if $cpt_done (i32.ge_u (local.get $k) (local.get $lit_len)))
                (i32.store8 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k)))
                  (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $lit_start) (local.get $k)))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $cpt)))
            (local.set $out_pos (i32.add (local.get $out_pos) (local.get $lit_len)))))

        (br $lp)))

    (local.get $out_pos))

  ;; Decode src[0..len) into dst[0..cap).
  (func (export "rle_decode")
    (param $src i32) (param $len i32) (param $dst i32) (param $cap i32)
    (result i32)
    (local $in_pos i32)
    (local $out_pos i32)
    (local $hdr i32)
    (local $count i32)
    (local $b i32)
    (local $v_b v128)
    (local $k i32)

    (if (i32.or (i32.lt_s (local.get $len) (i32.const 0))
                (i32.lt_s (local.get $cap) (i32.const 0)))
      (then (return (i32.const -1))))
    (if (i32.eq (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $in_pos) (local.get $len)))
        (local.set $hdr (i32.load8_u (i32.add (local.get $src) (local.get $in_pos))))
        (local.set $in_pos (i32.add (local.get $in_pos) (i32.const 1)))

        (if (i32.and (local.get $hdr) (i32.const 0x80))
          (then
            ;; Run token: need 1 value byte.
            (if (i32.ge_u (local.get $in_pos) (local.get $len))
              (then (return (i32.const -1))))
            (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $in_pos))))
            (local.set $in_pos (i32.add (local.get $in_pos) (i32.const 1)))
            (local.set $count (i32.add (i32.and (local.get $hdr) (i32.const 0x7f)) (i32.const 3)))
            (if (i32.gt_u (i32.add (local.get $out_pos) (local.get $count)) (local.get $cap))
              (then (return (i32.const -1))))

            ;; Fill with v128 16-byte stores + scalar tail.
            (local.set $v_b (i8x16.splat (local.get $b)))
            (local.set $k (i32.const 0))
            (block $fv_done
              (loop $fv
                (br_if $fv_done (i32.lt_u (i32.sub (local.get $count) (local.get $k)) (i32.const 16)))
                (v128.store align=1 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k))) (local.get $v_b))
                (local.set $k (i32.add (local.get $k) (i32.const 16)))
                (br $fv)))
            (block $ft_done
              (loop $ft
                (br_if $ft_done (i32.ge_u (local.get $k) (local.get $count)))
                (i32.store8 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k))) (local.get $b))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $ft)))
            (local.set $out_pos (i32.add (local.get $out_pos) (local.get $count))))
          (else
            ;; Literal token: need (hdr + 1) source bytes.
            (local.set $count (i32.add (local.get $hdr) (i32.const 1)))
            (if (i32.gt_u (i32.add (local.get $in_pos) (local.get $count)) (local.get $len))
              (then (return (i32.const -1))))
            (if (i32.gt_u (i32.add (local.get $out_pos) (local.get $count)) (local.get $cap))
              (then (return (i32.const -1))))

            (local.set $k (i32.const 0))
            (block $lv_done
              (loop $lv
                (br_if $lv_done (i32.lt_u (i32.sub (local.get $count) (local.get $k)) (i32.const 16)))
                (v128.store align=1 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k)))
                  (v128.load align=1 (i32.add (local.get $src) (i32.add (local.get $in_pos) (local.get $k)))))
                (local.set $k (i32.add (local.get $k) (i32.const 16)))
                (br $lv)))
            (block $lt_done
              (loop $lt
                (br_if $lt_done (i32.ge_u (local.get $k) (local.get $count)))
                (i32.store8 (i32.add (local.get $dst) (i32.add (local.get $out_pos) (local.get $k)))
                  (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $in_pos) (local.get $k)))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $lt)))
            (local.set $in_pos (i32.add (local.get $in_pos) (local.get $count)))
            (local.set $out_pos (i32.add (local.get $out_pos) (local.get $count)))))

        (br $lp)))

    (local.get $out_pos))
)
