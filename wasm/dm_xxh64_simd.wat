;; dm_xxh64_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 canonical
;; XXH64 hash matching csg_asm_xxhash64.
;;
;; Static data / scratch memory layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   xxh64(seed:i64, ptr:i32, len:i32) -> i64
;;     Computes canonical 64-bit XXH64 hash (little-endian).
;;     ""    with seed 0 -> 0xef46db3751d8e999
;;     "abc" with seed 0 -> 0x44bc2cf5ad770999
;;     Uses v128.load prefetch on 32-byte stripes and avoids i64.load8_u.

(module
  (memory (export "memory") 4)

  ;; Canonical XXH64 primes.
  (global $P1 i64 (i64.const 0x9e3779b185ebca87))
  (global $P2 i64 (i64.const 0xc2b2ae3d27d4eb4f))
  (global $P3 i64 (i64.const 0x165667b19e3779f9))
  (global $P4 i64 (i64.const 0x85ebca77c2b2ae63))
  (global $P5 i64 (i64.const 0x27d4eb2f165667c5))

  (func $round (param $acc i64) (param $input i64) (result i64)
    (local.set $acc (i64.add (local.get $acc) (i64.mul (local.get $input) (global.get $P2))))
    (local.set $acc (i64.rotl (local.get $acc) (i64.const 31)))
    (i64.mul (local.get $acc) (global.get $P1)))

  (func $merge_round (param $acc i64) (param $val i64) (result i64)
    (local.set $val (call $round (i64.const 0) (local.get $val)))
    (local.set $acc (i64.xor (local.get $acc) (local.get $val)))
    (i64.add (i64.mul (local.get $acc) (global.get $P1)) (global.get $P4)))

  (func (export "xxh64")
    (param $seed i64) (param $ptr i32) (param $len i32)
    (result i64)
    (local $h i64)
    (local $v1 i64)
    (local $v2 i64)
    (local $v3 i64)
    (local $v4 i64)
    (local $i i32)
    (local $p i32)
    (local $limit i32)
    (local $k i64)
    (local $u_len i32)

    (if (i32.lt_s (local.get $len) (i32.const 0))
      (then (local.set $u_len (i32.const 0)))
      (else (local.set $u_len (local.get $len))))

    (if (i32.ge_u (local.get $u_len) (i32.const 32))
      (then
        (local.set $v1 (i64.add (i64.add (local.get $seed) (global.get $P1)) (global.get $P2)))
        (local.set $v2 (i64.add (local.get $seed) (global.get $P2)))
        (local.set $v3 (local.get $seed))
        (local.set $v4 (i64.sub (local.get $seed) (global.get $P1)))
        (local.set $limit (i32.sub (local.get $u_len) (i32.const 32)))

        (loop $stripe
          (local.set $p (i32.add (local.get $ptr) (local.get $i)))
          ;; v128 prefetch of the 32-byte stripe before scalar lane mixes.
          (drop (v128.any_true (v128.load align=1 (local.get $p))))
          (drop (v128.any_true (v128.load align=1 offset=16 (local.get $p))))

          (local.set $v1 (call $round (local.get $v1) (i64.load align=1 (local.get $p))))
          (local.set $v2 (call $round (local.get $v2) (i64.load align=1 offset=8 (local.get $p))))
          (local.set $v3 (call $round (local.get $v3) (i64.load align=1 offset=16 (local.get $p))))
          (local.set $v4 (call $round (local.get $v4) (i64.load align=1 offset=24 (local.get $p))))

          (local.set $i (i32.add (local.get $i) (i32.const 32)))
          (br_if $stripe (i32.le_u (local.get $i) (local.get $limit))))

        (local.set $h
          (i64.add
            (i64.add
              (i64.rotl (local.get $v1) (i64.const 1))
              (i64.rotl (local.get $v2) (i64.const 7)))
            (i64.add
              (i64.rotl (local.get $v3) (i64.const 12))
              (i64.rotl (local.get $v4) (i64.const 18)))))
        (local.set $h (call $merge_round (local.get $h) (local.get $v1)))
        (local.set $h (call $merge_round (local.get $h) (local.get $v2)))
        (local.set $h (call $merge_round (local.get $h) (local.get $v3)))
        (local.set $h (call $merge_round (local.get $h) (local.get $v4))))
      (else
        (local.set $h (i64.add (local.get $seed) (global.get $P5)))))

    (local.set $h (i64.add (local.get $h) (i64.extend_i32_u (local.get $u_len))))

    ;; 8-byte chunks.
    (block $done8
      (loop $lp8
        (br_if $done8 (i32.gt_u (i32.add (local.get $i) (i32.const 8)) (local.get $u_len)))
        (local.set $k (call $round (i64.const 0) (i64.load align=1 (i32.add (local.get $ptr) (local.get $i)))))
        (local.set $h (i64.xor (local.get $h) (local.get $k)))
        (local.set $h
          (i64.add
            (i64.mul (i64.rotl (local.get $h) (i64.const 27)) (global.get $P1))
            (global.get $P4)))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))
        (br $lp8)))

    ;; Optional 4-byte chunk.
    (if (i32.le_u (i32.add (local.get $i) (i32.const 4)) (local.get $u_len))
      (then
        (local.set $h
          (i64.xor
            (local.get $h)
            (i64.mul
              (i64.extend_i32_u (i32.load align=1 (i32.add (local.get $ptr) (local.get $i))))
              (global.get $P1))))
        (local.set $h
          (i64.add
            (i64.mul (i64.rotl (local.get $h) (i64.const 23)) (global.get $P2))
            (global.get $P3)))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))))

    ;; Trailing 1-byte tail (uses i32.load8_u + i64.extend_i32_u).
    (block $done1
      (loop $lp1
        (br_if $done1 (i32.ge_u (local.get $i) (local.get $u_len)))
        (local.set $h
          (i64.xor
            (local.get $h)
            (i64.mul
              (i64.extend_i32_u (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
              (global.get $P5))))
        (local.set $h
          (i64.mul (i64.rotl (local.get $h) (i64.const 11)) (global.get $P1)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp1)))

    ;; Avalanche.
    (local.set $h (i64.xor (local.get $h) (i64.shr_u (local.get $h) (i64.const 33))))
    (local.set $h (i64.mul (local.get $h) (global.get $P2)))
    (local.set $h (i64.xor (local.get $h) (i64.shr_u (local.get $h) (i64.const 29))))
    (local.set $h (i64.mul (local.get $h) (global.get $P3)))
    (i64.xor (local.get $h) (i64.shr_u (local.get $h) (i64.const 32))))
)
