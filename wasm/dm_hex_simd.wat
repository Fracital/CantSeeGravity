;; dm_hex_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 hex codec.
;;
;; Static data layout (caller buffers must reside at offset >= 16):
;;     0..15 : "0123456789abcdef" lowercase hex LUT
;;
;; Exports:
;;   memory
;;   hex_encode(src, len, dst) -> i32
;;     Lowercase hex-encodes src[0..len) into dst[0..2*len) using v128
;;     i8x16.swizzle + i8x16.shuffle (16 bytes -> 32 hex chars/iter).
;;     Returns 2 * len (0 for len <= 0).
;;   hex_decode(src, len, dst) -> i32
;;     Decodes ASCII hex src[0..len) (accepts 0-9, a-f, A-F) into
;;     dst[0..len/2) using v128 SIMD128 (32 hex chars -> 16 bytes/iter).
;;     Returns decoded byte length (len / 2), or -1 on negative, odd, or
;;     invalid hex input.

(module
  (memory (export "memory") 4)

  ;; Offset 0..15: lowercase hex digit LUT.
  (data (i32.const 0) "0123456789abcdef")

  (global $v_0f v128 (v128.const i8x16 15 15 15 15 15 15 15 15 15 15 15 15 15 15 15 15))
  (global $v_20 v128 (v128.const i8x16 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32))
  (global $v_30 v128 (v128.const i8x16 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48))
  (global $v_61 v128 (v128.const i8x16 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97))
  (global $v_10 v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))
  (global $v_6  v128 (v128.const i8x16 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6))

  ;; Encode src[0..len) to lowercase ASCII hex at dst[0..2*len). Returns 2 * len.
  (func (export "hex_encode")
    (param $src i32) (param $len i32) (param $dst i32)
    (result i32)
    (local $i i32)
    (local $o i32)
    (local $b i32)
    (local $lut v128)
    (local $v0f v128)
    (local $in v128)
    (local $hi v128)
    (local $lo v128)
    (local $hc v128)
    (local $lc v128)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $lut (v128.load align=1 (i32.const 0)))
    (local.set $v0f (global.get $v_0f))

    ;; SIMD128 loop: 16 input bytes -> 32 lowercase hex chars per iteration.
    (block $simd_done
      (loop $slp
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $in (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $hi
          (i8x16.swizzle
            (local.get $lut)
            (v128.and (i32x4.shr_u (local.get $in) (i32.const 4)) (local.get $v0f))))
        (local.set $lo
          (i8x16.swizzle
            (local.get $lut)
            (v128.and (local.get $in) (local.get $v0f))))
        (local.set $hc
          (i8x16.shuffle
            0 16 1 17 2 18 3 19 4 20 5 21 6 22 7 23
            (local.get $hi) (local.get $lo)))
        (local.set $lc
          (i8x16.shuffle
            8 24 9 25 10 26 11 27 12 28 13 29 14 30 15 31
            (local.get $hi) (local.get $lo)))
        (v128.store align=1 (i32.add (local.get $dst) (local.get $o)) (local.get $hc))
        (v128.store offset=16 align=1 (i32.add (local.get $dst) (local.get $o)) (local.get $lc))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (local.set $o (i32.add (local.get $o) (i32.const 32)))
        (br $slp)))

    ;; Scalar tail.
    (block $tail_done
      (loop $tlp
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (i32.store8 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.shr_u (local.get $b) (i32.const 4))))
        (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.and (local.get $b) (i32.const 15))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (local.set $o (i32.add (local.get $o) (i32.const 2)))
        (br $tlp)))

    (local.get $o))

  ;; Decode a single ASCII hex character to 0..15, or -1 if invalid.
  (func $hex_val (param $c i32) (result i32)
    (local $d i32)
    (local.set $d (i32.sub (local.get $c) (i32.const 48)))
    (if (i32.lt_u (local.get $d) (i32.const 10))
      (then (return (local.get $d))))
    (local.set $d (i32.sub (i32.or (local.get $c) (i32.const 32)) (i32.const 97)))
    (if (i32.lt_u (local.get $d) (i32.const 6))
      (then (return (i32.add (local.get $d) (i32.const 10)))))
    (i32.const -1))

  ;; Decode ASCII hex src[0..len) into dst[0..len/2). Returns len/2 or -1.
  (func (export "hex_decode")
    (param $src i32) (param $len i32) (param $dst i32)
    (result i32)
    (local $i i32)
    (local $o i32)
    (local $c0 v128) (local $c1 v128)
    (local $d0 v128) (local $d1 v128)
    (local $a0 v128) (local $a1 v128)
    (local $isd0 v128) (local $isd1 v128)
    (local $isa0 v128) (local $isa1 v128)
    (local $n0 v128) (local $n1 v128)
    (local $hi v128) (local $lo v128)
    (local $v20 v128) (local $v30 v128) (local $v61 v128)
    (local $v10 v128) (local $v6 v128)
    (local $h i32) (local $l i32)

    (if (i32.lt_s (local.get $len) (i32.const 0))
      (then (return (i32.const -1))))
    (if (i32.and (local.get $len) (i32.const 1))
      (then (return (i32.const -1))))
    (if (i32.eqz (local.get $len))
      (then (return (i32.const 0))))

    (local.set $v20 (global.get $v_20))
    (local.set $v30 (global.get $v_30))
    (local.set $v61 (global.get $v_61))
    (local.set $v10 (global.get $v_10))
    (local.set $v6 (global.get $v_6))

    ;; SIMD128 loop: 32 ASCII hex chars -> 16 decoded bytes per iteration.
    (block $simd_done
      (loop $slp
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 32)))
        (local.set $c0 (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $c1 (v128.load offset=16 align=1 (i32.add (local.get $src) (local.get $i))))

        (local.set $d0 (i8x16.sub (local.get $c0) (local.get $v30)))
        (local.set $d1 (i8x16.sub (local.get $c1) (local.get $v30)))
        (local.set $a0 (i8x16.sub (v128.or (local.get $c0) (local.get $v20)) (local.get $v61)))
        (local.set $a1 (i8x16.sub (v128.or (local.get $c1) (local.get $v20)) (local.get $v61)))

        (local.set $isd0 (i8x16.lt_u (local.get $d0) (local.get $v10)))
        (local.set $isd1 (i8x16.lt_u (local.get $d1) (local.get $v10)))
        (local.set $isa0 (i8x16.lt_u (local.get $a0) (local.get $v6)))
        (local.set $isa1 (i8x16.lt_u (local.get $a1) (local.get $v6)))

        ;; Validate all 32 input bytes are ASCII hex.
        (if (i32.ne
              (i32.and
                (i8x16.bitmask (v128.or (local.get $isd0) (local.get $isa0)))
                (i8x16.bitmask (v128.or (local.get $isd1) (local.get $isa1))))
              (i32.const 0xffff))
          (then (return (i32.const -1))))

        (local.set $n0 (v128.bitselect (local.get $d0) (i8x16.add (local.get $a0) (local.get $v10)) (local.get $isd0)))
        (local.set $n1 (v128.bitselect (local.get $d1) (i8x16.add (local.get $a1) (local.get $v10)) (local.get $isd1)))

        (local.set $hi
          (i8x16.shuffle
            0 2 4 6 8 10 12 14 16 18 20 22 24 26 28 30
            (local.get $n0) (local.get $n1)))
        (local.set $lo
          (i8x16.shuffle
            1 3 5 7 9 11 13 15 17 19 21 23 25 27 29 31
            (local.get $n0) (local.get $n1)))
        ;; Safe across byte lanes because every nibble in hi is in 0x00..0x0f.
        (v128.store align=1
          (i32.add (local.get $dst) (local.get $o))
          (v128.or (i32x4.shl (local.get $hi) (i32.const 4)) (local.get $lo)))

        (local.set $i (i32.add (local.get $i) (i32.const 32)))
        (local.set $o (i32.add (local.get $o) (i32.const 16)))
        (br $slp)))

    ;; Scalar tail (even number of remaining bytes, 0..30).
    (block $tail_done
      (loop $tlp
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $h (call $hex_val (i32.load8_u (i32.add (local.get $src) (local.get $i)))))
        (local.set $l (call $hex_val (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i)))))
        (if (i32.lt_s (i32.or (local.get $h) (local.get $l)) (i32.const 0))
          (then (return (i32.const -1))))
        (i32.store8 (i32.add (local.get $dst) (local.get $o))
          (i32.or (i32.shl (local.get $h) (i32.const 4)) (local.get $l)))
        (local.set $i (i32.add (local.get $i) (i32.const 2)))
        (local.set $o (i32.add (local.get $o) (i32.const 1)))
        (br $tlp)))

    (local.get $o))
)
