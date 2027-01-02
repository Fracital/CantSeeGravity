;; dm_crc32_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 CRC-32
;; (IEEE 802.3) and CRC-32C (Castagnoli) with slicing-by-8 lookup tables.
;;
;; Static data layout (caller buffers must reside at offset >= 16384 / 0x4000):
;;       0..8191  : IEEE 802.3 slicing-by-8 tables T0..T7 (poly 0xEDB88320)
;;    8192..16383 : Castagnoli slicing-by-8 tables C0..C7 (poly 0x82F63B78)
;; Tables are generated at module instantiation via (start $init_tables) so
;; the compiled .wasm binary stays compact.
;;
;; Exports:
;;   memory
;;   crc32_ieee(init, ptr, len) -> i32
;;     Computes IEEE 802.3 CRC-32 (reflected poly 0xEDB88320). Pass init=0 for
;;     a fresh checksum; pass the previous return value to stream chunks.
;;     "123456789" -> 0xCBF43926.
;;   crc32c(init, ptr, len) -> i32
;;     Computes Castagnoli CRC-32C (reflected poly 0x82F63B78). Pass init=0 for
;;     a fresh checksum; pass the previous return value to stream chunks.
;;     "123456789" -> 0xE3069283.

(module
  (memory (export "memory") 4)

  ;; Populate slicing-by-8 tables for one reflected polynomial at base offset.
  (func $build_table (param $base i32) (param $poly i32)
    (local $i i32)
    (local $j i32)
    (local $c i32)
    (local $off i32)

    ;; T0[0..255]: standard 1-byte reflected CRC table.
    (local.set $i (i32.const 0))
    (loop $t0
      (local.set $c (local.get $i))
      (local.set $j (i32.const 0))
      (loop $bit
        (if (i32.and (local.get $c) (i32.const 1))
          (then
            (local.set $c (i32.xor (i32.shr_u (local.get $c) (i32.const 1)) (local.get $poly))))
          (else
            (local.set $c (i32.shr_u (local.get $c) (i32.const 1)))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br_if $bit (i32.lt_u (local.get $j) (i32.const 8))))
      (i32.store align=4
        (i32.add (local.get $base) (i32.shl (local.get $i) (i32.const 2)))
        (local.get $c))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $t0 (i32.lt_u (local.get $i) (i32.const 256))))

    ;; T1..T7[0..255]: slicing-by-8 extension tables.
    (local.set $i (i32.const 0))
    (loop $ext_i
      (local.set $off (i32.shl (local.get $i) (i32.const 2)))
      (local.set $c (i32.load align=4 (i32.add (local.get $base) (local.get $off))))
      (local.set $j (i32.const 1))
      (loop $ext_j
        (local.set $c
          (i32.xor
            (i32.load align=4
              (i32.add (local.get $base)
                (i32.shl (i32.and (local.get $c) (i32.const 0xff)) (i32.const 2))))
            (i32.shr_u (local.get $c) (i32.const 8))))
        (i32.store align=4
          (i32.add (local.get $base)
            (i32.add (i32.shl (local.get $j) (i32.const 10)) (local.get $off)))
          (local.get $c))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br_if $ext_j (i32.lt_u (local.get $j) (i32.const 8))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $ext_i (i32.lt_u (local.get $i) (i32.const 256)))))

  (func $init_tables
    (call $build_table (i32.const 0) (i32.const 0xedb88320))
    (call $build_table (i32.const 8192) (i32.const 0x82f63b78)))

  (start $init_tables)

  ;; Slicing-by-8 step on two little-endian u32 words (w0 = bytes 0..3, w1 = bytes 4..7).
  (func $slice8 (param $base i32) (param $crc i32) (param $w0 i32) (param $w1 i32) (result i32)
    (local $x i32)
    (local.set $x (i32.xor (local.get $crc) (local.get $w0)))
    (i32.xor
      (i32.xor
        (i32.xor
          (i32.load align=4 offset=7168
            (i32.add (local.get $base) (i32.shl (i32.and (local.get $x) (i32.const 0xff)) (i32.const 2))))
          (i32.load align=4 offset=6144
            (i32.add (local.get $base) (i32.shl (i32.and (i32.shr_u (local.get $x) (i32.const 8)) (i32.const 0xff)) (i32.const 2)))))
        (i32.xor
          (i32.load align=4 offset=5120
            (i32.add (local.get $base) (i32.shl (i32.and (i32.shr_u (local.get $x) (i32.const 16)) (i32.const 0xff)) (i32.const 2))))
          (i32.load align=4 offset=4096
            (i32.add (local.get $base) (i32.shl (i32.shr_u (local.get $x) (i32.const 24)) (i32.const 2))))))
      (i32.xor
        (i32.xor
          (i32.load align=4 offset=3072
            (i32.add (local.get $base) (i32.shl (i32.and (local.get $w1) (i32.const 0xff)) (i32.const 2))))
          (i32.load align=4 offset=2048
            (i32.add (local.get $base) (i32.shl (i32.and (i32.shr_u (local.get $w1) (i32.const 8)) (i32.const 0xff)) (i32.const 2)))))
        (i32.xor
          (i32.load align=4 offset=1024
            (i32.add (local.get $base) (i32.shl (i32.and (i32.shr_u (local.get $w1) (i32.const 16)) (i32.const 0xff)) (i32.const 2))))
          (i32.load align=4
            (i32.add (local.get $base) (i32.shl (i32.shr_u (local.get $w1) (i32.const 24)) (i32.const 2))))))))

  ;; Shared CRC loop unrolled 16 bytes/iter (2 x slicing-by-8).
  (func $crc32_run (param $base i32) (param $init i32) (param $ptr i32) (param $len i32) (result i32)
    (local $crc i32)
    (local $i i32)
    (local $p i32)
    (local $b i32)

    (local.set $crc (i32.xor (local.get $init) (i32.const -1)))
    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.xor (local.get $crc) (i32.const -1)))))

    ;; 16-byte unrolled loop (2 x slicing-by-8 per iteration).
    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $p (i32.add (local.get $ptr) (local.get $i)))
        (local.set $crc
          (call $slice8 (local.get $base) (local.get $crc)
            (i32.load align=1 (local.get $p))
            (i32.load align=1 offset=4 (local.get $p))))
        (local.set $crc
          (call $slice8 (local.get $base) (local.get $crc)
            (i32.load align=1 offset=8 (local.get $p))
            (i32.load align=1 offset=12 (local.get $p))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    ;; 8-byte step if remaining >= 8.
    (if (i32.ge_u (i32.sub (local.get $len) (local.get $i)) (i32.const 8))
      (then
        (local.set $crc
          (call $slice8 (local.get $base) (local.get $crc)
            (i32.load align=1 (i32.add (local.get $ptr) (local.get $i)))
            (i32.load align=1 offset=4 (i32.add (local.get $ptr) (local.get $i)))))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))))

    ;; Scalar tail (0..7 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (local.set $crc
          (i32.xor
            (i32.load align=4
              (i32.add (local.get $base)
                (i32.shl (i32.and (i32.xor (local.get $crc) (local.get $b)) (i32.const 0xff)) (i32.const 2))))
            (i32.shr_u (local.get $crc) (i32.const 8))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.xor (local.get $crc) (i32.const -1)))

  (func (export "crc32_ieee") (param $init i32) (param $ptr i32) (param $len i32) (result i32)
    (call $crc32_run (i32.const 0) (local.get $init) (local.get $ptr) (local.get $len)))

  (func (export "crc32c") (param $init i32) (param $ptr i32) (param $len i32) (result i32)
    (call $crc32_run (i32.const 8192) (local.get $init) (local.get $ptr) (local.get $len)))
)
