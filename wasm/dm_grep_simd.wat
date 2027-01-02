;; dm_grep_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 exact
;; substring search (memmem) and non-overlapping match counting.
;;
;; Static data layout:
;;     none required (caller buffers may reside at offset >= 0).
;;
;; Exports:
;;   memory
;;   memmem_exact(hay, hlen, needle, nlen) -> i32
;;     Exact byte substring search using v128 first/last-byte SIMD128 filter
;;     and v128 compare. Returns first matching byte offset, 0 if nlen <= 0,
;;     or -1 if not found (or hlen < 0 / nlen > hlen).
;;   count_matches(hay, hlen, needle, nlen) -> i32
;;     Counts non-overlapping exact occurrences of needle[0..nlen) in
;;     hay[0..hlen). Returns 0 if nlen <= 0, hlen < 0, or nlen > hlen.

(module
  (memory (export "memory") 4)

  ;; Exact byte equality of a[0..len) and b[0..len) using v128 SIMD128.
  (func $memeq (param $a i32) (param $b i32) (param $len i32) (result i32)
    (local $i i32)

    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (if (v128.any_true
              (v128.xor
                (v128.load align=1 (i32.add (local.get $a) (local.get $i)))
                (v128.load align=1 (i32.add (local.get $b) (local.get $i)))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    (block $w_done
      (loop $wlp
        (br_if $w_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 4)))
        (if (i32.ne
              (i32.load align=1 (i32.add (local.get $a) (local.get $i)))
              (i32.load align=1 (i32.add (local.get $b) (local.get $i))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))
        (br $wlp)))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.ne
              (i32.load8_u (i32.add (local.get $a) (local.get $i)))
              (i32.load8_u (i32.add (local.get $b) (local.get $i))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const 1))

  ;; Internal single-byte v128 scan returning first offset >= 0 or -1.
  (func $memchr (param $hay i32) (param $hlen i32) (param $b i32) (result i32)
    (local $vb v128)
    (local $i i32)
    (local $mask i32)

    (local.set $vb (i8x16.splat (local.get $b)))

    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $hlen) (local.get $i)) (i32.const 16)))
        (local.set $mask
          (i8x16.bitmask
            (i8x16.eq
              (v128.load align=1 (i32.add (local.get $hay) (local.get $i)))
              (local.get $vb))))
        (if (local.get $mask)
          (then (return (i32.add (local.get $i) (i32.ctz (local.get $mask))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $hlen)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $hay) (local.get $i))) (local.get $b))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const -1))

  ;; Exact substring search using v128 first+last byte filter.
  (func $memmem_exact
    (param $hay i32) (param $hlen i32) (param $needle i32) (param $nlen i32)
    (result i32)
    (local $limit i32)
    (local $last_off i32)
    (local $b0 i32)
    (local $blast i32)
    (local $v0 v128)
    (local $vlast v128)
    (local $i i32)
    (local $mask i32)
    (local $cand i32)
    (local $cmp_ptr i32)
    (local $cmp_len i32)
    (local $n_mid i32)

    (if (i32.le_s (local.get $nlen) (i32.const 0))
      (then (return (i32.const 0))))
    (if (i32.or (i32.lt_s (local.get $hlen) (i32.const 0))
                (i32.gt_u (local.get $nlen) (local.get $hlen)))
      (then (return (i32.const -1))))

    (local.set $b0 (i32.load8_u (local.get $needle)))
    (if (i32.eq (local.get $nlen) (i32.const 1))
      (then (return (call $memchr (local.get $hay) (local.get $hlen) (local.get $b0)))))

    (local.set $last_off (i32.sub (local.get $nlen) (i32.const 1)))
    (local.set $blast (i32.load8_u (i32.add (local.get $needle) (local.get $last_off))))
    (local.set $limit (i32.add (i32.sub (local.get $hlen) (local.get $nlen)) (i32.const 1)))
    (local.set $v0 (i8x16.splat (local.get $b0)))
    (local.set $vlast (i8x16.splat (local.get $blast)))
    (local.set $n_mid (i32.add (local.get $needle) (i32.const 1)))
    (local.set $cmp_len (i32.sub (local.get $nlen) (i32.const 2)))

    ;; SIMD128 scan across candidate start positions 0..limit-1.
    ;; Both hay[i..i+15] and hay[i+last_off..i+last_off+15] are in bounds
    ;; whenever limit - i >= 16.
    (block $v_done
      (loop $vlp
        (br_if $v_done (i32.lt_u (i32.sub (local.get $limit) (local.get $i)) (i32.const 16)))
        (local.set $mask
          (i8x16.bitmask
            (v128.and
              (i8x16.eq
                (v128.load align=1 (i32.add (local.get $hay) (local.get $i)))
                (local.get $v0))
              (i8x16.eq
                (v128.load align=1 (i32.add (i32.add (local.get $hay) (local.get $i)) (local.get $last_off)))
                (local.get $vlast)))))
        (block $m_done
          (loop $mlp
            (br_if $m_done (i32.eqz (local.get $mask)))
            (local.set $cand (i32.add (local.get $i) (i32.ctz (local.get $mask))))
            (if (i32.eqz (local.get $cmp_len))
              (then (return (local.get $cand))))
            (local.set $cmp_ptr (i32.add (i32.add (local.get $hay) (local.get $cand)) (i32.const 1)))
            (if (call $memeq (local.get $cmp_ptr) (local.get $n_mid) (local.get $cmp_len))
              (then (return (local.get $cand))))
            (local.set $mask (i32.and (local.get $mask) (i32.sub (local.get $mask) (i32.const 1))))
            (br $mlp)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $vlp)))

    ;; Scalar tail (0..15 candidate start positions).
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $limit)))
        (if (i32.and
              (i32.eq (i32.load8_u (i32.add (local.get $hay) (local.get $i))) (local.get $b0))
              (i32.eq (i32.load8_u (i32.add (i32.add (local.get $hay) (local.get $i)) (local.get $last_off))) (local.get $blast)))
          (then
            (if (i32.eqz (local.get $cmp_len))
              (then (return (local.get $i))))
            (if (call $memeq
                  (i32.add (i32.add (local.get $hay) (local.get $i)) (i32.const 1))
                  (local.get $n_mid)
                  (local.get $cmp_len))
              (then (return (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))

    (i32.const -1))

  (export "memmem_exact" (func $memmem_exact))

  ;; Non-overlapping exact match count.
  (func (export "count_matches")
    (param $hay i32) (param $hlen i32) (param $needle i32) (param $nlen i32)
    (result i32)
    (local $pos i32)
    (local $rel i32)
    (local $count i32)

    (if (i32.or
          (i32.le_s (local.get $nlen) (i32.const 0))
          (i32.or
            (i32.lt_s (local.get $hlen) (i32.const 0))
            (i32.gt_u (local.get $nlen) (local.get $hlen))))
      (then (return (i32.const 0))))

    (block $done
      (loop $lp
        (br_if $done (i32.gt_u (i32.add (local.get $pos) (local.get $nlen)) (local.get $hlen)))
        (local.set $rel
          (call $memmem_exact
            (i32.add (local.get $hay) (local.get $pos))
            (i32.sub (local.get $hlen) (local.get $pos))
            (local.get $needle)
            (local.get $nlen)))
        (br_if $done (i32.lt_s (local.get $rel) (i32.const 0)))
        (local.set $count (i32.add (local.get $count) (i32.const 1)))
        (local.set $pos (i32.add (i32.add (local.get $pos) (local.get $rel)) (local.get $nlen)))
        (br $lp)))

    (local.get $count))
)
