;; dm_lz4_simd.wat - Pure hand-written WAT + WebAssembly SIMD128
;; LZ4 block codec (standard raw LZ4 block format, no frame header).
;;
;; Exports:
;;   memory (5 pages = 320 KiB; hash table for lz4_compress_fast lives at
;;           [262144, 278528), i.e. 0x40000..0x44000, 4096 x i32 entries)
;;   lz4_decompress(src, src_len, dst, dst_cap) -> out_len_or_neg1_err
;;     Decodes a raw LZ4 block using v128 16-byte SIMD128 copy fast paths
;;     for literals and non-overlapping matches (offset >= 16).
;;     Handles overlapping matches (offset 1..15) byte-by-byte.
;;     Returns decompressed byte count on success, -1 on error/truncation.
;;   lz4_compress_fast(src, src_len, dst, dst_cap) -> out_len_or_neg1_err
;;     Compresses src[0..src_len) into a raw LZ4 block at dst[0..dst_cap)
;;     using a 4096-entry direct-mapped hash table and v128 16-byte SIMD128
;;     copy fast paths for literals.
;;     Returns compressed byte count on success (0 when src_len == 0),
;;     -1 if dst_cap is insufficient.

(module
  ;; 5 pages: pages 0..3 free for caller I/O buffers; page 4 offset 0..16383
  ;; holds the internal 4096-entry i32 hash table (0x40000..0x44000).
  (memory (export "memory") 5)

  ;; Copy len bytes from src to dst using v128 16-byte SIMD128 chunks + scalar tail.
  (func $copy_bytes_simd
    (param $dst i32) (param $src i32) (param $len i32)
    (local $i i32)

    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (v128.store align=1
          (i32.add (local.get $dst) (local.get $i))
          (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    (block $tail_done
      (loop $tail
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (i32.store8
          (i32.add (local.get $dst) (local.get $i))
          (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $tail))))

  ;; Emit length extension bytes (255 ... remainder) for LZ4 token fields.
  (func $emit_len_ext
    (param $dst i32) (param $dst_pos i32) (param $dst_cap i32) (param $extra i32)
    (result i32)
    (block $done
      (loop $lp
        (if (i32.ge_u (local.get $dst_pos) (local.get $dst_cap))
          (then (return (i32.const -1))))
        (if (i32.ge_u (local.get $extra) (i32.const 255))
          (then
            (i32.store8 (i32.add (local.get $dst) (local.get $dst_pos)) (i32.const 255))
            (local.set $dst_pos (i32.add (local.get $dst_pos) (i32.const 1)))
            (local.set $extra (i32.sub (local.get $extra) (i32.const 255)))
            (br $lp))
          (else
            (i32.store8 (i32.add (local.get $dst) (local.get $dst_pos)) (local.get $extra))
            (local.set $dst_pos (i32.add (local.get $dst_pos) (i32.const 1)))
            (br $done)))))
    (local.get $dst_pos))

  ;; LZ4 raw block decompressor.
  (func (export "lz4_decompress")
    (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_cap i32)
    (result i32)
    (local $sp i32)
    (local $dp i32)
    (local $token i32)
    (local $lit_len i32)
    (local $match_len i32)
    (local $offset i32)
    (local $b i32)
    (local $match_src i32)
    (local $i i32)

    (if (i32.lt_s (local.get $src_len) (i32.const 0))
      (then (return (i32.const -1))))
    (if (i32.eqz (local.get $src_len))
      (then (return (i32.const 0))))

    (local.set $sp (i32.const 0))
    (local.set $dp (i32.const 0))

    (block $done
      (loop $seq
        (if (i32.ge_u (local.get $sp) (local.get $src_len))
          (then (br $done)))

        (local.set $token (i32.load8_u (i32.add (local.get $src) (local.get $sp))))
        (local.set $sp (i32.add (local.get $sp) (i32.const 1)))

        ;; Literal length.
        (local.set $lit_len (i32.shr_u (local.get $token) (i32.const 4)))
        (if (i32.eq (local.get $lit_len) (i32.const 15))
          (then
            (block $ll_done
              (loop $ll_lp
                (if (i32.ge_u (local.get $sp) (local.get $src_len))
                  (then (return (i32.const -1))))
                (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $sp))))
                (local.set $sp (i32.add (local.get $sp) (i32.const 1)))
                (local.set $lit_len (i32.add (local.get $lit_len) (local.get $b)))
                (br_if $ll_lp (i32.eq (local.get $b) (i32.const 255)))))))

        ;; Bounds check literal copy.
        (if (i32.gt_u (local.get $lit_len) (i32.sub (local.get $src_len) (local.get $sp)))
          (then (return (i32.const -1))))
        (if (i32.gt_u (local.get $lit_len) (i32.sub (local.get $dst_cap) (local.get $dp)))
          (then (return (i32.const -1))))

        ;; Copy literals (v128 fast path).
        (call $copy_bytes_simd
          (i32.add (local.get $dst) (local.get $dp))
          (i32.add (local.get $src) (local.get $sp))
          (local.get $lit_len))
        (local.set $sp (i32.add (local.get $sp) (local.get $lit_len)))
        (local.set $dp (i32.add (local.get $dp) (local.get $lit_len)))

        ;; End of block after final literal run.
        (if (i32.ge_u (local.get $sp) (local.get $src_len))
          (then (br $done)))

        ;; Read 2-byte LE match offset.
        (if (i32.lt_u (i32.sub (local.get $src_len) (local.get $sp)) (i32.const 2))
          (then (return (i32.const -1))))
        (local.set $offset
          (i32.or
            (i32.load8_u (i32.add (local.get $src) (local.get $sp)))
            (i32.shl (i32.load8_u (i32.add (i32.add (local.get $src) (local.get $sp)) (i32.const 1))) (i32.const 8))))
        (local.set $sp (i32.add (local.get $sp) (i32.const 2)))

        (if (i32.or (i32.eqz (local.get $offset)) (i32.gt_u (local.get $offset) (local.get $dp)))
          (then (return (i32.const -1))))

        ;; Match length.
        (local.set $match_len (i32.add (i32.and (local.get $token) (i32.const 0x0f)) (i32.const 4)))
        (if (i32.eq (i32.and (local.get $token) (i32.const 0x0f)) (i32.const 15))
          (then
            (block $ml_done
              (loop $ml_lp
                (if (i32.ge_u (local.get $sp) (local.get $src_len))
                  (then (return (i32.const -1))))
                (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $sp))))
                (local.set $sp (i32.add (local.get $sp) (i32.const 1)))
                (local.set $match_len (i32.add (local.get $match_len) (local.get $b)))
                (br_if $ml_lp (i32.eq (local.get $b) (i32.const 255)))))))

        (if (i32.gt_u (local.get $match_len) (i32.sub (local.get $dst_cap) (local.get $dp)))
          (then (return (i32.const -1))))

        (local.set $match_src (i32.sub (i32.add (local.get $dst) (local.get $dp)) (local.get $offset)))
        (if (i32.ge_u (local.get $offset) (i32.const 16))
          (then
            ;; Non-overlapping match: v128 16-byte copy fast path.
            (call $copy_bytes_simd
              (i32.add (local.get $dst) (local.get $dp))
              (local.get $match_src)
              (local.get $match_len)))
          (else
            ;; Overlapping match (offset 1..15): byte-by-byte forward copy preserves RLE semantics.
            (local.set $i (i32.const 0))
            (block $ov_done
              (loop $ov_lp
                (br_if $ov_done (i32.ge_u (local.get $i) (local.get $match_len)))
                (i32.store8
                  (i32.add (i32.add (local.get $dst) (local.get $dp)) (local.get $i))
                  (i32.load8_u (i32.add (local.get $match_src) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br $ov_lp)))))

        (local.set $dp (i32.add (local.get $dp) (local.get $match_len)))
        (br $seq)))

    (local.get $dp))

  ;; LZ4 raw block compressor (fast direct-mapped 4096-entry hash table at 0x40000).
  (func (export "lz4_compress_fast")
    (param $src i32) (param $src_len i32) (param $dst i32) (param $dst_cap i32)
    (result i32)
    (local $ht_base i32)
    (local $v_neg1 v128)
    (local $i i32)
    (local $ip i32)
    (local $anchor i32)
    (local $dp i32)
    (local $mf_limit i32)
    (local $match_limit i32)
    (local $seq_val i32)
    (local $h i32)
    (local $ref i32)
    (local $lit_len i32)
    (local $match_len i32)
    (local $tok_lit i32)
    (local $tok_ml i32)
    (local $token i32)
    (local $offset i32)
    (local $va v128)
    (local $vb v128)
    (local $diff i32)

    (if (i32.lt_s (local.get $src_len) (i32.const 0))
      (then (return (i32.const -1))))
    (if (i32.eqz (local.get $src_len))
      (then (return (i32.const 0))))

    (local.set $ht_base (i32.const 0x40000))
    (local.set $dp (i32.const 0))
    (local.set $anchor (i32.const 0))

    ;; Inputs shorter than 13 bytes emit as a single literal run (standard LZ4 rule).
    (if (i32.lt_u (local.get $src_len) (i32.const 13))
      (then
        (if (i32.ge_u (local.get $dp) (local.get $dst_cap))
          (then (return (i32.const -1))))
        (i32.store8 (local.get $dst) (i32.shl (local.get $src_len) (i32.const 4)))
        (local.set $dp (i32.const 1))
        (if (i32.gt_u (local.get $src_len) (i32.sub (local.get $dst_cap) (local.get $dp)))
          (then (return (i32.const -1))))
        (call $copy_bytes_simd (i32.add (local.get $dst) (local.get $dp)) (local.get $src) (local.get $src_len))
        (return (i32.add (local.get $dp) (local.get $src_len)))))

    ;; Clear 16 KiB hash table (4096 x i32) to -1 using v128 stores.
    (local.set $v_neg1 (i32x4.splat (i32.const -1)))
    (local.set $i (i32.const 0))
    (block $clr_done
      (loop $clr
        (br_if $clr_done (i32.ge_u (local.get $i) (i32.const 16384)))
        (v128.store align=4 (i32.add (local.get $ht_base) (local.get $i)) (local.get $v_neg1))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $clr)))

    (local.set $mf_limit (i32.sub (local.get $src_len) (i32.const 12)))
    (local.set $match_limit (i32.sub (local.get $src_len) (i32.const 5)))
    (local.set $ip (i32.const 0))

    (block $main_done
      (loop $main
        (br_if $main_done (i32.gt_u (local.get $ip) (local.get $mf_limit)))

        (local.set $seq_val (i32.load align=1 (i32.add (local.get $src) (local.get $ip))))
        (local.set $h
          (i32.and
            (i32.shr_u (i32.mul (local.get $seq_val) (i32.const 0x9e3779b1)) (i32.const 20))
            (i32.const 0xfff)))
        (local.set $ref (i32.load align=4 (i32.add (local.get $ht_base) (i32.shl (local.get $h) (i32.const 2)))))
        (i32.store align=4 (i32.add (local.get $ht_base) (i32.shl (local.get $h) (i32.const 2))) (local.get $ip))

        (if (i32.and
              (i32.ge_s (local.get $ref) (i32.const 0))
              (i32.and
                (i32.le_u (i32.sub (local.get $ip) (local.get $ref)) (i32.const 65535))
                (i32.eq (i32.load align=1 (i32.add (local.get $src) (local.get $ref))) (local.get $seq_val))))
          (then
            ;; Found a >= 4-byte match. Extend match length (v128 fast path).
            (local.set $match_len (i32.const 4))
            (block $ext_simd_done
              (loop $ext_simd
                (br_if $ext_simd_done
                  (i32.lt_u
                    (i32.sub (local.get $match_limit) (i32.add (local.get $ip) (local.get $match_len)))
                    (i32.const 16)))
                (local.set $va
                  (v128.load align=1 (i32.add (local.get $src) (i32.add (local.get $ip) (local.get $match_len)))))
                (local.set $vb
                  (v128.load align=1 (i32.add (local.get $src) (i32.add (local.get $ref) (local.get $match_len)))))
                (local.set $diff
                  (i32.xor (i8x16.bitmask (i8x16.eq (local.get $va) (local.get $vb))) (i32.const 0xffff)))
                (if (local.get $diff)
                  (then
                    (local.set $match_len (i32.add (local.get $match_len) (i32.ctz (local.get $diff))))
                    (br $ext_simd_done)))
                (local.set $match_len (i32.add (local.get $match_len) (i32.const 16)))
                (br $ext_simd)))

            ;; Scalar tail for match extension up to match_limit.
            (block $ext_done
              (loop $ext
                (br_if $ext_done (i32.ge_u (i32.add (local.get $ip) (local.get $match_len)) (local.get $match_limit)))
                (if (i32.ne
                      (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $ip) (local.get $match_len))))
                      (i32.load8_u (i32.add (local.get $src) (i32.add (local.get $ref) (local.get $match_len)))))
                  (then (br $ext_done)))
                (local.set $match_len (i32.add (local.get $match_len) (i32.const 1)))
                (br $ext)))

            ;; Encode token byte.
            (local.set $lit_len (i32.sub (local.get $ip) (local.get $anchor)))
            (local.set $tok_lit
              (select (i32.const 15) (local.get $lit_len) (i32.ge_u (local.get $lit_len) (i32.const 15))))
            (local.set $tok_ml
              (select (i32.const 15) (i32.sub (local.get $match_len) (i32.const 4))
                (i32.ge_u (i32.sub (local.get $match_len) (i32.const 4)) (i32.const 15))))
            (local.set $token (i32.or (i32.shl (local.get $tok_lit) (i32.const 4)) (local.get $tok_ml)))

            (if (i32.ge_u (local.get $dp) (local.get $dst_cap))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $dp)) (local.get $token))
            (local.set $dp (i32.add (local.get $dp) (i32.const 1)))

            ;; Extra literal length bytes.
            (if (i32.eq (local.get $tok_lit) (i32.const 15))
              (then
                (local.set $dp
                  (call $emit_len_ext (local.get $dst) (local.get $dp) (local.get $dst_cap)
                    (i32.sub (local.get $lit_len) (i32.const 15))))
                (if (i32.lt_s (local.get $dp) (i32.const 0))
                  (then (return (i32.const -1))))))

            ;; Copy literals (v128 fast path).
            (if (i32.gt_u (local.get $lit_len) (i32.sub (local.get $dst_cap) (local.get $dp)))
              (then (return (i32.const -1))))
            (call $copy_bytes_simd
              (i32.add (local.get $dst) (local.get $dp))
              (i32.add (local.get $src) (local.get $anchor))
              (local.get $lit_len))
            (local.set $dp (i32.add (local.get $dp) (local.get $lit_len)))

            ;; Write 2-byte LE match offset.
            (if (i32.lt_u (i32.sub (local.get $dst_cap) (local.get $dp)) (i32.const 2))
              (then (return (i32.const -1))))
            (local.set $offset (i32.sub (local.get $ip) (local.get $ref)))
            (i32.store8 (i32.add (local.get $dst) (local.get $dp)) (i32.and (local.get $offset) (i32.const 0xff)))
            (i32.store8 (i32.add (i32.add (local.get $dst) (local.get $dp)) (i32.const 1))
              (i32.and (i32.shr_u (local.get $offset) (i32.const 8)) (i32.const 0xff)))
            (local.set $dp (i32.add (local.get $dp) (i32.const 2)))

            ;; Extra match length bytes.
            (if (i32.eq (local.get $tok_ml) (i32.const 15))
              (then
                (local.set $dp
                  (call $emit_len_ext (local.get $dst) (local.get $dp) (local.get $dst_cap)
                    (i32.sub (local.get $match_len) (i32.const 19))))
                (if (i32.lt_s (local.get $dp) (i32.const 0))
                  (then (return (i32.const -1))))))

            (local.set $ip (i32.add (local.get $ip) (local.get $match_len)))
            (local.set $anchor (local.get $ip))
            (br $main)))

        (local.set $ip (i32.add (local.get $ip) (i32.const 1)))
        (br $main)))

    ;; Emit trailing literals.
    (local.set $lit_len (i32.sub (local.get $src_len) (local.get $anchor)))
    (local.set $tok_lit
      (select (i32.const 15) (local.get $lit_len) (i32.ge_u (local.get $lit_len) (i32.const 15))))
    (if (i32.ge_u (local.get $dp) (local.get $dst_cap))
      (then (return (i32.const -1))))
    (i32.store8 (i32.add (local.get $dst) (local.get $dp)) (i32.shl (local.get $tok_lit) (i32.const 4)))
    (local.set $dp (i32.add (local.get $dp) (i32.const 1)))
    (if (i32.eq (local.get $tok_lit) (i32.const 15))
      (then
        (local.set $dp
          (call $emit_len_ext (local.get $dst) (local.get $dp) (local.get $dst_cap)
            (i32.sub (local.get $lit_len) (i32.const 15))))
        (if (i32.lt_s (local.get $dp) (i32.const 0))
          (then (return (i32.const -1))))))
    (if (i32.gt_u (local.get $lit_len) (i32.sub (local.get $dst_cap) (local.get $dp)))
      (then (return (i32.const -1))))
    (call $copy_bytes_simd
      (i32.add (local.get $dst) (local.get $dp))
      (i32.add (local.get $src) (local.get $anchor))
      (local.get $lit_len))
    (i32.add (local.get $dp) (local.get $lit_len)))
)
