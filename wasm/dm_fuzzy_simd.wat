;; dm_fuzzy_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 ASCII
;; lowercase substring search and fuzzy subsequence scorer.
;;
;; Static data layout:
;;     0..255 : optional scratch (none required; pure v128 branchless lowercase)
;;
;; Exports:
;;   memory
;;   ci_index_of(hay_ptr, hay_len, needle_ptr, needle_len) -> offset_or_neg1
;;     Case-insensitive ASCII substring search using v128 SIMD128 lowercase.
;;     Returns first matching byte offset, 0 if needle_len == 0, or -1.
;;   fuzzy_score(hay_ptr, hay_len, needle_ptr, needle_len) -> score_or_neg1
;;     Case-insensitive ASCII subsequence scorer for sidebar/command-palette/
;;     jails search. Returns -1 if not a subsequence, 0 if needle_len == 0,
;;     or positive integer score (>= 1, higher is better).

(module
  (memory (export "memory") 4)

  ;; Branchless ASCII lowercase constants for v128:
  ;; lower(x) = x | (((x - 65) <u 26) & 0x20)
  (global $v_A v128 (v128.const i8x16 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65))
  (global $v_26 v128 (v128.const i8x16 26 26 26 26 26 26 26 26 26 26 26 26 26 26 26 26))
  (global $v_20 v128 (v128.const i8x16 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32))

  ;; Scalar branchless ASCII lowercase.
  (func $ascii_lower (param $c i32) (result i32)
    (if (result i32) (i32.lt_u (i32.sub (local.get $c) (i32.const 65)) (i32.const 26))
      (then (i32.or (local.get $c) (i32.const 32)))
      (else (local.get $c))))

  ;; Return 1 if byte is a word boundary delimiter (/, -, _, ., :, space, tab).
  (func $is_boundary (param $c i32) (result i32)
    (if (i32.or (i32.eq (local.get $c) (i32.const 47)) ;; '/'
                (i32.eq (local.get $c) (i32.const 45))) ;; '-'
      (then (return (i32.const 1))))
    (if (i32.or (i32.eq (local.get $c) (i32.const 95)) ;; '_'
                (i32.eq (local.get $c) (i32.const 46))) ;; '.'
      (then (return (i32.const 1))))
    (if (i32.or (i32.eq (local.get $c) (i32.const 58)) ;; ':'
                (i32.eq (local.get $c) (i32.const 32))) ;; ' '
      (then (return (i32.const 1))))
    (i32.eq (local.get $c) (i32.const 9))) ;; '\t'

  ;; Compare hay[pos..pos+len) and needle[0..len) ASCII case-insensitively with v128.
  (func $ci_eq (param $a i32) (param $b i32) (param $len i32) (result i32)
    (local $i i32)
    (local $va v128)
    (local $vb v128)
    (local $la v128)
    (local $lb v128)
    (local $vA v128)
    (local $v26 v128)
    (local $v20 v128)
    (local.set $vA (global.get $v_A))
    (local.set $v26 (global.get $v_26))
    (local.set $v20 (global.get $v_20))

    (block $simd_done
      (loop $slp
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (local.set $va (v128.load align=1 (i32.add (local.get $a) (local.get $i))))
        (local.set $vb (v128.load align=1 (i32.add (local.get $b) (local.get $i))))
        (local.set $la
          (v128.or (local.get $va)
            (v128.and (i8x16.lt_u (i8x16.sub (local.get $va) (local.get $vA)) (local.get $v26)) (local.get $v20))))
        (local.set $lb
          (v128.or (local.get $vb)
            (v128.and (i8x16.lt_u (i8x16.sub (local.get $vb) (local.get $vA)) (local.get $v26)) (local.get $v20))))
        (if (v128.any_true (v128.xor (local.get $la) (local.get $lb)))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $slp)))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.ne
              (call $ascii_lower (i32.load8_u (i32.add (local.get $a) (local.get $i))))
              (call $ascii_lower (i32.load8_u (i32.add (local.get $b) (local.get $i)))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))
    (i32.const 1))

  ;; Case-insensitive ASCII substring search.
  (func (export "ci_index_of")
    (param $hay_ptr i32) (param $hay_len i32) (param $needle_ptr i32) (param $needle_len i32)
    (result i32)
    (local $limit i32)
    (local $i i32)
    (local $n0 i32)
    (local $vn0 v128)
    (local $vA v128)
    (local $v26 v128)
    (local $v20 v128)
    (local $w v128)
    (local $lw v128)
    (local $mask i32)
    (local $pos i32)
    (local $rem i32)

    (if (i32.le_s (local.get $needle_len) (i32.const 0))
      (then (return (i32.const 0))))
    (if (i32.or (i32.lt_s (local.get $hay_len) (i32.const 0))
                (i32.gt_u (local.get $needle_len) (local.get $hay_len)))
      (then (return (i32.const -1))))

    (local.set $limit (i32.add (i32.sub (local.get $hay_len) (local.get $needle_len)) (i32.const 1)))
    (local.set $n0 (call $ascii_lower (i32.load8_u (local.get $needle_ptr))))
    (local.set $vn0 (i8x16.splat (local.get $n0)))
    (local.set $vA (global.get $v_A))
    (local.set $v26 (global.get $v_26))
    (local.set $v20 (global.get $v_20))

    ;; SIMD128 scan for first byte across hay[0..limit).
    (block $simd_done
      (loop $simd
        (local.set $rem (i32.sub (local.get $limit) (local.get $i)))
        (br_if $simd_done (i32.lt_u (local.get $rem) (i32.const 16)))
        (local.set $w (v128.load align=1 (i32.add (local.get $hay_ptr) (local.get $i))))
        (local.set $lw
          (v128.or (local.get $w)
            (v128.and (i8x16.lt_u (i8x16.sub (local.get $w) (local.get $vA)) (local.get $v26)) (local.get $v20))))
        (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $lw) (local.get $vn0))))
        (block $chunk_done
          (loop $bits
            (br_if $chunk_done (i32.eqz (local.get $mask)))
            (local.set $pos (i32.add (local.get $i) (i32.ctz (local.get $mask))))
            (if (call $ci_eq (i32.add (local.get $hay_ptr) (local.get $pos)) (local.get $needle_ptr) (local.get $needle_len))
              (then (return (local.get $pos))))
            ;; Clear lowest set bit.
            (local.set $mask (i32.and (local.get $mask) (i32.sub (local.get $mask) (i32.const 1))))
            (br $bits)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $simd)))

    ;; Scalar tail.
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $limit)))
        (if (i32.eq (call $ascii_lower (i32.load8_u (i32.add (local.get $hay_ptr) (local.get $i)))) (local.get $n0))
          (then
            (if (call $ci_eq (i32.add (local.get $hay_ptr) (local.get $i)) (local.get $needle_ptr) (local.get $needle_len))
              (then (return (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const -1))

  ;; Case-insensitive ASCII subsequence fuzzy scorer.
  ;; Returns -1 if not a subsequence, 0 if needle_len == 0, else >= 1 (higher is better).
  (func (export "fuzzy_score")
    (param $hay_ptr i32) (param $hay_len i32) (param $needle_ptr i32) (param $needle_len i32)
    (result i32)
    (local $hi i32)
    (local $ni i32)
    (local $n_raw i32)
    (local $n_low i32)
    (local $h_raw i32)
    (local $h_low i32)
    (local $first_pos i32)
    (local $prev_pos i32)
    (local $score i32)
    (local $gap i32)
    (local $len_pen i32)
    (local $vA v128)
    (local $v26 v128)
    (local $v20 v128)
    (local $vn v128)
    (local $w v128)
    (local $lw v128)
    (local $mask i32)

    (if (i32.le_s (local.get $needle_len) (i32.const 0))
      (then (return (i32.const 0))))
    (if (i32.or (i32.lt_s (local.get $hay_len) (i32.const 0))
                (i32.gt_u (local.get $needle_len) (local.get $hay_len)))
      (then (return (i32.const -1))))

    (local.set $vA (global.get $v_A))
    (local.set $v26 (global.get $v_26))
    (local.set $v20 (global.get $v_20))
    (local.set $prev_pos (i32.const -2))
    (local.set $first_pos (i32.const -1))

    (block $not_found
      (loop $nloop
        (br_if $not_found (i32.ge_u (local.get $hi) (local.get $hay_len)))
        (local.set $n_raw (i32.load8_u (i32.add (local.get $needle_ptr) (local.get $ni))))
        (local.set $n_low (call $ascii_lower (local.get $n_raw)))
        (local.set $vn (i8x16.splat (local.get $n_low)))

        ;; SIMD128 scan for next matching byte in hay[hi..hay_len).
        (block $found_char
          (loop $simd
            (br_if $found_char (i32.lt_u (i32.sub (local.get $hay_len) (local.get $hi)) (i32.const 16)))
            (local.set $w (v128.load align=1 (i32.add (local.get $hay_ptr) (local.get $hi))))
            (local.set $lw
              (v128.or (local.get $w)
                (v128.and (i8x16.lt_u (i8x16.sub (local.get $w) (local.get $vA)) (local.get $v26)) (local.get $v20))))
            (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $lw) (local.get $vn))))
            (if (local.get $mask)
              (then
                (local.set $hi (i32.add (local.get $hi) (i32.ctz (local.get $mask))))
                (br $found_char)))
            (local.set $hi (i32.add (local.get $hi) (i32.const 16)))
            (br $simd)))

        ;; Scalar tail search for $n_low.
        (block $char_hit
          (loop $slp
            (br_if $not_found (i32.ge_u (local.get $hi) (local.get $hay_len)))
            (local.set $h_raw (i32.load8_u (i32.add (local.get $hay_ptr) (local.get $hi))))
            (local.set $h_low (call $ascii_lower (local.get $h_raw)))
            (br_if $char_hit (i32.eq (local.get $h_low) (local.get $n_low)))
            (local.set $hi (i32.add (local.get $hi) (i32.const 1)))
            (br $slp)))

        (local.set $h_raw (i32.load8_u (i32.add (local.get $hay_ptr) (local.get $hi))))

        ;; Base match score.
        (local.set $score (i32.add (local.get $score) (i32.const 10)))

        ;; Exact ASCII case match bonus.
        (if (i32.eq (local.get $h_raw) (local.get $n_raw))
          (then (local.set $score (i32.add (local.get $score) (i32.const 1)))))

        ;; First match position bookkeeping.
        (if (i32.lt_s (local.get $first_pos) (i32.const 0))
          (then
            (local.set $first_pos (local.get $hi))
            (if (i32.eqz (local.get $hi))
              (then (local.set $score (i32.add (local.get $score) (i32.const 20)))) ;; prefix/start bonus
              (else
                (if (call $is_boundary (i32.load8_u (i32.add (local.get $hay_ptr) (i32.sub (local.get $hi) (i32.const 1)))))
                  (then (local.set $score (i32.add (local.get $score) (i32.const 20))))))))
          (else
            (local.set $gap (i32.sub (i32.sub (local.get $hi) (local.get $prev_pos)) (i32.const 1)))
            (if (i32.eqz (local.get $gap))
              (then (local.set $score (i32.add (local.get $score) (i32.const 15)))) ;; consecutive bonus
              (else
                (local.set $score (i32.sub (local.get $score) (local.get $gap)))
                (if (call $is_boundary (i32.load8_u (i32.add (local.get $hay_ptr) (i32.sub (local.get $hi) (i32.const 1)))))
                  (then (local.set $score (i32.add (local.get $score) (i32.const 20)))))))))

        (local.set $prev_pos (local.get $hi))
        (local.set $hi (i32.add (local.get $hi) (i32.const 1)))
        (local.set $ni (i32.add (local.get $ni) (i32.const 1)))

        (if (i32.eq (local.get $ni) (local.get $needle_len))
          (then
            ;; Exact length match bonus.
            (if (i32.eq (local.get $hay_len) (local.get $needle_len))
              (then (local.set $score (i32.add (local.get $score) (i32.const 50)))))
            ;; Shorter haystack tie-breaker (capped at 100).
            (local.set $len_pen (i32.sub (local.get $hay_len) (local.get $needle_len)))
            (if (i32.gt_u (local.get $len_pen) (i32.const 100))
              (then (local.set $len_pen (i32.const 100))))
            (local.set $score (i32.sub (local.get $score) (local.get $len_pen)))
            ;; Slight start offset penalty (capped at 50).
            (if (i32.gt_u (local.get $first_pos) (i32.const 50))
              (then (local.set $score (i32.sub (local.get $score) (i32.const 50))))
              (else (local.set $score (i32.sub (local.get $score) (local.get $first_pos)))))
            (if (i32.lt_s (local.get $score) (i32.const 1))
              (then (return (i32.const 1))))
            (return (local.get $score))))
        (br $nloop)))

    (i32.const -1))
)
