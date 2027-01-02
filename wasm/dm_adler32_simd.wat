;; dm_adler32_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 RFC 1950
;; Adler-32 checksum with chunked delay-mod (5552-byte chunks).
;;
;; Static data / scratch memory layout:
;;     none required (uses 16-byte internal reduction slot at offset 0..15,
;;     saved and restored around the call so caller buffers at offset >= 0
;;     remain intact).
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   adler32(init:i32, ptr:i32, len:i32) -> i32
;;     Computes RFC 1950 Adler-32 checksum. Pass init=1 for a fresh checksum;
;;     pass the previous return value to stream chunks.
;;     "Wikipedia" with init=1 -> 0x11e60398.
;;     Empty buffer (len <= 0) -> init.

(module
  (memory (export "memory") 4)

  ;; Shuffle indices to zero-extend bytes [0..3], [4..7], [8..11], [12..15]
  ;; into four i32x4 vectors using a zero second operand (lane index 16).
  (func (export "adler32")
    (param $init i32) (param $ptr i32) (param $len i32)
    (result i32)
    (local $s1 i32)
    (local $s2 i32)
    (local $i i32)
    (local $rem i32)
    (local $chunk i32)
    (local $n16 i32)
    (local $k i32)
    (local $p i32)
    (local $old0 i64)
    (local $old1 i64)
    (local $v v128)
    (local $zero v128)
    (local $u0 v128)
    (local $u1 v128)
    (local $u2 v128)
    (local $u3 v128)
    (local $va0 v128)
    (local $va1 v128)
    (local $va2 v128)
    (local $va3 v128)
    (local $vps v128)
    (local $vps_sum i32)
    (local $b_sum i32)
    (local $w_sum i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (local.get $init))))

    ;; Save bytes 0..15 so we can use offset 0 as aligned scratch for v128.store.
    (local.set $old0 (i64.load align=1 (i32.const 0)))
    (local.set $old1 (i64.load align=1 (i32.const 8)))

    (local.set $s1 (i32.and (local.get $init) (i32.const 0xffff)))
    (local.set $s2 (i32.and (i32.shr_u (local.get $init) (i32.const 16)) (i32.const 0xffff)))
    (local.set $zero (i32x4.splat (i32.const 0)))
    (local.set $rem (local.get $len))

    (block $all_done
      (loop $outer
        (br_if $all_done (i32.eq (local.get $rem) (i32.const 0)))

        ;; Cap chunk to 5552 bytes (RFC 1950 NMAX for delay-mod).
        (if (i32.gt_u (local.get $rem) (i32.const 5552))
          (then (local.set $chunk (i32.const 5552)))
          (else (local.set $chunk (local.get $rem))))

        (local.set $n16 (i32.shr_u (local.get $chunk) (i32.const 4)))
        (if (i32.gt_u (local.get $n16) (i32.const 0))
          (then
            (local.set $va0 (local.get $zero))
            (local.set $va1 (local.get $zero))
            (local.set $va2 (local.get $zero))
            (local.set $va3 (local.get $zero))
            (local.set $vps (local.get $zero))
            (local.set $k (local.get $n16))

            (loop $simd16
              (local.set $p (i32.add (local.get $ptr) (local.get $i)))
              (local.set $v (v128.load align=1 (local.get $p)))

              ;; Accumulate running prefix sum of previous blocks' byte sums.
              (local.set $vps
                (i32x4.add
                  (local.get $vps)
                  (i32x4.add
                    (i32x4.add (local.get $va0) (local.get $va1))
                    (i32x4.add (local.get $va2) (local.get $va3)))))

              (local.set $u0
                (i8x16.shuffle 0 16 16 16 1 16 16 16 2 16 16 16 3 16 16 16
                  (local.get $v) (local.get $zero)))
              (local.set $u1
                (i8x16.shuffle 4 16 16 16 5 16 16 16 6 16 16 16 7 16 16 16
                  (local.get $v) (local.get $zero)))
              (local.set $u2
                (i8x16.shuffle 8 16 16 16 9 16 16 16 10 16 16 16 11 16 16 16
                  (local.get $v) (local.get $zero)))
              (local.set $u3
                (i8x16.shuffle 12 16 16 16 13 16 16 16 14 16 16 16 15 16 16 16
                  (local.get $v) (local.get $zero)))

              (local.set $va0 (i32x4.add (local.get $va0) (local.get $u0)))
              (local.set $va1 (i32x4.add (local.get $va1) (local.get $u1)))
              (local.set $va2 (i32x4.add (local.get $va2) (local.get $u2)))
              (local.set $va3 (i32x4.add (local.get $va3) (local.get $u3)))

              (local.set $i (i32.add (local.get $i) (i32.const 16)))
              (local.set $k (i32.sub (local.get $k) (i32.const 1)))
              (br_if $simd16 (local.get $k)))

            ;; Advance s2 by 16 * n16 * s1 + 16 * (sum(vps) % 65521).
            (local.set $s2
              (i32.add
                (local.get $s2)
                (i32.mul (local.get $s1) (i32.shl (local.get $n16) (i32.const 4)))))

            (v128.store align=4 (i32.const 0) (local.get $vps))
            (local.set $vps_sum
              (i32.add
                (i32.add (i32.load align=4 (i32.const 0)) (i32.load align=4 (i32.const 4)))
                (i32.add (i32.load align=4 (i32.const 8)) (i32.load align=4 (i32.const 12)))))
            (local.set $s2
              (i32.add
                (local.get $s2)
                (i32.shl (i32.rem_u (local.get $vps_sum) (i32.const 65521)) (i32.const 4))))

            ;; Horizontal sum of va0..va3 (unweighted for s1, 16..1 weighted for s2).
            (local.set $b_sum (i32.const 0))
            (local.set $w_sum (i32.const 0))

            (v128.store align=4 (i32.const 0) (local.get $va0))
            (local.set $b_sum
              (i32.add (local.get $b_sum)
                (i32.add
                  (i32.add (i32.load align=4 (i32.const 0)) (i32.load align=4 (i32.const 4)))
                  (i32.add (i32.load align=4 (i32.const 8)) (i32.load align=4 (i32.const 12))))))
            (local.set $w_sum
              (i32.add (local.get $w_sum)
                (i32.add
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 0)) (i32.const 16))
                    (i32.mul (i32.load align=4 (i32.const 4)) (i32.const 15)))
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 8)) (i32.const 14))
                    (i32.mul (i32.load align=4 (i32.const 12)) (i32.const 13))))))

            (v128.store align=4 (i32.const 0) (local.get $va1))
            (local.set $b_sum
              (i32.add (local.get $b_sum)
                (i32.add
                  (i32.add (i32.load align=4 (i32.const 0)) (i32.load align=4 (i32.const 4)))
                  (i32.add (i32.load align=4 (i32.const 8)) (i32.load align=4 (i32.const 12))))))
            (local.set $w_sum
              (i32.add (local.get $w_sum)
                (i32.add
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 0)) (i32.const 12))
                    (i32.mul (i32.load align=4 (i32.const 4)) (i32.const 11)))
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 8)) (i32.const 10))
                    (i32.mul (i32.load align=4 (i32.const 12)) (i32.const 9))))))

            (v128.store align=4 (i32.const 0) (local.get $va2))
            (local.set $b_sum
              (i32.add (local.get $b_sum)
                (i32.add
                  (i32.add (i32.load align=4 (i32.const 0)) (i32.load align=4 (i32.const 4)))
                  (i32.add (i32.load align=4 (i32.const 8)) (i32.load align=4 (i32.const 12))))))
            (local.set $w_sum
              (i32.add (local.get $w_sum)
                (i32.add
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 0)) (i32.const 8))
                    (i32.mul (i32.load align=4 (i32.const 4)) (i32.const 7)))
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 8)) (i32.const 6))
                    (i32.mul (i32.load align=4 (i32.const 12)) (i32.const 5))))))

            (v128.store align=4 (i32.const 0) (local.get $va3))
            (local.set $b_sum
              (i32.add (local.get $b_sum)
                (i32.add
                  (i32.add (i32.load align=4 (i32.const 0)) (i32.load align=4 (i32.const 4)))
                  (i32.add (i32.load align=4 (i32.const 8)) (i32.load align=4 (i32.const 12))))))
            (local.set $w_sum
              (i32.add (local.get $w_sum)
                (i32.add
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 0)) (i32.const 4))
                    (i32.mul (i32.load align=4 (i32.const 4)) (i32.const 3)))
                  (i32.add
                    (i32.mul (i32.load align=4 (i32.const 8)) (i32.const 2))
                    (i32.load align=4 (i32.const 12))))))

            (local.set $s1 (i32.add (local.get $s1) (local.get $b_sum)))
            (local.set $s2 (i32.add (local.get $s2) (local.get $w_sum)))
            (local.set $s1 (i32.rem_u (local.get $s1) (i32.const 65521)))
            (local.set $s2 (i32.rem_u (local.get $s2) (i32.const 65521)))))

        ;; Scalar tail within this chunk (0..15 bytes).
        (local.set $k (i32.and (local.get $chunk) (i32.const 15)))
        (block $tail_done
          (loop $tail
            (br_if $tail_done (i32.eq (local.get $k) (i32.const 0)))
            (local.set $s1
              (i32.add
                (local.get $s1)
                (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))))
            (local.set $s2 (i32.add (local.get $s2) (local.get $s1)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.sub (local.get $k) (i32.const 1)))
            (br $tail)))

        (local.set $s1 (i32.rem_u (local.get $s1) (i32.const 65521)))
        (local.set $s2 (i32.rem_u (local.get $s2) (i32.const 65521)))
        (local.set $rem (i32.sub (local.get $rem) (local.get $chunk)))
        (br $outer)))

    ;; Restore saved bytes 0..15 before returning.
    (i64.store align=1 (i32.const 0) (local.get $old0))
    (i64.store align=1 (i32.const 8) (local.get $old1))

    (i32.or (i32.shl (local.get $s2) (i32.const 16)) (local.get $s1)))
)
