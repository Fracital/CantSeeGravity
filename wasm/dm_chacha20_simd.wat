;; dm_chacha20_simd.wat - Pure hand-written WAT + WebAssembly SIMD128
;; RFC 8439 section 2.4.2 ChaCha20 XOR stream cipher.
;;
;; Exports:
;;   memory (5 pages = 320 KiB; internal 64-byte keystream/state scratch lives
;;           at [262144, 262208), i.e. 0x40000..0x40040)
;;   chacha20_xor(key_ptr, nonce_ptr, counter, in_ptr, len, out_ptr) -> bytes_written
;;     key_ptr   : 32-byte key (little-endian words)
;;     nonce_ptr : 12-byte nonce (little-endian words)
;;     counter   : 32-bit initial block counter (RFC 8439 section 2.3/2.4.2)
;;     in_ptr    : input plaintext/ciphertext buffer of len bytes
;;     len       : byte count to XOR (returns 0 if len <= 0)
;;     out_ptr   : output buffer (in-place out_ptr == in_ptr is safe)
;;
;; Maps the 4x4 ChaCha20 state matrix to four v128 (i32x4) row vectors so
;; column and diagonal quarter-rounds execute all 4 lanes in parallel.

(module
  ;; 5 pages: pages 0..3 free for caller I/O buffers; 0x40000..0x40040 is scratch.
  (memory (export "memory") 5)

  (func $rotl16 (param $v v128) (result v128)
    (v128.or
      (i32x4.shl (local.get $v) (i32.const 16))
      (i32x4.shr_u (local.get $v) (i32.const 16))))

  (func $rotl12 (param $v v128) (result v128)
    (v128.or
      (i32x4.shl (local.get $v) (i32.const 12))
      (i32x4.shr_u (local.get $v) (i32.const 20))))

  (func $rotl8 (param $v v128) (result v128)
    (v128.or
      (i32x4.shl (local.get $v) (i32.const 8))
      (i32x4.shr_u (local.get $v) (i32.const 24))))

  (func $rotl7 (param $v v128) (result v128)
    (v128.or
      (i32x4.shl (local.get $v) (i32.const 7))
      (i32x4.shr_u (local.get $v) (i32.const 25))))

  (func (export "chacha20_xor")
    (param $key_ptr i32) (param $nonce_ptr i32) (param $counter i32)
    (param $in_ptr i32) (param $len i32) (param $out_ptr i32)
    (result i32)
    (local $scratch i32)
    (local $s0 v128)
    (local $s1 v128)
    (local $s2 v128)
    (local $s3 v128)
    (local $r0 v128)
    (local $r1 v128)
    (local $r2 v128)
    (local $r3 v128)
    (local $pos i32)
    (local $round i32)
    (local $blk_cnt i32)
    (local $n0 i32)
    (local $n1 i32)
    (local $n2 i32)
    (local $rem i32)
    (local $k i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $scratch (i32.const 0x40000))

    ;; Constant row: "expand 32-byte k" in little-endian u32 lanes.
    (local.set $s0
      (v128.const i32x4 0x61707865 0x3320646e 0x79622d32 0x6b206574))
    ;; Key rows (32 bytes = 8 little-endian u32 words).
    (local.set $s1 (v128.load align=1 (local.get $key_ptr)))
    (local.set $s2 (v128.load offset=16 align=1 (local.get $key_ptr)))
    ;; Nonce words (12 bytes = 3 little-endian u32 words).
    (local.set $n0 (i32.load align=1 (local.get $nonce_ptr)))
    (local.set $n1 (i32.load offset=4 align=1 (local.get $nonce_ptr)))
    (local.set $n2 (i32.load offset=8 align=1 (local.get $nonce_ptr)))
    (i32.store offset=4 align=4 (local.get $scratch) (local.get $n0))
    (i32.store offset=8 align=4 (local.get $scratch) (local.get $n1))
    (i32.store offset=12 align=4 (local.get $scratch) (local.get $n2))

    (local.set $blk_cnt (local.get $counter))
    (local.set $pos (i32.const 0))

    (block $done
      (loop $block_lp
        (br_if $done (i32.ge_u (local.get $pos) (local.get $len)))

        (i32.store align=4 (local.get $scratch) (local.get $blk_cnt))
        (local.set $s3 (v128.load align=4 (local.get $scratch)))

        (local.set $r0 (local.get $s0))
        (local.set $r1 (local.get $s1))
        (local.set $r2 (local.get $s2))
        (local.set $r3 (local.get $s3))

        ;; 10 double-rounds (20 ChaCha rounds).
        (local.set $round (i32.const 0))
        (loop $round_lp
          ;; Column quarter-rounds across all 4 columns in parallel.
          (local.set $r0 (i32x4.add (local.get $r0) (local.get $r1)))
          (local.set $r3 (call $rotl16 (v128.xor (local.get $r3) (local.get $r0))))
          (local.set $r2 (i32x4.add (local.get $r2) (local.get $r3)))
          (local.set $r1 (call $rotl12 (v128.xor (local.get $r1) (local.get $r2))))
          (local.set $r0 (i32x4.add (local.get $r0) (local.get $r1)))
          (local.set $r3 (call $rotl8 (v128.xor (local.get $r3) (local.get $r0))))
          (local.set $r2 (i32x4.add (local.get $r2) (local.get $r3)))
          (local.set $r1 (call $rotl7 (v128.xor (local.get $r1) (local.get $r2))))

          ;; Align diagonals vertically: r1 <<< 1 lane, r2 <<< 2 lanes, r3 <<< 3 lanes.
          (local.set $r1 (i8x16.shuffle 4 5 6 7 8 9 10 11 12 13 14 15 0 1 2 3 (local.get $r1) (local.get $r1)))
          (local.set $r2 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $r2) (local.get $r2)))
          (local.set $r3 (i8x16.shuffle 12 13 14 15 0 1 2 3 4 5 6 7 8 9 10 11 (local.get $r3) (local.get $r3)))

          ;; Diagonal quarter-rounds across all 4 diagonals in parallel.
          (local.set $r0 (i32x4.add (local.get $r0) (local.get $r1)))
          (local.set $r3 (call $rotl16 (v128.xor (local.get $r3) (local.get $r0))))
          (local.set $r2 (i32x4.add (local.get $r2) (local.get $r3)))
          (local.set $r1 (call $rotl12 (v128.xor (local.get $r1) (local.get $r2))))
          (local.set $r0 (i32x4.add (local.get $r0) (local.get $r1)))
          (local.set $r3 (call $rotl8 (v128.xor (local.get $r3) (local.get $r0))))
          (local.set $r2 (i32x4.add (local.get $r2) (local.get $r3)))
          (local.set $r1 (call $rotl7 (v128.xor (local.get $r1) (local.get $r2))))

          ;; Restore rows: r1 >>> 1 lane, r2 >>> 2 lanes, r3 >>> 3 lanes.
          (local.set $r1 (i8x16.shuffle 12 13 14 15 0 1 2 3 4 5 6 7 8 9 10 11 (local.get $r1) (local.get $r1)))
          (local.set $r2 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $r2) (local.get $r2)))
          (local.set $r3 (i8x16.shuffle 4 5 6 7 8 9 10 11 12 13 14 15 0 1 2 3 (local.get $r3) (local.get $r3)))

          (local.set $round (i32.add (local.get $round) (i32.const 1)))
          (br_if $round_lp (i32.lt_u (local.get $round) (i32.const 10))))

        ;; Feed-forward addition with initial state.
        (local.set $r0 (i32x4.add (local.get $r0) (local.get $s0)))
        (local.set $r1 (i32x4.add (local.get $r1) (local.get $s1)))
        (local.set $r2 (i32x4.add (local.get $r2) (local.get $s2)))
        (local.set $r3 (i32x4.add (local.get $r3) (local.get $s3)))

        (local.set $rem (i32.sub (local.get $len) (local.get $pos)))
        (if (i32.ge_u (local.get $rem) (i32.const 64))
          (then
            (v128.store align=1
              (i32.add (local.get $out_ptr) (local.get $pos))
              (v128.xor (v128.load align=1 (i32.add (local.get $in_ptr) (local.get $pos))) (local.get $r0)))
            (v128.store offset=16 align=1
              (i32.add (local.get $out_ptr) (local.get $pos))
              (v128.xor (v128.load offset=16 align=1 (i32.add (local.get $in_ptr) (local.get $pos))) (local.get $r1)))
            (v128.store offset=32 align=1
              (i32.add (local.get $out_ptr) (local.get $pos))
              (v128.xor (v128.load offset=32 align=1 (i32.add (local.get $in_ptr) (local.get $pos))) (local.get $r2)))
            (v128.store offset=48 align=1
              (i32.add (local.get $out_ptr) (local.get $pos))
              (v128.xor (v128.load offset=48 align=1 (i32.add (local.get $in_ptr) (local.get $pos))) (local.get $r3)))
            (local.set $pos (i32.add (local.get $pos) (i32.const 64))))
          (else
            (v128.store align=4 (local.get $scratch) (local.get $r0))
            (v128.store offset=16 align=4 (local.get $scratch) (local.get $r1))
            (v128.store offset=32 align=4 (local.get $scratch) (local.get $r2))
            (v128.store offset=48 align=4 (local.get $scratch) (local.get $r3))
            (local.set $k (i32.const 0))
            (block $tail_done
              (loop $tail_lp
                (br_if $tail_done (i32.ge_u (local.get $k) (local.get $rem)))
                (i32.store8
                  (i32.add (i32.add (local.get $out_ptr) (local.get $pos)) (local.get $k))
                  (i32.xor
                    (i32.load8_u (i32.add (i32.add (local.get $in_ptr) (local.get $pos)) (local.get $k)))
                    (i32.load8_u (i32.add (local.get $scratch) (local.get $k)))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $tail_lp)))
            (local.set $pos (local.get $len))))

        (local.set $blk_cnt (i32.add (local.get $blk_cnt) (i32.const 1)))
        (br $block_lp)))

    (local.get $len))
)
