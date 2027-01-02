;; dm_utf16_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 UTF-8 to
;; UTF-16 code unit length calculator and codepoint counter.
;;
;; Static data / scratch memory layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   utf8_to_utf16_len(ptr:i32, len:i32) -> i32
;;     Validates UTF-8 (RFC 3629: rejects overlong encodings, surrogates
;;     U+D800..U+DFFF, values > U+10FFFF, truncated sequences, and stray
;;     continuation bytes) and returns the number of UTF-16 code units
;;     (2 per U+10000..U+10FFFF surrogate pair, 1 per BMP codepoint).
;;     Uses a v128 16-byte ASCII fast path (i8x16.bitmask == 0).
;;     Returns -1 on len < 0 or invalid UTF-8.
;;   count_codepoints(ptr:i32, len:i32) -> i32
;;     Counts non-continuation UTF-8 bytes ((b & 0xc0) != 0x80) using a
;;     v128 SIMD128 16-byte fast path (i8x16.eq + i8x16.bitmask + i32.popcnt).
;;     Returns 0 when len <= 0.

(module
  (memory (export "memory") 4)

  ;; Count UTF-16 code units for UTF-8 bytes ptr[0..len), or -1 if invalid.
  (func (export "utf8_to_utf16_len")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $units i32)
    (local $b0 i32)
    (local $b1 i32)
    (local $b2 i32)
    (local $b3 i32)
    (local $cp i32)
    (local $mask i32)

    (if (i32.lt_s (local.get $len) (i32.const 0))
      (then (return (i32.const -1))))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))

        ;; 16-byte SIMD128 ASCII fast path: if no byte has bit 7 set,
        ;; all 16 bytes are ASCII (1 UTF-16 code unit each).
        (if (i32.ge_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16))
          (then
            (local.set $mask
              (i8x16.bitmask (v128.load align=1 (i32.add (local.get $ptr) (local.get $i)))))
            (if (i32.eqz (local.get $mask))
              (then
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (local.set $units (i32.add (local.get $units) (i32.const 16)))
                (br $lp)))))

        (local.set $b0 (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))

        ;; 1-byte ASCII: 0x00..0x7f
        (if (i32.lt_u (local.get $b0) (i32.const 0x80))
          (then
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $units (i32.add (local.get $units) (i32.const 1)))
            (br $lp)))

        ;; 2-byte sequence: lead 0xc2..0xdf, cont 0x80..0xbf
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xc2))
                     (i32.le_u (local.get $b0) (i32.const 0xdf)))
          (then
            (if (i32.gt_u (i32.add (local.get $i) (i32.const 2)) (local.get $len))
              (then (return (i32.const -1))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $ptr) (local.get $i))))
            (if (i32.ne (i32.and (local.get $b1) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (local.set $i (i32.add (local.get $i) (i32.const 2)))
            (local.set $units (i32.add (local.get $units) (i32.const 1)))
            (br $lp)))

        ;; 3-byte sequence: lead 0xe0..0xef
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xe0))
                     (i32.le_u (local.get $b0) (i32.const 0xef)))
          (then
            (if (i32.gt_u (i32.add (local.get $i) (i32.const 3)) (local.get $len))
              (then (return (i32.const -1))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $ptr) (local.get $i))))
            (local.set $b2 (i32.load8_u offset=2 (i32.add (local.get $ptr) (local.get $i))))
            (if (i32.ne (i32.and (local.get $b1) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (if (i32.ne (i32.and (local.get $b2) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (local.set $cp
              (i32.or
                (i32.shl (i32.and (local.get $b0) (i32.const 0x0f)) (i32.const 12))
                (i32.or
                  (i32.shl (i32.and (local.get $b1) (i32.const 0x3f)) (i32.const 6))
                  (i32.and (local.get $b2) (i32.const 0x3f)))))
            ;; Reject overlong (< 0x800) and UTF-16 surrogates (0xd800..0xdfff).
            (if (i32.lt_u (local.get $cp) (i32.const 0x800))
              (then (return (i32.const -1))))
            (if (i32.and (i32.ge_u (local.get $cp) (i32.const 0xd800))
                         (i32.le_u (local.get $cp) (i32.const 0xdfff)))
              (then (return (i32.const -1))))
            (local.set $i (i32.add (local.get $i) (i32.const 3)))
            (local.set $units (i32.add (local.get $units) (i32.const 1)))
            (br $lp)))

        ;; 4-byte sequence: lead 0xf0..0xf4 (surrogate pair -> 2 UTF-16 units)
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xf0))
                     (i32.le_u (local.get $b0) (i32.const 0xf4)))
          (then
            (if (i32.gt_u (i32.add (local.get $i) (i32.const 4)) (local.get $len))
              (then (return (i32.const -1))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $ptr) (local.get $i))))
            (local.set $b2 (i32.load8_u offset=2 (i32.add (local.get $ptr) (local.get $i))))
            (local.set $b3 (i32.load8_u offset=3 (i32.add (local.get $ptr) (local.get $i))))
            (if (i32.ne (i32.and (local.get $b1) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (if (i32.ne (i32.and (local.get $b2) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (if (i32.ne (i32.and (local.get $b3) (i32.const 0xc0)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (local.set $cp
              (i32.or
                (i32.shl (i32.and (local.get $b0) (i32.const 0x07)) (i32.const 18))
                (i32.or
                  (i32.shl (i32.and (local.get $b1) (i32.const 0x3f)) (i32.const 12))
                  (i32.or
                    (i32.shl (i32.and (local.get $b2) (i32.const 0x3f)) (i32.const 6))
                    (i32.and (local.get $b3) (i32.const 0x3f))))))
            ;; Reject overlong (< 0x10000) and out-of-range (> 0x10ffff).
            (if (i32.or (i32.lt_u (local.get $cp) (i32.const 0x10000))
                        (i32.gt_u (local.get $cp) (i32.const 0x10ffff)))
              (then (return (i32.const -1))))
            (local.set $i (i32.add (local.get $i) (i32.const 4)))
            (local.set $units (i32.add (local.get $units) (i32.const 2)))
            (br $lp)))

        ;; Any other lead byte (0x80..0xc1, 0xf5..0xff) is invalid.
        (return (i32.const -1))))

    (local.get $units))

  ;; Count non-continuation UTF-8 bytes: (b & 0xc0) != 0x80.
  (func (export "count_codepoints")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $cnt i32)
    (local $vc0 v128)
    (local $v80 v128)
    (local $v v128)
    (local $cont_mask i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $vc0 (i8x16.splat (i32.const 0xc0)))
    (local.set $v80 (i8x16.splat (i32.const 0x80)))

    ;; 16-byte SIMD128 fast path.
    (block $simd_done
      (loop $slp
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $v (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $cont_mask
          (i8x16.bitmask
            (i8x16.eq (v128.and (local.get $v) (local.get $vc0)) (local.get $v80))))
        (local.set $cnt
          (i32.add (local.get $cnt) (i32.sub (i32.const 16) (i32.popcnt (local.get $cont_mask)))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $slp)))

    ;; Scalar tail (0..15 bytes).
    (block $tail_done
      (loop $tlp
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.ne
              (i32.and (i32.load8_u (i32.add (local.get $ptr) (local.get $i))) (i32.const 0xc0))
              (i32.const 0x80))
          (then
            (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $tlp)))

    (local.get $cnt))
)
