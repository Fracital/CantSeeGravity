;; dm_diff_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 byte diff
;; helpers and line FNV-1a hasher.
;;
;; Exports:
;;   memory
;;   common_prefix(a, alen, b, blen) -> count
;;     v128 SIMD128 16-byte forward compare. Returns length of longest shared
;;     prefix in bytes.
;;   common_suffix(a, alen, b, blen) -> count
;;     v128 SIMD128 16-byte reverse compare. Returns length of longest shared
;;     suffix in bytes.
;;   hash_lines(src, len, out_hashes, max_lines) -> count
;;     v128 SIMD128 newline ('\n', 0x0a) scan + FNV-1a 32-bit hash per line
;;     (excluding the '\n' delimiter). Writes little-endian i32 hashes to
;;     out_hashes[0..count) and returns count. Does not emit a trailing empty
;;     line after a final '\n'.

(module
  (memory (export "memory") 4)

  (global $v_nl v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))

  ;; Longest shared byte prefix of a[0..alen) and b[0..blen).
  (func (export "common_prefix")
    (param $a i32) (param $alen i32) (param $b i32) (param $blen i32)
    (result i32)
    (local $min_len i32)
    (local $i i32)
    (local $va v128)
    (local $vb v128)
    (local $diff i32)

    (if (i32.or (i32.le_s (local.get $alen) (i32.const 0))
                (i32.le_s (local.get $blen) (i32.const 0)))
      (then (return (i32.const 0))))

    (local.set $min_len
      (select (local.get $alen) (local.get $blen)
        (i32.lt_u (local.get $alen) (local.get $blen))))

    ;; SIMD128 16-byte forward compare.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $min_len) (local.get $i)) (i32.const 16)))
        (local.set $va (v128.load align=1 (i32.add (local.get $a) (local.get $i))))
        (local.set $vb (v128.load align=1 (i32.add (local.get $b) (local.get $i))))
        (local.set $diff (i32.xor (i8x16.bitmask (i8x16.eq (local.get $va) (local.get $vb))) (i32.const 0xffff)))
        (if (local.get $diff)
          (then (return (i32.add (local.get $i) (i32.ctz (local.get $diff))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $min_len)))
        (if (i32.ne
              (i32.load8_u (i32.add (local.get $a) (local.get $i)))
              (i32.load8_u (i32.add (local.get $b) (local.get $i))))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (local.get $min_len))

  ;; Longest shared byte suffix of a[0..alen) and b[0..blen).
  (func (export "common_suffix")
    (param $a i32) (param $alen i32) (param $b i32) (param $blen i32)
    (result i32)
    (local $min_len i32)
    (local $i i32)
    (local $off i32)
    (local $va v128)
    (local $vb v128)
    (local $diff i32)

    (if (i32.or (i32.le_s (local.get $alen) (i32.const 0))
                (i32.le_s (local.get $blen) (i32.const 0)))
      (then (return (i32.const 0))))

    (local.set $min_len
      (select (local.get $alen) (local.get $blen)
        (i32.lt_u (local.get $alen) (local.get $blen))))

    ;; SIMD128 16-byte reverse compare.
    (block $simd_done
      (loop $simd
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $min_len) (local.get $i)) (i32.const 16)))
        (local.set $off (i32.add (local.get $i) (i32.const 16)))
        (local.set $va (v128.load align=1 (i32.add (local.get $a) (i32.sub (local.get $alen) (local.get $off)))))
        (local.set $vb (v128.load align=1 (i32.add (local.get $b) (i32.sub (local.get $blen) (local.get $off)))))
        (local.set $diff (i32.xor (i8x16.bitmask (i8x16.eq (local.get $va) (local.get $vb))) (i32.const 0xffff)))
        (if (local.get $diff)
          (then
            ;; Highest set bit in 16-bit mask corresponds to the last differing byte.
            (return (i32.add (local.get $i) (i32.sub (i32.clz (local.get $diff)) (i32.const 16))))))
        (local.set $i (local.get $off))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $min_len)))
        (local.set $off (i32.add (local.get $i) (i32.const 1)))
        (if (i32.ne
              (i32.load8_u (i32.add (local.get $a) (i32.sub (local.get $alen) (local.get $off))))
              (i32.load8_u (i32.add (local.get $b) (i32.sub (local.get $blen) (local.get $off)))))
          (then (return (local.get $i))))
        (local.set $i (local.get $off))
        (br $lp)))

    (local.get $min_len))

  ;; FNV-1a 32-bit hash of ptr[start..end).
  (func $fnv1a_32
    (param $ptr i32) (param $start i32) (param $end i32)
    (result i32)
    (local $h i32)
    (local $i i32)
    (local.set $h (i32.const 0x811c9dc5))
    (local.set $i (local.get $start))
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
        (local.set $h
          (i32.mul
            (i32.xor (local.get $h) (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
            (i32.const 0x01000193)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))
    (local.get $h))

  ;; Scan newlines with v128 and write FNV-1a 32-bit hash per line to out_hashes.
  (func (export "hash_lines")
    (param $src i32) (param $len i32) (param $out_hashes i32) (param $max_lines i32)
    (result i32)
    (local $count i32)
    (local $line_start i32)
    (local $scan i32)
    (local $line_end i32)
    (local $vnl v128)
    (local $w v128)
    (local $mask i32)
    (local $h i32)

    (if (i32.or (i32.le_s (local.get $len) (i32.const 0))
                (i32.le_s (local.get $max_lines) (i32.const 0)))
      (then (return (i32.const 0))))

    (local.set $vnl (global.get $v_nl))

    (block $all_done
      (loop $lines
        (br_if $all_done
          (i32.or
            (i32.ge_u (local.get $line_start) (local.get $len))
            (i32.ge_u (local.get $count) (local.get $max_lines))))

        ;; Find next '\n' using v128 scan starting at line_start.
        (local.set $scan (local.get $line_start))
        (local.set $line_end (local.get $len))

        (block $nl_found
          (block $simd_done
            (loop $simd
              (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $scan)) (i32.const 16)))
              (local.set $w (v128.load align=1 (i32.add (local.get $src) (local.get $scan))))
              (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $w) (local.get $vnl))))
              (if (local.get $mask)
                (then
                  (local.set $line_end (i32.add (local.get $scan) (i32.ctz (local.get $mask))))
                  (br $nl_found)))
              (local.set $scan (i32.add (local.get $scan) (i32.const 16)))
              (br $simd)))
          (loop $tail
            (br_if $nl_found (i32.ge_u (local.get $scan) (local.get $len)))
            (if (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $scan))) (i32.const 10))
              (then
                (local.set $line_end (local.get $scan))
                (br $nl_found)))
            (local.set $scan (i32.add (local.get $scan) (i32.const 1)))
            (br $tail)))

        (local.set $h (call $fnv1a_32 (local.get $src) (local.get $line_start) (local.get $line_end)))
        (i32.store align=1
          (i32.add (local.get $out_hashes) (i32.shl (local.get $count) (i32.const 2)))
          (local.get $h))
        (local.set $count (i32.add (local.get $count) (i32.const 1)))
        (local.set $line_start
          (select
            (i32.add (local.get $line_end) (i32.const 1))
            (local.get $len)
            (i32.lt_u (local.get $line_end) (local.get $len))))
        (br $lines)))

    (local.get $count))
)
