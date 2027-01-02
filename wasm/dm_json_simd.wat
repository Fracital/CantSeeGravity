;; dm_json_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 JSON string
;; safety scanner and exact escaped-length calculator.
;;
;; Static data layout (caller buffers must reside at offset >= 256):
;;     0..255 : 256-byte JSON escape extra-length LUT:
;;                0 for safe bytes
;;                1 for '"', '\', '\b', '\f', '\n', '\r', '\t'
;;                5 for all other control bytes < 0x20 (encoded as \u00xx)
;;
;; Exports:
;;   memory
;;   json_scan_safe(ptr, len) -> 0_or_1
;;     Returns 1 if ptr[0..len) contains no '"', '\', or control byte < 0x20,
;;     else 0. Empty input (len <= 0) returns 1.
;;   json_escape_len(ptr, len) -> i32
;;     Returns the exact escaped byte length of ptr[0..len) (without outer
;;     quotes), handling '"', '\', '\b', '\f', '\n', '\r', '\t', and remaining
;;     bytes < 0x20 as \u00xx. Returns 0 for len <= 0.

(module
  (memory (export "memory") 4)

  ;; Offset 0..255: extra bytes added per input byte when JSON-escaped.
  ;;   0x08 (\b), 0x09 (\t), 0x0a (\n), 0x0c (\f), 0x0d (\r): +1
  ;;   other 0x00..0x1f (\u00xx): +5
  ;;   0x22 (") and 0x5c (\): +1
  (data (i32.const 0)
    "\05\05\05\05\05\05\05\05\01\01\01\05\01\01\05\05"
    "\05\05\05\05\05\05\05\05\05\05\05\05\05\05\05\05"
    "\00\00\01\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\01\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00")

  (global $v_20 v128 (v128.const i8x16 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32))
  (global $v_quote v128 (v128.const i8x16 34 34 34 34 34 34 34 34 34 34 34 34 34 34 34 34))
  (global $v_bslash v128 (v128.const i8x16 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92))

  ;; Return 1 if ptr[0..len) needs no JSON escaping, else 0.
  (func (export "json_scan_safe")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $w v128)
    (local $v20 v128)
    (local $vq v128)
    (local $vbs v128)
    (local $b i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 1))))

    (local.set $v20 (global.get $v_20))
    (local.set $vq (global.get $v_quote))
    (local.set $vbs (global.get $v_bslash))

    ;; SIMD128 16-byte fast scan.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $w (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (if (v128.any_true
              (v128.or
                (i8x16.lt_u (local.get $w) (local.get $v20))
                (v128.or
                  (i8x16.eq (local.get $w) (local.get $vq))
                  (i8x16.eq (local.get $w) (local.get $vbs)))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.load8_u (local.get $b))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const 1))

  ;; Compute exact JSON-escaped byte length of ptr[0..len) without writing output.
  (func (export "json_escape_len")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $extra i32)
    (local $w v128)
    (local $v20 v128)
    (local $vq v128)
    (local $vbs v128)
    (local $mask i32)
    (local $pos i32)
    (local $b i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $v20 (global.get $v_20))
    (local.set $vq (global.get $v_quote))
    (local.set $vbs (global.get $v_bslash))

    ;; SIMD128 16-byte loop: skip clean chunks, visit only flagged lanes.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $w (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $mask
          (i8x16.bitmask
            (v128.or
              (i8x16.lt_u (local.get $w) (local.get $v20))
              (v128.or
                (i8x16.eq (local.get $w) (local.get $vq))
                (i8x16.eq (local.get $w) (local.get $vbs))))))
        (block $hits_done
          (loop $hits
            (br_if $hits_done (i32.eqz (local.get $mask)))
            (local.set $pos (i32.add (local.get $i) (i32.ctz (local.get $mask))))
            (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $pos))))
            (local.set $extra (i32.add (local.get $extra) (i32.load8_u (local.get $b))))
            (local.set $mask (i32.and (local.get $mask) (i32.sub (local.get $mask) (i32.const 1))))
            (br $hits)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (local.set $extra (i32.add (local.get $extra) (i32.load8_u (local.get $b))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.add (local.get $len) (local.get $extra)))
)
