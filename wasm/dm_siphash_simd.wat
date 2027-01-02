;; dm_siphash_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 canonical
;; SipHash-2-4 PRF (Aumasson & Bernstein).
;;
;; Static data / scratch memory layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   siphash24(key_ptr:i32, msg_ptr:i32, len:i32) -> i64
;;     Computes canonical SipHash-2-4 for 16-byte little-endian key at key_ptr
;;     and msg_ptr[0..len). Avoids i64.load8_u; uses v128.load prefetch on
;;     16-byte stripes and key block.

(module
  (memory (export "memory") 4)

  (func (export "siphash24")
    (param $key_ptr i32) (param $msg_ptr i32) (param $len i32)
    (result i64)
    (local $k0 i64)
    (local $k1 i64)
    (local $v0 i64)
    (local $v1 i64)
    (local $v2 i64)
    (local $v3 i64)
    (local $m i64)
    (local $b i64)
    (local $i i32)
    (local $p i32)
    (local $u_len i32)
    (local $left i32)
    (local $r i32)

    (if (i32.lt_s (local.get $len) (i32.const 0))
      (then (local.set $u_len (i32.const 0)))
      (else (local.set $u_len (local.get $len))))

    ;; v128 prefetch of the 16-byte key before reading little-endian lanes.
    (drop (v128.any_true (v128.load align=1 (local.get $key_ptr))))
    (local.set $k0 (i64.load align=1 (local.get $key_ptr)))
    (local.set $k1 (i64.load align=1 offset=8 (local.get $key_ptr)))

    ;; Canonical SipHash initialization constants.
    (local.set $v0 (i64.xor (local.get $k0) (i64.const 0x736f6d6570736575)))
    (local.set $v1 (i64.xor (local.get $k1) (i64.const 0x646f72616e646f6d)))
    (local.set $v2 (i64.xor (local.get $k0) (i64.const 0x6c7967656e657261)))
    (local.set $v3 (i64.xor (local.get $k1) (i64.const 0x7465646279746573)))

    ;; 16-byte stripe loop (v128 prefetch + 2 full 8-byte blocks).
    (block $s16_done
      (loop $s16
        (br_if $s16_done (i32.lt_u (i32.sub (local.get $u_len) (local.get $i)) (i32.const 16)))
        (local.set $p (i32.add (local.get $msg_ptr) (local.get $i)))
        (drop (v128.any_true (v128.load align=1 (local.get $p))))

        ;; Block 0.
        (local.set $m (i64.load align=1 (local.get $p)))
        (local.set $v3 (i64.xor (local.get $v3) (local.get $m)))
        (local.set $r (i32.const 2))
        (loop $c0
          (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 13)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v0)))
          (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 16)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v2)))
          (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 21)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v0)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 17)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v2)))
          (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
          (local.set $r (i32.sub (local.get $r) (i32.const 1)))
          (br_if $c0 (local.get $r)))
        (local.set $v0 (i64.xor (local.get $v0) (local.get $m)))

        ;; Block 1.
        (local.set $m (i64.load align=1 offset=8 (local.get $p)))
        (local.set $v3 (i64.xor (local.get $v3) (local.get $m)))
        (local.set $r (i32.const 2))
        (loop $c1
          (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 13)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v0)))
          (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 16)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v2)))
          (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 21)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v0)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 17)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v2)))
          (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
          (local.set $r (i32.sub (local.get $r) (i32.const 1)))
          (br_if $c1 (local.get $r)))
        (local.set $v0 (i64.xor (local.get $v0) (local.get $m)))

        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $s16)))

    ;; Optional single 8-byte block.
    (if (i32.ge_u (i32.sub (local.get $u_len) (local.get $i)) (i32.const 8))
      (then
        (local.set $m (i64.load align=1 (i32.add (local.get $msg_ptr) (local.get $i))))
        (local.set $v3 (i64.xor (local.get $v3) (local.get $m)))
        (local.set $r (i32.const 2))
        (loop $c2
          (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 13)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v0)))
          (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 16)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v2)))
          (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
          (local.set $v3 (i64.rotl (local.get $v3) (i64.const 21)))
          (local.set $v3 (i64.xor (local.get $v3) (local.get $v0)))
          (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
          (local.set $v1 (i64.rotl (local.get $v1) (i64.const 17)))
          (local.set $v1 (i64.xor (local.get $v1) (local.get $v2)))
          (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
          (local.set $r (i32.sub (local.get $r) (i32.const 1)))
          (br_if $c2 (local.get $r)))
        (local.set $v0 (i64.xor (local.get $v0) (local.get $m)))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))))

    ;; Final partial block: (len & 0xff) << 56 | trailing 0..7 bytes (LE).
    (local.set $b
      (i64.shl
        (i64.extend_i32_u (i32.and (local.get $u_len) (i32.const 0xff)))
        (i64.const 56)))
    (local.set $left (i32.and (local.get $u_len) (i32.const 7)))
    (local.set $p (i32.add (local.get $msg_ptr) (local.get $i)))

    (block $tail_done
      (local.set $r (i32.const 0))
      (loop $tail
        (br_if $tail_done (i32.ge_u (local.get $r) (local.get $left)))
        (local.set $b
          (i64.or
            (local.get $b)
            (i64.shl
              (i64.extend_i32_u (i32.load8_u (i32.add (local.get $p) (local.get $r))))
              (i64.extend_i32_u (i32.shl (local.get $r) (i32.const 3))))))
        (local.set $r (i32.add (local.get $r) (i32.const 1)))
        (br $tail)))

    (local.set $v3 (i64.xor (local.get $v3) (local.get $b)))
    (local.set $r (i32.const 2))
    (loop $c_last
      (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
      (local.set $v1 (i64.rotl (local.get $v1) (i64.const 13)))
      (local.set $v1 (i64.xor (local.get $v1) (local.get $v0)))
      (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
      (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
      (local.set $v3 (i64.rotl (local.get $v3) (i64.const 16)))
      (local.set $v3 (i64.xor (local.get $v3) (local.get $v2)))
      (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
      (local.set $v3 (i64.rotl (local.get $v3) (i64.const 21)))
      (local.set $v3 (i64.xor (local.get $v3) (local.get $v0)))
      (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
      (local.set $v1 (i64.rotl (local.get $v1) (i64.const 17)))
      (local.set $v1 (i64.xor (local.get $v1) (local.get $v2)))
      (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
      (local.set $r (i32.sub (local.get $r) (i32.const 1)))
      (br_if $c_last (local.get $r)))
    (local.set $v0 (i64.xor (local.get $v0) (local.get $b)))

    ;; Finalization: 4 SipRounds after v2 ^= 0xff.
    (local.set $v2 (i64.xor (local.get $v2) (i64.const 0xff)))
    (local.set $r (i32.const 4))
    (loop $c_fin
      (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
      (local.set $v1 (i64.rotl (local.get $v1) (i64.const 13)))
      (local.set $v1 (i64.xor (local.get $v1) (local.get $v0)))
      (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
      (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
      (local.set $v3 (i64.rotl (local.get $v3) (i64.const 16)))
      (local.set $v3 (i64.xor (local.get $v3) (local.get $v2)))
      (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
      (local.set $v3 (i64.rotl (local.get $v3) (i64.const 21)))
      (local.set $v3 (i64.xor (local.get $v3) (local.get $v0)))
      (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
      (local.set $v1 (i64.rotl (local.get $v1) (i64.const 17)))
      (local.set $v1 (i64.xor (local.get $v1) (local.get $v2)))
      (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
      (local.set $r (i32.sub (local.get $r) (i32.const 1)))
      (br_if $c_fin (local.get $r)))

    (i64.xor
      (i64.xor (local.get $v0) (local.get $v1))
      (i64.xor (local.get $v2) (local.get $v3))))
)
