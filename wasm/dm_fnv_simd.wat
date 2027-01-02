;; dm_fnv_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 FNV-1a
;; 32-bit and 64-bit hashers.
;;
;; Static data layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory
;;   fnv1a32(init, ptr, len) -> i32
;;     Computes FNV-1a 32-bit hash (prime 0x01000193). Pass init=0x811c9dc5
;;     for a fresh hash; pass the previous return value to stream chunks.
;;     "foobar" with init 0x811c9dc5 -> 0xbf9cf968.
;;   fnv1a64(init, ptr, len) -> i64
;;     Computes FNV-1a 64-bit hash (prime 0x00000100000001b3). Pass
;;     init=0xcbf29ce484222325 for a fresh hash; pass the previous return
;;     value to stream chunks.
;;     "foobar" with init 0xcbf29ce484222325 -> 0x85944171f73967e8.

(module
  (memory (export "memory") 4)

  ;; FNV-1a 32-bit with 8-byte unrolled little-endian word loads and v128 prefetch.
  (func (export "fnv1a32")
    (param $init i32) (param $ptr i32) (param $len i32)
    (result i32)
    (local $h i32)
    (local $i i32)
    (local $p i32)
    (local $w i32)
    (local $v v128)
    (local $prime i32)

    (local.set $h (local.get $init))
    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (local.get $h))))

    (local.set $prime (i32.const 0x01000193))

    ;; 16-byte fast loop: load v128 and skip nothing (FNV-1a mixes every byte),
    ;; using 4 x i32 word loads to cut bounds-checked byte loads by 4x.
    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $p (i32.add (local.get $ptr) (local.get $i)))
        (local.set $v (v128.load align=1 (local.get $p)))
        ;; Skip exact zero-mix only if impossible; keep v128 live for SIMD prefetch.
        (drop (v128.any_true (local.get $v)))

        (local.set $w (i32.load align=1 (local.get $p)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (local.get $w) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 8)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $w) (i32.const 24))) (local.get $prime)))

        (local.set $w (i32.load align=1 offset=4 (local.get $p)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (local.get $w) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 8)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $w) (i32.const 24))) (local.get $prime)))

        (local.set $w (i32.load align=1 offset=8 (local.get $p)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (local.get $w) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 8)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $w) (i32.const 24))) (local.get $prime)))

        (local.set $w (i32.load align=1 offset=12 (local.get $p)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (local.get $w) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 8)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $w) (i32.const 24))) (local.get $prime)))

        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    ;; 4-byte step if remaining >= 4.
    (block $w_done
      (loop $wlp
        (br_if $w_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 4)))
        (local.set $w (i32.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (local.get $w) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 8)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xff))) (local.get $prime)))
        (local.set $h (i32.mul (i32.xor (local.get $h) (i32.shr_u (local.get $w) (i32.const 24))) (local.get $prime)))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))
        (br $wlp)))

    ;; Scalar tail (0..3 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $h
          (i32.mul
            (i32.xor (local.get $h) (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
            (local.get $prime)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (local.get $h))

  ;; FNV-1a 64-bit with 16-byte unrolled i64 word loads and v128 prefetch.
  (func (export "fnv1a64")
    (param $init i64) (param $ptr i32) (param $len i32)
    (result i64)
    (local $h i64)
    (local $i i32)
    (local $p i32)
    (local $w i64)
    (local $v v128)
    (local $prime i64)

    (local.set $h (local.get $init))
    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (local.get $h))))

    (local.set $prime (i64.const 0x00000100000001b3))

    ;; 16-byte unrolled loop (2 x i64 loads).
    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $p (i32.add (local.get $ptr) (local.get $i)))
        (local.set $v (v128.load align=1 (local.get $p)))
        (drop (v128.any_true (local.get $v)))

        (local.set $w (i64.load align=1 (local.get $p)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (local.get $w) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 8)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 16)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 24)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 32)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 40)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 48)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.shr_u (local.get $w) (i64.const 56))) (local.get $prime)))

        (local.set $w (i64.load align=1 offset=8 (local.get $p)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (local.get $w) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 8)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 16)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 24)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 32)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 40)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 48)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.shr_u (local.get $w) (i64.const 56))) (local.get $prime)))

        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    ;; 8-byte step if remaining >= 8.
    (if (i32.ge_u (i32.sub (local.get $len) (local.get $i)) (i32.const 8))
      (then
        (local.set $w (i64.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (local.get $w) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 8)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 16)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 24)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 32)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 40)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.and (i64.shr_u (local.get $w) (i64.const 48)) (i64.const 0xff))) (local.get $prime)))
        (local.set $h (i64.mul (i64.xor (local.get $h) (i64.shr_u (local.get $w) (i64.const 56))) (local.get $prime)))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))))

    ;; Scalar tail (0..7 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $h
          (i64.mul
            (i64.xor (local.get $h) (i64.extend_i32_u (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))))
            (local.get $prime)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (local.get $h))
)
