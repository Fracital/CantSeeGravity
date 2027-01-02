;; dm_poly1305_simd.wat - Pure hand-written WAT + WebAssembly SIMD128
;; RFC 8439 section 2.5 Poly1305 one-time authenticator.
;;
;; Memory layout:
;;   5 pages (320 KiB); pages 0..3 (0x00000..0x40000) are free for caller buffers.
;;   Internal scratch region: [0x40000, 0x40040) (64 bytes):
;;     0x40000..0x40010 : clamped r (16 bytes LE)
;;     0x40010..0x40020 : current message block / padded partial block (16 bytes)
;;     0x40020..0x40040 : reserved zero-init padding (32 bytes)
;;
;; Exports:
;;   memory
;;   poly1305_mac(msg_ptr, msg_len, key_ptr, out_ptr) -> i32
;;     msg_ptr : input message buffer
;;     msg_len : message length in bytes (returns -1 if msg_len < 0)
;;     key_ptr : 32-byte one-time key (r = key[0..16], s = key[16..32])
;;     out_ptr : 16-byte output tag buffer
;;     Returns 16 on success, -1 on negative msg_len.
;;
;; Uses v128 SIMD128 for clamping r, zeroing the scratch block, and copying
;; full 16-byte message blocks. Field multiplication uses exact 5x26-bit limbs
;; in i64 arithmetic (max limb product sum < 2^58, fits in signed/unsigned i64).

