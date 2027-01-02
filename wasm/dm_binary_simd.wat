;; dm_binary_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 binary
;; content detection and line-ending scan.
;;
;; Static data / scratch memory layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   is_binary(ptr:i32, len:i32) -> i32
;;     Scans ptr[0..len) for any NUL (0x00) byte using 64-byte unrolled v128
;;     i8x16.eq + v128.or + v128.any_true. Returns 1 if binary, else 0.
;;     Returns 0 when len <= 0.
;;   find_line_end(ptr:i32, len:i32) -> i32
;;     Returns the byte offset of the first '\n' (0x0a) or '\r' (0x0d) in
;;     ptr[0..len), or len if none is found (0 when len <= 0).

(module
  (memory (export "memory") 4)

  (global $v_zero v128 (v128.const i8x16 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0))
  (global $v_lf v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))
  (global $v_cr v128 (v128.const i8x16 13 13 13 13 13 13 13 13 13 13 13 13 13 13 13 13))

  ;; Return 1 if ptr[0..len) contains any NUL byte (0x00), else 0.
  (func (export "is_binary")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $p i32)
    (local $z v128)
    (local $hit v128)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $z (global.get $v_zero))

    ;; 64-byte unrolled SIMD128 NUL scan.
    (block $v64_done
      (loop $v64
        (br_if $v64_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 64)))
        (local.set $p (i32.add (local.get $ptr) (local.get $i)))
        (local.set $hit
          (v128.or
            (v128.or
              (i8x16.eq (v128.load align=1 (local.get $p)) (local.get $z))
              (i8x16.eq (v128.load align=1 offset=16 (local.get $p)) (local.get $z)))
            (v128.or
              (i8x16.eq (v128.load align=1 offset=32 (local.get $p)) (local.get $z))
              (i8x16.eq (v128.load align=1 offset=48 (local.get $p)) (local.get $z)))))
        (if (v128.any_true (local.get $hit))
          (then (return (i32.const 1))))
        (local.set $i (i32.add (local.get $i) (i32.const 64)))
        (br $v64)))

    ;; 16-byte SIMD128 loop.
    (block $v16_done
      (loop $v16
        (br_if $v16_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (if (v128.any_true
              (i8x16.eq
                (v128.load align=1 (i32.add (local.get $ptr) (local.get $i)))
                (local.get $z)))
          (then (return (i32.const 1))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $v16)))

    ;; Scalar tail (0..15 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eqz (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
          (then (return (i32.const 1))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const 0))

  ;; Return offset of first '\n' (0x0a) or '\r' (0x0d) in ptr[0..len), or len.
  (func (export "find_line_end")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $b i32)
    (local $v v128)
    (local $vlf v128)
    (local $vcr v128)
    (local $mask i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $vlf (global.get $v_lf))
    (local.set $vcr (global.get $v_cr))

    ;; 16-byte SIMD128 line-ending scan.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $v (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $mask
          (i8x16.bitmask
            (v128.or
              (i8x16.eq (local.get $v) (local.get $vlf))
              (i8x16.eq (local.get $v) (local.get $vcr)))))
        (if (local.get $mask)
          (then (return (i32.add (local.get $i) (i32.ctz (local.get $mask))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail (0..15 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.or (i32.eq (local.get $b) (i32.const 10))
                    (i32.eq (local.get $b) (i32.const 13)))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (local.get $len))
)
