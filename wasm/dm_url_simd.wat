;; dm_url_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 URL query
;; scanner and path safety validator.
;;
;; Exports:
;;   memory
;;   url_find_query(ptr, len) -> offset_or_neg1
;;     v128 SIMD128 scan for '?' (0x3f) and '#' (0x23). Returns the byte offset
;;     of the first '?' if it appears before any '#', otherwise -1.
;;   path_is_safe(ptr, len) -> 0_or_1
;;     v128 SIMD128 check that rejects empty inputs, NUL, control chars (< 0x20),
;;     backslash ('\', 0x5c), and '..' path segments. Returns 1 if safe, else 0.

(module
  (memory (export "memory") 4)

  (global $v_q v128 (v128.const i8x16 63 63 63 63 63 63 63 63 63 63 63 63 63 63 63 63))
  (global $v_h v128 (v128.const i8x16 35 35 35 35 35 35 35 35 35 35 35 35 35 35 35 35))
  (global $v_20 v128 (v128.const i8x16 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32))
  (global $v_bs v128 (v128.const i8x16 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92))
  (global $v_dot v128 (v128.const i8x16 46 46 46 46 46 46 46 46 46 46 46 46 46 46 46 46))

  ;; Find first '?' before any '#' in ptr[0..len).
  (func (export "url_find_query")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $w v128)
    (local $vq v128)
    (local $vh v128)
    (local $hit v128)
    (local $mask i32)
    (local $pos i32)
    (local $b i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const -1))))

    (local.set $vq (global.get $v_q))
    (local.set $vh (global.get $v_h))

    ;; SIMD128 16-byte scan loop.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $w (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $hit
          (v128.or
            (i8x16.eq (local.get $w) (local.get $vq))
            (i8x16.eq (local.get $w) (local.get $vh))))
        (local.set $mask (i8x16.bitmask (local.get $hit)))
        (if (local.get $mask)
          (then
            (local.set $pos (i32.add (local.get $i) (i32.ctz (local.get $mask))))
            (if (i32.eq (i32.load8_u (i32.add (local.get $ptr) (local.get $pos))) (i32.const 63))
              (then (return (local.get $pos))))
            (return (i32.const -1))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.eq (local.get $b) (i32.const 63)) ;; '?'
          (then (return (local.get $i))))
        (if (i32.eq (local.get $b) (i32.const 35)) ;; '#'
          (then (return (i32.const -1))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const -1))

  ;; Return 1 if byte index pos starts a ".." path segment in ptr[0..len).
  (func $is_dotdot_at
    (param $ptr i32) (param $len i32) (param $pos i32)
    (result i32)
    ;; Must have a second byte within bounds and it must be '.'.
    (if (i32.ge_u (i32.add (local.get $pos) (i32.const 1)) (local.get $len))
      (then (return (i32.const 0))))
    (if (i32.ne (i32.load8_u (i32.add (local.get $ptr) (i32.add (local.get $pos) (i32.const 1)))) (i32.const 46))
      (then (return (i32.const 0))))
    ;; Preceded by start-of-string or '/'.
    (if (i32.gt_u (local.get $pos) (i32.const 0))
      (then
        (if (i32.ne (i32.load8_u (i32.add (local.get $ptr) (i32.sub (local.get $pos) (i32.const 1)))) (i32.const 47))
          (then (return (i32.const 0))))))
    ;; Followed by end-of-string or '/'.
    (if (i32.lt_u (i32.add (local.get $pos) (i32.const 2)) (local.get $len))
      (then
        (if (i32.ne (i32.load8_u (i32.add (local.get $ptr) (i32.add (local.get $pos) (i32.const 2)))) (i32.const 47))
          (then (return (i32.const 0))))))
    (i32.const 1))

  ;; Validate path safety: rejects empty, NUL, control chars (< 0x20), '\', and ".." segments.
  (func (export "path_is_safe")
    (param $ptr i32) (param $len i32)
    (result i32)
    (local $i i32)
    (local $w v128)
    (local $v20 v128)
    (local $vbs v128)
    (local $vdot v128)
    (local $bad_mask i32)
    (local $dot_mask i32)
    (local $pos i32)
    (local $b i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $v20 (global.get $v_20))
    (local.set $vbs (global.get $v_bs))
    (local.set $vdot (global.get $v_dot))

    ;; SIMD128 16-byte scan loop.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $w (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $bad_mask
          (i8x16.bitmask
            (v128.or
              (i8x16.lt_u (local.get $w) (local.get $v20))
              (i8x16.eq (local.get $w) (local.get $vbs)))))
        (if (local.get $bad_mask)
          (then (return (i32.const 0))))
        (local.set $dot_mask (i8x16.bitmask (i8x16.eq (local.get $w) (local.get $vdot))))
        (block $dots_done
          (loop $dots
            (br_if $dots_done (i32.eqz (local.get $dot_mask)))
            (local.set $pos (i32.add (local.get $i) (i32.ctz (local.get $dot_mask))))
            (if (call $is_dotdot_at (local.get $ptr) (local.get $len) (local.get $pos))
              (then (return (i32.const 0))))
            (local.set $dot_mask (i32.and (local.get $dot_mask) (i32.sub (local.get $dot_mask) (i32.const 1))))
            (br $dots)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.or (i32.lt_u (local.get $b) (i32.const 32))
                    (i32.eq (local.get $b) (i32.const 92)))
          (then (return (i32.const 0))))
        (if (i32.eq (local.get $b) (i32.const 46))
          (then
            (if (call $is_dotdot_at (local.get $ptr) (local.get $len) (local.get $i))
              (then (return (i32.const 0))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const 1))
)