(module
  (memory (export "memory") 5)

  ;; Clamp mask for RFC 8439 section 2.5 r (little-endian 4 x u32).
  (global $r_clamp v128 (v128.const i32x4 0x0fffffff 0x0ffffffc 0x0ffffffc 0x0ffffffc))

  (func (export "poly1305_mac")
    (param $msg_ptr i32) (param $msg_len i32) (param $key_ptr i32) (param $out_ptr i32)
    (result i32)
    (local $scratch i32)
    (local $blk_ptr i32)
    (local $pos i32)
    (local $rem i32)
    (local $k i32)

    ;; 32-bit word temporaries for block/r unpacking
    (local $t0 i64) (local $t1 i64) (local $t2 i64) (local $t3 i64)
    (local $hibit i64)

    ;; r limbs (26-bit) and precomputed 5*r_i
    (local $r0 i64) (local $r1 i64) (local $r2 i64) (local $r3 i64) (local $r4 i64)
    (local $s1 i64) (local $s2 i64) (local $s3 i64) (local $s4 i64)

    ;; Accumulator limbs (26-bit)
    (local $h0 i64) (local $h1 i64) (local $h2 i64) (local $h3 i64) (local $h4 i64)

    ;; Product limbs
    (local $d0 i64) (local $d1 i64) (local $d2 i64) (local $d3 i64) (local $d4 i64)
    (local $c i64)

    ;; Final reduction temporaries
    (local $g0 i64) (local $g1 i64) (local $g2 i64) (local $g3 i64) (local $g4 i64)
    (local $mask i64)

    ;; Final 128-bit packing and pad addition
    (local $u0 i64) (local $u1 i64) (local $u2 i64) (local $u3 i64)
    (local $f i64)

    (if (i32.lt_s (local.get $msg_len) (i32.const 0))
      (then (return (i32.const -1))))

    (local.set $scratch (i32.const 0x40000))
    (local.set $blk_ptr (i32.const 0x40010))

    ;; Clamp r with SIMD128 and store to scratch[0..16].
    (v128.store align=4 (local.get $scratch)
      (v128.and (v128.load align=1 (local.get $key_ptr)) (global.get $r_clamp)))

    (local.set $t0 (i64.extend_i32_u (i32.load align=4 (local.get $scratch))))
    (local.set $t1 (i64.extend_i32_u (i32.load offset=4 align=4 (local.get $scratch))))
    (local.set $t2 (i64.extend_i32_u (i32.load offset=8 align=4 (local.get $scratch))))
    (local.set $t3 (i64.extend_i32_u (i32.load offset=12 align=4 (local.get $scratch))))

    ;; Split clamped r into five 26-bit limbs.
    (local.set $r0 (i64.and (local.get $t0) (i64.const 0x3ffffff)))
    (local.set $r1 (i64.and (i64.or (i64.shr_u (local.get $t0) (i64.const 26))
                                    (i64.shl (local.get $t1) (i64.const 6)))
                            (i64.const 0x3ffffff)))
    (local.set $r2 (i64.and (i64.or (i64.shr_u (local.get $t1) (i64.const 20))
                                    (i64.shl (local.get $t2) (i64.const 12)))
                            (i64.const 0x3ffffff)))
    (local.set $r3 (i64.and (i64.or (i64.shr_u (local.get $t2) (i64.const 14))
                                    (i64.shl (local.get $t3) (i64.const 18)))
                            (i64.const 0x3ffffff)))
    (local.set $r4 (i64.and (i64.shr_u (local.get $t3) (i64.const 8)) (i64.const 0x3ffffff)))

    (local.set $s1 (i64.mul (local.get $r1) (i64.const 5)))
    (local.set $s2 (i64.mul (local.get $r2) (i64.const 5)))
    (local.set $s3 (i64.mul (local.get $r3) (i64.const 5)))
    (local.set $s4 (i64.mul (local.get $r4) (i64.const 5)))

    (local.set $pos (i32.const 0))

    (block $done
      (loop $block_lp
        (br_if $done (i32.ge_u (local.get $pos) (local.get $msg_len)))
        (local.set $rem (i32.sub (local.get $msg_len) (local.get $pos)))

        (if (i32.ge_u (local.get $rem) (i32.const 16))
          (then
            ;; Full 16-byte block: copy via v128 load/store to aligned scratch.
            (v128.store align=4 (local.get $blk_ptr)
              (v128.load align=1 (i32.add (local.get $msg_ptr) (local.get $pos))))
            (local.set $hibit (i64.const 0x1000000))
            (local.set $pos (i32.add (local.get $pos) (i32.const 16))))
          (else
            ;; Partial final block: clear 16 bytes with v128, copy rem bytes, append 0x01.
            (v128.store align=4 (local.get $blk_ptr) (v128.const i32x4 0 0 0 0))
            (local.set $k (i32.const 0))
            (block $cp_done
              (loop $cp_lp
                (br_if $cp_done (i32.ge_u (local.get $k) (local.get $rem)))
                (i32.store8
                  (i32.add (local.get $blk_ptr) (local.get $k))
                  (i32.load8_u (i32.add (i32.add (local.get $msg_ptr) (local.get $pos)) (local.get $k))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $cp_lp)))
            (i32.store8 (i32.add (local.get $blk_ptr) (local.get $rem)) (i32.const 1))
            (local.set $hibit (i64.const 0))
            (local.set $pos (local.get $msg_len))))

        (local.set $t0 (i64.extend_i32_u (i32.load align=4 (local.get $blk_ptr))))
        (local.set $t1 (i64.extend_i32_u (i32.load offset=4 align=4 (local.get $blk_ptr))))
        (local.set $t2 (i64.extend_i32_u (i32.load offset=8 align=4 (local.get $blk_ptr))))
        (local.set $t3 (i64.extend_i32_u (i32.load offset=12 align=4 (local.get $blk_ptr))))

        ;; h += block
        (local.set $h0 (i64.add (local.get $h0) (i64.and (local.get $t0) (i64.const 0x3ffffff))))
        (local.set $h1 (i64.add (local.get $h1)
          (i64.and (i64.or (i64.shr_u (local.get $t0) (i64.const 26))
                           (i64.shl (local.get $t1) (i64.const 6)))
                   (i64.const 0x3ffffff))))
        (local.set $h2 (i64.add (local.get $h2)
          (i64.and (i64.or (i64.shr_u (local.get $t1) (i64.const 20))
                           (i64.shl (local.get $t2) (i64.const 12)))
                   (i64.const 0x3ffffff))))
        (local.set $h3 (i64.add (local.get $h3)
          (i64.and (i64.or (i64.shr_u (local.get $t2) (i64.const 14))
                           (i64.shl (local.get $t3) (i64.const 18)))
                   (i64.const 0x3ffffff))))
        (local.set $h4 (i64.add (local.get $h4)
          (i64.or (i64.shr_u (local.get $t3) (i64.const 8)) (local.get $hibit))))

        ;; h *= r (mod 2^130 - 5)
        (local.set $d0
          (i64.add
            (i64.add
              (i64.add (i64.mul (local.get $h0) (local.get $r0))
                       (i64.mul (local.get $h1) (local.get $s4)))
              (i64.add (i64.mul (local.get $h2) (local.get $s3))
                       (i64.mul (local.get $h3) (local.get $s2))))
            (i64.mul (local.get $h4) (local.get $s1))))
        (local.set $d1
          (i64.add
            (i64.add
              (i64.add (i64.mul (local.get $h0) (local.get $r1))
                       (i64.mul (local.get $h1) (local.get $r0)))
              (i64.add (i64.mul (local.get $h2) (local.get $s4))
                       (i64.mul (local.get $h3) (local.get $s3))))
            (i64.mul (local.get $h4) (local.get $s2))))
        (local.set $d2
          (i64.add
            (i64.add
              (i64.add (i64.mul (local.get $h0) (local.get $r2))
                       (i64.mul (local.get $h1) (local.get $r1)))
              (i64.add (i64.mul (local.get $h2) (local.get $r0))
                       (i64.mul (local.get $h3) (local.get $s4))))
            (i64.mul (local.get $h4) (local.get $s3))))
        (local.set $d3
          (i64.add
            (i64.add
              (i64.add (i64.mul (local.get $h0) (local.get $r3))
                       (i64.mul (local.get $h1) (local.get $r2)))
              (i64.add (i64.mul (local.get $h2) (local.get $r1))
                       (i64.mul (local.get $h3) (local.get $r0))))
            (i64.mul (local.get $h4) (local.get $s4))))
        (local.set $d4
          (i64.add
            (i64.add
              (i64.add (i64.mul (local.get $h0) (local.get $r4))
                       (i64.mul (local.get $h1) (local.get $r3)))
              (i64.add (i64.mul (local.get $h2) (local.get $r2))
                       (i64.mul (local.get $h3) (local.get $r1))))
            (i64.mul (local.get $h4) (local.get $r0))))

        ;; Partial carry propagation.
        (local.set $c (i64.shr_u (local.get $d0) (i64.const 26)))
        (local.set $h0 (i64.and (local.get $d0) (i64.const 0x3ffffff)))
        (local.set $d1 (i64.add (local.get $d1) (local.get $c)))

        (local.set $c (i64.shr_u (local.get $d1) (i64.const 26)))
        (local.set $h1 (i64.and (local.get $d1) (i64.const 0x3ffffff)))
        (local.set $d2 (i64.add (local.get $d2) (local.get $c)))

        (local.set $c (i64.shr_u (local.get $d2) (i64.const 26)))
        (local.set $h2 (i64.and (local.get $d2) (i64.const 0x3ffffff)))
        (local.set $d3 (i64.add (local.get $d3) (local.get $c)))

        (local.set $c (i64.shr_u (local.get $d3) (i64.const 26)))
        (local.set $h3 (i64.and (local.get $d3) (i64.const 0x3ffffff)))
        (local.set $d4 (i64.add (local.get $d4) (local.get $c)))

        (local.set $c (i64.shr_u (local.get $d4) (i64.const 26)))
        (local.set $h4 (i64.and (local.get $d4) (i64.const 0x3ffffff)))
        (local.set $h0 (i64.add (local.get $h0) (i64.mul (local.get $c) (i64.const 5))))

        (local.set $c (i64.shr_u (local.get $h0) (i64.const 26)))
        (local.set $h0 (i64.and (local.get $h0) (i64.const 0x3ffffff)))
        (local.set $h1 (i64.add (local.get $h1) (local.get $c)))

        (br $block_lp)))

    ;; Full carry propagation.
    (local.set $c (i64.shr_u (local.get $h1) (i64.const 26)))
    (local.set $h1 (i64.and (local.get $h1) (i64.const 0x3ffffff)))
    (local.set $h2 (i64.add (local.get $h2) (local.get $c)))

    (local.set $c (i64.shr_u (local.get $h2) (i64.const 26)))
    (local.set $h2 (i64.and (local.get $h2) (i64.const 0x3ffffff)))
    (local.set $h3 (i64.add (local.get $h3) (local.get $c)))

    (local.set $c (i64.shr_u (local.get $h3) (i64.const 26)))
    (local.set $h3 (i64.and (local.get $h3) (i64.const 0x3ffffff)))
    (local.set $h4 (i64.add (local.get $h4) (local.get $c)))

    (local.set $c (i64.shr_u (local.get $h4) (i64.const 26)))
    (local.set $h4 (i64.and (local.get $h4) (i64.const 0x3ffffff)))
    (local.set $h0 (i64.add (local.get $h0) (i64.mul (local.get $c) (i64.const 5))))

    (local.set $c (i64.shr_u (local.get $h0) (i64.const 26)))
    (local.set $h0 (i64.and (local.get $h0) (i64.const 0x3ffffff)))
    (local.set $h1 (i64.add (local.get $h1) (local.get $c)))

    ;; Compute g = h + 5 - 2^130.
    (local.set $g0 (i64.add (local.get $h0) (i64.const 5)))
    (local.set $c (i64.shr_u (local.get $g0) (i64.const 26)))
    (local.set $g0 (i64.and (local.get $g0) (i64.const 0x3ffffff)))

    (local.set $g1 (i64.add (local.get $h1) (local.get $c)))
    (local.set $c (i64.shr_u (local.get $g1) (i64.const 26)))
    (local.set $g1 (i64.and (local.get $g1) (i64.const 0x3ffffff)))

    (local.set $g2 (i64.add (local.get $h2) (local.get $c)))
    (local.set $c (i64.shr_u (local.get $g2) (i64.const 26)))
    (local.set $g2 (i64.and (local.get $g2) (i64.const 0x3ffffff)))

    (local.set $g3 (i64.add (local.get $h3) (local.get $c)))
    (local.set $c (i64.shr_u (local.get $g3) (i64.const 26)))
    (local.set $g3 (i64.and (local.get $g3) (i64.const 0x3ffffff)))

    (local.set $g4 (i64.sub (i64.add (local.get $h4) (local.get $c)) (i64.const 0x4000000)))

    ;; Select h if h < p (g4 < 0 -> shr_u == 1 -> mask == 0), else g (mask == -1).
    (local.set $mask (i64.sub (i64.shr_u (local.get $g4) (i64.const 63)) (i64.const 1)))
    (local.set $g0 (i64.and (local.get $g0) (local.get $mask)))
    (local.set $g1 (i64.and (local.get $g1) (local.get $mask)))
    (local.set $g2 (i64.and (local.get $g2) (local.get $mask)))
    (local.set $g3 (i64.and (local.get $g3) (local.get $mask)))
    (local.set $g4 (i64.and (local.get $g4) (local.get $mask)))

    (local.set $mask (i64.xor (local.get $mask) (i64.const -1)))
    (local.set $h0 (i64.or (i64.and (local.get $h0) (local.get $mask)) (local.get $g0)))
    (local.set $h1 (i64.or (i64.and (local.get $h1) (local.get $mask)) (local.get $g1)))
    (local.set $h2 (i64.or (i64.and (local.get $h2) (local.get $mask)) (local.get $g2)))
    (local.set $h3 (i64.or (i64.and (local.get $h3) (local.get $mask)) (local.get $g3)))
    (local.set $h4 (i64.or (i64.and (local.get $h4) (local.get $mask)) (local.get $g4)))

    ;; Pack limbs into four 32-bit words (mod 2^128).
    (local.set $u0 (i64.and (i64.or (local.get $h0) (i64.shl (local.get $h1) (i64.const 26))) (i64.const 0xffffffff)))
    (local.set $u1 (i64.and (i64.or (i64.shr_u (local.get $h1) (i64.const 6)) (i64.shl (local.get $h2) (i64.const 20))) (i64.const 0xffffffff)))
    (local.set $u2 (i64.and (i64.or (i64.shr_u (local.get $h2) (i64.const 12)) (i64.shl (local.get $h3) (i64.const 14))) (i64.const 0xffffffff)))
    (local.set $u3 (i64.and (i64.or (i64.shr_u (local.get $h3) (i64.const 18)) (i64.shl (local.get $h4) (i64.const 8))) (i64.const 0xffffffff)))

    ;; Add pad s = key[16..32] mod 2^128 and store little-endian tag.
    (local.set $f (i64.add (local.get $u0) (i64.extend_i32_u (i32.load offset=16 align=1 (local.get $key_ptr)))))
    (i32.store align=1 (local.get $out_ptr) (i32.wrap_i64 (local.get $f)))

    (local.set $f (i64.add (i64.shr_u (local.get $f) (i64.const 32))
      (i64.add (local.get $u1) (i64.extend_i32_u (i32.load offset=20 align=1 (local.get $key_ptr))))))
    (i32.store offset=4 align=1 (local.get $out_ptr) (i32.wrap_i64 (local.get $f)))

    (local.set $f (i64.add (i64.shr_u (local.get $f) (i64.const 32))
      (i64.add (local.get $u2) (i64.extend_i32_u (i32.load offset=24 align=1 (local.get $key_ptr))))))
    (i32.store offset=8 align=1 (local.get $out_ptr) (i32.wrap_i64 (local.get $f)))

    (local.set $f (i64.add (i64.shr_u (local.get $f) (i64.const 32))
      (i64.add (local.get $u3) (i64.extend_i32_u (i32.load offset=28 align=1 (local.get $key_ptr))))))
    (i32.store offset=12 align=1 (local.get $out_ptr) (i32.wrap_i64 (local.get $f)))

    (i32.const 16))
)
