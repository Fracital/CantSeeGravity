;; dm_line_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 byte
;; counting and Nth-line offset indexing.
;;
;; Static data layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory
;;   count_byte(ptr, len, byte) -> i32
;;     Counts occurrences of (byte & 0xff) in ptr[0..len) using v128
;;     i8x16.eq + i8x16.bitmask + i32.popcnt (64 bytes/iter unrolled).
;;     Returns 0 when len <= 0.
;;   find_nth_line(ptr, len, n) -> i32
;;     Returns the byte offset of the start of the Nth 0-indexed line
;;     separated by '\n' (0x0a), or -1 if out of range (n < 0 or fewer lines).
;;     Line 0 returns 0 for len >= 0; a trailing '\n' at len - 1 does not
;;     create a new line at offset len.

(module
  (memory (export "memory") 4)

  (global $v_nl v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))

  ;; Count occurrences of (byte & 0xff) in ptr[0..len).
  (func (export "count_byte")
    (param $ptr i32) (param $len i32) (param $byte i32)
    (result i32)
    (local $target i32)
    (local $v_t v128)
    (local $i i32)
    (local $p i32)
    (local $count i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    (local.set $target (i32.and (local.get $byte) (i32.const 0xff)))
    (local.set $v_t (i8x16.splat (local.get $target)))

    ;; 64-byte unrolled SIMD128 loop (4 x i8x16.eq + bitmask + popcnt).
    (block $v64_done
      (loop $v64
        (br_if $v64_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 64)))
        (local.set $p (i32.add (local.get $ptr) (local.get $i)))
        (local.set $count
          (i32.add (local.get $count)
            (i32.add
              (i32.add
                (i32.popcnt (i8x16.bitmask (i8x16.eq (v128.load align=1 (local.get $p)) (local.get $v_t))))
                (i32.popcnt (i8x16.bitmask (i8x16.eq (v128.load align=1 offset=16 (local.get $p)) (local.get $v_t)))))
              (i32.add
                (i32.popcnt (i8x16.bitmask (i8x16.eq (v128.load align=1 offset=32 (local.get $p)) (local.get $v_t))))
                (i32.popcnt (i8x16.bitmask (i8x16.eq (v128.load align=1 offset=48 (local.get $p)) (local.get $v_t))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 64)))
        (br $v64)))

    ;; 16-byte SIMD128 loop.
    (block $v16_done
      (loop $v16
        (br_if $v16_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $count
          (i32.add (local.get $count)
            (i32.popcnt
              (i8x16.bitmask
                (i8x16.eq
                  (v128.load align=1 (i32.add (local.get $ptr) (local.get $i)))
                  (local.get $v_t))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $v16)))

    ;; Scalar tail (0..15 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $ptr) (local.get $i))) (local.get $target))
          (then (local.set $count (i32.add (local.get $count) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (local.get $count))

  ;; Return byte offset of start of Nth 0-indexed line in ptr[0..len), or -1.
  (func (export "find_nth_line")
    (param $ptr i32) (param $len i32) (param $n i32)
    (result i32)
    (local $v_nl v128)
    (local $i i32)
    (local $rem i32)
    (local $mask i32)
    (local $pc i32)
    (local $bit i32)
    (local $pos i32)

    (if (i32.or (i32.lt_s (local.get $n) (i32.const 0))
                (i32.lt_s (local.get $len) (i32.const 0)))
      (then (return (i32.const -1))))
    (if (i32.eq (local.get $n) (i32.const 0))
      (then (return (i32.const 0))))
    (if (i32.eq (local.get $len) (i32.const 0))
      (then (return (i32.const -1))))

    (local.set $rem (local.get $n))
    (local.set $v_nl (global.get $v_nl))

    ;; 16-byte SIMD128 newline scan.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $mask
          (i8x16.bitmask
            (i8x16.eq
              (v128.load align=1 (i32.add (local.get $ptr) (local.get $i)))
              (local.get $v_nl))))
        (if (local.get $mask)
          (then
            (local.set $pc (i32.popcnt (local.get $mask)))
            (if (i32.gt_u (local.get $rem) (local.get $pc))
              (then
                (local.set $rem (i32.sub (local.get $rem) (local.get $pc))))
              (else
                ;; Target newline is inside this 16-byte mask.
                (loop $pick
                  (local.set $bit (i32.ctz (local.get $mask)))
                  (local.set $rem (i32.sub (local.get $rem) (i32.const 1)))
                  (if (i32.eq (local.get $rem) (i32.const 0))
                    (then
                      (local.set $pos (i32.add (i32.add (local.get $i) (local.get $bit)) (i32.const 1)))
                      (if (i32.lt_u (local.get $pos) (local.get $len))
                        (then (return (local.get $pos)))
                        (else (return (i32.const -1))))))
                  (local.set $mask (i32.and (local.get $mask) (i32.sub (local.get $mask) (i32.const 1))))
                  (br $pick))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail (0..15 bytes).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $ptr) (local.get $i))) (i32.const 10))
          (then
            (local.set $rem (i32.sub (local.get $rem) (i32.const 1)))
            (if (i32.eq (local.get $rem) (i32.const 0))
              (then
                (local.set $pos (i32.add (local.get $i) (i32.const 1)))
                (if (i32.lt_u (local.get $pos) (local.get $len))
                  (then (return (local.get $pos)))
                  (else (return (i32.const -1))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const -1))
)
