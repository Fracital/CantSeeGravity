;; dm_token_simd.wat - Pure hand-written WAT + WebAssembly SIMD128
;; Fast token estimator and 4-way delimiter scanner.
;;
;; Memory layout:
;;   4 pages (256 KiB); no internal scratch region required.
;;
;; Exports:
;;   memory
;;   count_tokens_fast(ptr, len) -> i32
;;     Estimates token count in ptr[0..len) using v128 byte classification:
;;       whitespace : byte <= 0x20 (space, tab, LF, CR, control chars)
;;       word       : [A-Za-z0-9_] or byte >= 0x80
;;       symbol     : all remaining ASCII punctuation/operator bytes
;;     Counts each contiguous word run as 1 token and each symbol byte as 1 token.
;;     Returns 0 when len <= 0.
;;   find_delim4(ptr, len, c0, c1, c2, c3) -> i32
;;     Scans ptr[0..len) with v128 for the first occurrence of any of
;;     (c0 & 0xff), (c1 & 0xff), (c2 & 0xff), (c3 & 0xff).
;;     Returns the byte offset in [0, len), or -1 if not found (or len <= 0).

(module
  (memory (export "memory") 4)

  (global $v_ws_max v128 (v128.const i8x16 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20))
  (global $v_0x20   v128 (v128.const i8x16 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20 0x20))
  (global $v_a      v128 (v128.const i8x16 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97))
  (global $v_25     v128 (v128.const i8x16 25 25 25 25 25 25 25 25 25 25 25 25 25 25 25 25))
  (global $v_0      v128 (v128.const i8x16 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48))
  (global $v_9      v128 (v128.const i8x16 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9))
  (global $v_us     v128 (v128.const i8x16 95 95 95 95 95 95 95 95 95 95 95 95 95 95 95 95))
  (global $v_0x7f   v128 (v128.const i8x16 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f 0x7f))

  ;; Fast v128 word-run + symbol token counter.
  (func (export "count_tokens_fast")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $count i32)
    (local $prev_word i32)
    (local $v v128)
    (local $v_ws v128)
    (local $v_alpha v128)
    (local $v_digit v128)
    (local $v_word v128)
    (local $v_sym v128)
    (local $wm i32)
    (local $sm i32)
    (local $starts i32)
    (local $b i32)
    (local $is_w i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $v (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))

        ;; ws: b <= 0x20
        (local.set $v_ws (i8x16.le_u (local.get $v) (global.get $v_ws_max)))

        ;; alpha: ((b | 0x20) - 'a') <= 25
        (local.set $v_alpha
          (i8x16.le_u
            (i8x16.sub (v128.or (local.get $v) (global.get $v_0x20)) (global.get $v_a))
            (global.get $v_25)))

        ;; digit: (b - '0') <= 9
        (local.set $v_digit
          (i8x16.le_u (i8x16.sub (local.get $v) (global.get $v_0)) (global.get $v_9)))

        ;; word: alpha | digit | '_' | (b > 0x7f)
        (local.set $v_word
          (v128.or
            (v128.or (local.get $v_alpha) (local.get $v_digit))
            (v128.or
              (i8x16.eq (local.get $v) (global.get $v_us))
              (i8x16.gt_u (local.get $v) (global.get $v_0x7f)))))

        ;; sym: !(ws | word)
        (local.set $v_sym
          (v128.not (v128.or (local.get $v_ws) (local.get $v_word))))

        (local.set $wm (i8x16.bitmask (local.get $v_word)))
        (local.set $sm (i8x16.bitmask (local.get $v_sym)))

        ;; word starts = wm & ~((wm << 1) | prev_word)
        (local.set $starts
          (i32.and
            (local.get $wm)
            (i32.xor
              (i32.or (i32.shl (local.get $wm) (i32.const 1)) (local.get $prev_word))
              (i32.const -1))))

        (local.set $count
          (i32.add (local.get $count)
            (i32.add (i32.popcnt (local.get $starts)) (i32.popcnt (local.get $sm)))))
        (local.set $prev_word (i32.and (i32.shr_u (local.get $wm) (i32.const 15)) (i32.const 1)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail (0..15 bytes).
    (block $tail_done
      (loop $tail
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.le_u (local.get $b) (i32.const 0x20))
          (then
            (local.set $prev_word (i32.const 0)))
          (else
            (local.set $is_w
              (i32.or
                (i32.or
                  (i32.le_u
                    (i32.and (i32.sub (i32.or (local.get $b) (i32.const 0x20)) (i32.const 97)) (i32.const 0xff))
                    (i32.const 25))
                  (i32.le_u
                    (i32.and (i32.sub (local.get $b) (i32.const 48)) (i32.const 0xff))
                    (i32.const 9)))
                (i32.or
                  (i32.eq (local.get $b) (i32.const 95))
                  (i32.gt_u (local.get $b) (i32.const 0x7f)))))
            (if (local.get $is_w)
              (then
                (if (i32.eqz (local.get $prev_word))
                  (then (local.set $count (i32.add (local.get $count) (i32.const 1)))))
                (local.set $prev_word (i32.const 1)))
              (else
                (local.set $count (i32.add (local.get $count) (i32.const 1)))
                (local.set $prev_word (i32.const 0))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $tail)))

    (local.get $count))

  ;; 4-way delimiter scan returning offset of first match in [0, len), or -1.
  (func (export "find_delim4")
    (param $ptr i32) (param $len i32)
    (param $c0 i32) (param $c1 i32) (param $c2 i32) (param $c3 i32)
    (result i32)
    (local $b0 i32) (local $b1 i32) (local $b2 i32) (local $b3 i32)
    (local $v0 v128) (local $v1 v128) (local $v2 v128) (local $v3 v128)
    (local $v v128)
    (local $m v128)
    (local $mask i32)
    (local $i i32)
    (local $b i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const -1))))

    (local.set $b0 (i32.and (local.get $c0) (i32.const 0xff)))
    (local.set $b1 (i32.and (local.get $c1) (i32.const 0xff)))
    (local.set $b2 (i32.and (local.get $c2) (i32.const 0xff)))
    (local.set $b3 (i32.and (local.get $c3) (i32.const 0xff)))

    (local.set $v0 (i8x16.splat (local.get $b0)))
    (local.set $v1 (i8x16.splat (local.get $b1)))
    (local.set $v2 (i8x16.splat (local.get $b2)))
    (local.set $v3 (i8x16.splat (local.get $b3)))

    ;; 16-byte SIMD128 scan across all 4 delimiters simultaneously.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $v (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $m
          (v128.or
            (v128.or (i8x16.eq (local.get $v) (local.get $v0))
                     (i8x16.eq (local.get $v) (local.get $v1)))
            (v128.or (i8x16.eq (local.get $v) (local.get $v2))
                     (i8x16.eq (local.get $v) (local.get $v3)))))
        (local.set $mask (i8x16.bitmask (local.get $m)))
        (if (local.get $mask)
          (then (return (i32.add (local.get $i) (i32.ctz (local.get $mask))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail (0..15 bytes).
    (block $tail_done
      (loop $tail
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.or
              (i32.or (i32.eq (local.get $b) (local.get $b0))
                      (i32.eq (local.get $b) (local.get $b1)))
              (i32.or (i32.eq (local.get $b) (local.get $b2))
                      (i32.eq (local.get $b) (local.get $b3))))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $tail)))

    (i32.const -1))
)
