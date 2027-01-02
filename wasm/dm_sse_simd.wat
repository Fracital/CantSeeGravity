;; dm_sse_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 SSE/JSON scanner.
;; Modelled on UltraBlue's rw_json_simd.wat.
;;
;; Static data layout:
;;     0..15  : "0123456789abcdef" lowercase hex LUT
;;   256..511 : 256-byte ASCII class LUT:
;;                bit 0 (0x01): JSON whitespace (\t, \n, \r, space)
;;                bit 1 (0x02): line ending (\n, \r)
;;                bit 2 (0x04): JSON string stop (", \)
;;                bit 3 (0x08): JSON control (< 0x20)
;;   512..767 : 256-byte JSON escape flag LUT (1 for < 0x20, '"', '\')
;;
;; Exports:
;;   memory
;;   scan_sse_events(ptr, len, out_ptrs, max_events) -> count
;;     Writes pairs of i32 byte offsets (start_off, end_off) relative to ptr at
;;     out_ptrs + i * 8 for each completed SSE event terminated by \n\n,
;;     \r\n\r\n, or \r\r. Empty events are skipped. Incomplete trailing events
;;     are not emitted.
;;   find_json_key(ptr, len, key_ptr, key_len) -> offset_or_neg1
;;     Scans JSON text for an unescaped quoted key matching key_ptr[0..key_len)
;;     followed by optional JSON whitespace and ':'. Returns byte offset relative
;;     to ptr of the first non-whitespace byte of the value, or -1 if not found.
;;   escape_json_str(src, len, dst, dst_cap) -> out_len_or_neg1
;;     JSON-escapes src[0..len) into dst[0..dst_cap) without surrounding quotes.
;;     Returns written byte count, or -1 if dst_cap is insufficient.

(module
  (memory (export "memory") 4)

  ;; Offset 0..15: lowercase hex digit table.
  (data (i32.const 0) "0123456789abcdef")

  ;; Offset 256..511: 256-byte ASCII class LUT.
  ;;   0x01 = JSON whitespace (0x09, 0x0a, 0x0d, 0x20)
  ;;   0x02 = line ending (0x0a, 0x0d)
  ;;   0x04 = JSON string stop (0x22 '"', 0x5c '\')
  ;;   0x08 = control byte (< 0x20)
  (data (i32.const 256)
    "\08\08\08\08\08\08\08\08\08\09\0b\08\08\0b\08\08"
    "\08\08\08\08\08\08\08\08\08\08\08\08\08\08\08\08"
    "\01\00\04\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00\00"
    "\00\00\00\00\00\00\00\00\00\00\00\00\04\00\00\00"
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

  ;; Offset 512..767: 256-byte JSON escape LUT (1 if < 0x20, '"', or '\').
  (data (i32.const 512)
    "\01\01\01\01\01\01\01\01\01\01\01\01\01\01\01\01"
    "\01\01\01\01\01\01\01\01\01\01\01\01\01\01\01\01"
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

  ;; Pre-splatted v128 needle constants.
  (global $v_lf v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))
  (global $v_cr v128 (v128.const i8x16 13 13 13 13 13 13 13 13 13 13 13 13 13 13 13 13))
  (global $v_quote v128 (v128.const i8x16 34 34 34 34 34 34 34 34 34 34 34 34 34 34 34 34))
  (global $v_bslash v128 (v128.const i8x16 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92 92))
  (global $v_sp v128 (v128.const i8x16 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32 32))

  ;; Compare two byte slices for exact equality using v128 SIMD128 + scalar tail.
  (func $bytes_eq (param $a i32) (param $b i32) (param $len i32) (result i32)
    (local $i i32)
    (block $simd_done
      (loop $slp
        (br_if $simd_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16)))
        (if (v128.any_true
              (v128.xor
                (v128.load align=1 (i32.add (local.get $a) (local.get $i)))
                (v128.load align=1 (i32.add (local.get $b) (local.get $i)))))
          (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $slp)))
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

  ;; Scan SSE stream for completed event boundaries (\n\n, \r\n\r\n, \r\r).
  ;; Writes (start_off, end_off) i32 pairs to out_ptrs. Returns number of events written.
  (func (export "scan_sse_events")
    (param $ptr i32) (param $len i32) (param $out_ptrs i32) (param $max_events i32)
    (result i32)
    (local $i i32)
    (local $ev_start i32)
    (local $count i32)
    (local $rem i32)
    (local $c i32)
    (local $c1 i32)
    (local $c2 i32)
    (local $c3 i32)
    (local $delim_len i32)
    (local $vlf v128)
    (local $vcr v128)
    (local $w0 v128)
    (local $w1 v128)
    (local $m0 v128)
    (local $m1 v128)
    (local $mask i32)

    (if (i32.or (i32.le_s (local.get $max_events) (i32.const 0)) (i32.le_s (local.get $len) (i32.const 1)))
      (then (return (i32.const 0))))

    (local.set $vlf (global.get $v_lf))
    (local.set $vcr (global.get $v_cr))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (br_if $done (i32.ge_s (local.get $count) (local.get $max_events)))

        ;; SIMD128 scan for '\n' or '\r' (32 B/iter unrolled, then 16 B step).
        (block $hit
          (loop $simd
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (if (i32.ge_u (local.get $rem) (i32.const 32))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $m0 (v128.or (i8x16.eq (local.get $w0) (local.get $vlf)) (i8x16.eq (local.get $w0) (local.get $vcr))))
                (local.set $m1 (v128.or (i8x16.eq (local.get $w1) (local.get $vlf)) (i8x16.eq (local.get $w1) (local.get $vcr))))
                (if (v128.any_true (v128.or (local.get $m0) (local.get $m1)))
                  (then
                    (local.set $mask (i8x16.bitmask (local.get $m0)))
                    (if (local.get $mask)
                      (then (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask)))))
                      (else
                        (local.set $i
                          (i32.add (i32.add (local.get $i) (i32.const 16))
                            (i32.ctz (i8x16.bitmask (local.get $m1)))))))
                    (br $hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 32)))
                (br $simd)))
            (if (i32.ge_u (local.get $rem) (i32.const 16))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $mask
                  (i8x16.bitmask
                    (v128.or (i8x16.eq (local.get $w0) (local.get $vlf)) (i8x16.eq (local.get $w0) (local.get $vcr)))))
                (if (local.get $mask)
                  (then
                    (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask))))
                    (br $hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (br $simd)))
            (br $hit)))

        ;; Scalar tail fallback until a line-ending byte (LUT bit 0x02) or end.
        (block $scalar_hit
          (loop $slp
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $c (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
            (br_if $scalar_hit (i32.and (i32.load8_u offset=256 (local.get $c)) (i32.const 0x02)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $slp)))

        ;; Check for double line break at position $i.
        (local.set $delim_len (i32.const 0))
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (local.set $c (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.eq (local.get $c) (i32.const 10)) ;; '\n'
          (then
            (if (i32.ge_u (local.get $rem) (i32.const 2))
              (then
                (local.set $c1 (i32.load8_u offset=1 (i32.add (local.get $ptr) (local.get $i))))
                (if (i32.eq (local.get $c1) (i32.const 10)) ;; "\n\n"
                  (then (local.set $delim_len (i32.const 2)))))))
          (else ;; '\r'
            (if (i32.ge_u (local.get $rem) (i32.const 2))
              (then
                (local.set $c1 (i32.load8_u offset=1 (i32.add (local.get $ptr) (local.get $i))))
                (if (i32.eq (local.get $c1) (i32.const 13)) ;; "\r\r"
                  (then (local.set $delim_len (i32.const 2)))
                  (else
                    (if (i32.and (i32.eq (local.get $c1) (i32.const 10)) (i32.ge_u (local.get $rem) (i32.const 4)))
                      (then
                        (local.set $c2 (i32.load8_u offset=2 (i32.add (local.get $ptr) (local.get $i))))
                        (local.set $c3 (i32.load8_u offset=3 (i32.add (local.get $ptr) (local.get $i))))
                        (if (i32.and (i32.eq (local.get $c2) (i32.const 13)) (i32.eq (local.get $c3) (i32.const 10)))
                          (then (local.set $delim_len (i32.const 4))))))))))))

        (if (local.get $delim_len)
          (then
            (if (i32.gt_u (local.get $i) (local.get $ev_start))
              (then
                (i32.store
                  (i32.add (local.get $out_ptrs) (i32.shl (local.get $count) (i32.const 3)))
                  (local.get $ev_start))
                (i32.store offset=4
                  (i32.add (local.get $out_ptrs) (i32.shl (local.get $count) (i32.const 3)))
                  (local.get $i))
                (local.set $count (i32.add (local.get $count) (i32.const 1)))))
            (local.set $i (i32.add (local.get $i) (local.get $delim_len)))
            (local.set $ev_start (local.get $i)))
          (else
            (local.set $i (i32.add (local.get $i) (i32.const 1)))))
        (br $lp)))

    (local.get $count))

  ;; Scan raw JSON string starting right after opening '"' at pos = start + 1.
  ;; Returns offset of closing '"', or len if unterminated.
  ;; Sets $g_has_escape = 1 if any '\' appeared inside the string.
  (global $g_has_escape (mut i32) (i32.const 0))

  (func $scan_str_end (param $ptr i32) (param $len i32) (param $start i32) (result i32)
    (local $i i32)
    (local $rem i32)
    (local $c i32)
    (local $vq v128)
    (local $vb v128)
    (local $w0 v128)
    (local $w1 v128)
    (local $m0 v128)
    (local $m1 v128)
    (local $mask i32)

    (global.set $g_has_escape (i32.const 0))
    (local.set $i (local.get $start))
    (local.set $vq (global.get $v_quote))
    (local.set $vb (global.get $v_bslash))

    (block $done
      (loop $lp
        (block $hit
          (loop $simd
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (if (i32.ge_u (local.get $rem) (i32.const 32))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $m0 (v128.or (i8x16.eq (local.get $w0) (local.get $vq)) (i8x16.eq (local.get $w0) (local.get $vb))))
                (local.set $m1 (v128.or (i8x16.eq (local.get $w1) (local.get $vq)) (i8x16.eq (local.get $w1) (local.get $vb))))
                (if (v128.any_true (v128.or (local.get $m0) (local.get $m1)))
                  (then
                    (local.set $mask (i8x16.bitmask (local.get $m0)))
                    (if (local.get $mask)
                      (then (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask)))))
                      (else
                        (local.set $i
                          (i32.add (i32.add (local.get $i) (i32.const 16))
                            (i32.ctz (i8x16.bitmask (local.get $m1)))))))
                    (br $hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 32)))
                (br $simd)))
            (if (i32.ge_u (local.get $rem) (i32.const 16))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $mask
                  (i8x16.bitmask
                    (v128.or (i8x16.eq (local.get $w0) (local.get $vq)) (i8x16.eq (local.get $w0) (local.get $vb)))))
                (if (local.get $mask)
                  (then
                    (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask))))
                    (br $hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (br $simd)))
            (br $hit)))

        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.eq (local.get $c) (i32.const 34)) ;; '"'
          (then (return (local.get $i))))
        (if (i32.eq (local.get $c) (i32.const 92)) ;; '\'
          (then
            (global.set $g_has_escape (i32.const 1))
            (local.set $i (i32.add (local.get $i) (i32.const 2)))
            (if (i32.gt_u (local.get $i) (local.get $len))
              (then (local.set $i (local.get $len))))
            (br $lp)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $lp)))
    (local.get $len))

  ;; Find quoted JSON key matching key_ptr[0..key_len) followed by optional whitespace and ':'.
  ;; Returns offset of the value's first non-whitespace byte (relative to ptr), or -1.
  (func (export "find_json_key")
    (param $ptr i32) (param $len i32) (param $key_ptr i32) (param $key_len i32)
    (result i32)
    (local $i i32)
    (local $str_start i32)
    (local $str_end i32)
    (local $j i32)
    (local $rem i32)
    (local $vq v128)
    (local $w0 v128)
    (local $w1 v128)
    (local $m0 v128)
    (local $m1 v128)
    (local $mask i32)

    (if (i32.or (i32.lt_s (local.get $key_len) (i32.const 0)) (i32.lt_s (local.get $len) (i32.const 3)))
      (then (return (i32.const -1))))

    (local.set $vq (global.get $v_quote))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))

        ;; SIMD128 scan for opening '"'.
        (block $q_hit
          (loop $simd
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (if (i32.ge_u (local.get $rem) (i32.const 32))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $m0 (i8x16.eq (local.get $w0) (local.get $vq)))
                (local.set $m1 (i8x16.eq (local.get $w1) (local.get $vq)))
                (if (v128.any_true (v128.or (local.get $m0) (local.get $m1)))
                  (then
                    (local.set $mask (i8x16.bitmask (local.get $m0)))
                    (if (local.get $mask)
                      (then (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask)))))
                      (else
                        (local.set $i
                          (i32.add (i32.add (local.get $i) (i32.const 16))
                            (i32.ctz (i8x16.bitmask (local.get $m1)))))))
                    (br $q_hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 32)))
                (br $simd)))
            (if (i32.ge_u (local.get $rem) (i32.const 16))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
                (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $w0) (local.get $vq))))
                (if (local.get $mask)
                  (then
                    (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask))))
                    (br $q_hit)))
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (br $simd)))
            (br $q_hit)))

        ;; Scalar tail search for opening '"'.
        (block $scalar_hit
          (loop $slp
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (br_if $scalar_hit
              (i32.eq (i32.load8_u (i32.add (local.get $ptr) (local.get $i))) (i32.const 34)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $slp)))

        (local.set $str_start (i32.add (local.get $i) (i32.const 1)))
        (local.set $str_end (call $scan_str_end (local.get $ptr) (local.get $len) (local.get $str_start)))
        (br_if $done (i32.ge_u (local.get $str_end) (local.get $len)))

        ;; Advance past closing '"'.
        (local.set $i (i32.add (local.get $str_end) (i32.const 1)))

        ;; Check unescaped key length and bytes.
        (if (i32.and
              (i32.eqz (global.get $g_has_escape))
              (i32.eq (i32.sub (local.get $str_end) (local.get $str_start)) (local.get $key_len)))
          (then
            (if (call $bytes_eq (i32.add (local.get $ptr) (local.get $str_start)) (local.get $key_ptr) (local.get $key_len))
              (then
                ;; Skip JSON whitespace after closing quote via LUT bit 0x01.
                (local.set $j (local.get $i))
                (block $ws1_done
                  (loop $ws1
                    (br_if $ws1_done (i32.ge_u (local.get $j) (local.get $len)))
                    (br_if $ws1_done
                      (i32.eqz
                        (i32.and
                          (i32.load8_u offset=256 (i32.load8_u (i32.add (local.get $ptr) (local.get $j))))
                          (i32.const 0x01))))
                    (local.set $j (i32.add (local.get $j) (i32.const 1)))
                    (br $ws1)))
                (if (i32.and
                      (i32.lt_u (local.get $j) (local.get $len))
                      (i32.eq (i32.load8_u (i32.add (local.get $ptr) (local.get $j))) (i32.const 58))) ;; ':'
                  (then
                    (local.set $j (i32.add (local.get $j) (i32.const 1)))
                    (block $ws2_done
                      (loop $ws2
                        (br_if $ws2_done (i32.ge_u (local.get $j) (local.get $len)))
                        (br_if $ws2_done
                          (i32.eqz
                            (i32.and
                              (i32.load8_u offset=256 (i32.load8_u (i32.add (local.get $ptr) (local.get $j))))
                              (i32.const 0x01))))
                        (local.set $j (i32.add (local.get $j) (i32.const 1)))
                        (br $ws2)))
                    (if (i32.lt_u (local.get $j) (local.get $len))
                      (then (return (local.get $j))))
                    (return (i32.const -1))))))))
        (br $lp)))

    (i32.const -1))

  ;; Append a 2-byte escape sequence (\X) into dst[out..dst_cap]. Returns new out or -1.
  (func $emit_esc2 (param $dst i32) (param $out i32) (param $cap i32) (param $ch i32) (result i32)
    (if (i32.gt_u (i32.add (local.get $out) (i32.const 2)) (local.get $cap))
      (then (return (i32.const -1))))
    (i32.store8 (i32.add (local.get $dst) (local.get $out)) (i32.const 92)) ;; '\'
    (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $out)) (local.get $ch))
    (i32.add (local.get $out) (i32.const 2)))

  ;; Escape src[0..len) as JSON string content into dst[0..dst_cap).
  ;; Returns output length, or -1 if dst_cap is insufficient.
  (func (export "escape_json_str")
    (param $src i32) (param $len i32) (param $dst i32) (param $dst_cap i32)
    (result i32)
    (local $i i32)
    (local $out i32)
    (local $c i32)
    (local $rem i32)
    (local $vq v128)
    (local $vb v128)
    (local $vsp v128)
    (local $w v128)
    (local $m v128)
    (local $mask i32)
    (local $run i32)

    (if (i32.or (i32.lt_s (local.get $len) (i32.const 0)) (i32.lt_s (local.get $dst_cap) (i32.const 0)))
      (then (return (i32.const -1))))

    (local.set $vq (global.get $v_quote))
    (local.set $vb (global.get $v_bslash))
    (local.set $vsp (global.get $v_sp))

    (block $done
      (loop $lp
        ;; Fast SIMD128 bulk copy of clean 16-byte chunks (no <0x20, '"', or '\').
        (block $need_esc
          (loop $simd
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (br_if $need_esc (i32.lt_u (local.get $rem) (i32.const 16)))
            (local.set $w (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $m
              (v128.or
                (i8x16.lt_u (local.get $w) (local.get $vsp))
                (v128.or
                  (i8x16.eq (local.get $w) (local.get $vq))
                  (i8x16.eq (local.get $w) (local.get $vb)))))
            (local.set $mask (i8x16.bitmask (local.get $m)))
            (if (i32.eqz (local.get $mask))
              (then
                (if (i32.gt_u (i32.add (local.get $out) (i32.const 16)) (local.get $dst_cap))
                  (then (return (i32.const -1))))
                (v128.store align=1 (i32.add (local.get $dst) (local.get $out)) (local.get $w))
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (local.set $out (i32.add (local.get $out) (i32.const 16)))
                (br $simd)))
            ;; Copy clean prefix before first byte requiring escape.
            (local.set $run (i32.ctz (local.get $mask)))
            (if (local.get $run)
              (then
                (if (i32.gt_u (i32.add (local.get $out) (local.get $run)) (local.get $dst_cap))
                  (then (return (i32.const -1))))
                (memory.copy
                  (i32.add (local.get $dst) (local.get $out))
                  (i32.add (local.get $src) (local.get $i))
                  (local.get $run))
                (local.set $i (i32.add (local.get $i) (local.get $run)))
                (local.set $out (i32.add (local.get $out) (local.get $run)))))
            (br $need_esc)))

        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (if (i32.eqz (i32.load8_u offset=512 (local.get $c)))
          (then
            (if (i32.ge_u (local.get $out) (local.get $dst_cap))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $out)) (local.get $c))
            (local.set $out (i32.add (local.get $out) (i32.const 1)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $lp)))

        ;; Escape special byte at src[i].
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (if (i32.eq (local.get $c) (i32.const 34)) ;; '"'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 34)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 92)) ;; '\'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 92)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 10)) ;; '\n'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 110)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 13)) ;; '\r'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 114)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 9)) ;; '\t'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 116)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 8)) ;; '\b'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 98)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))
        (if (i32.eq (local.get $c) (i32.const 12)) ;; '\f'
          (then
            (local.set $out (call $emit_esc2 (local.get $dst) (local.get $out) (local.get $dst_cap) (i32.const 102)))
            (if (i32.lt_s (local.get $out) (i32.const 0)) (then (return (i32.const -1))))
            (br $lp)))

        ;; Other control bytes < 0x20 -> \u00XX
        (if (i32.gt_u (i32.add (local.get $out) (i32.const 6)) (local.get $dst_cap))
          (then (return (i32.const -1))))
        (i32.store8 (i32.add (local.get $dst) (local.get $out)) (i32.const 92)) ;; '\'
        (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $out)) (i32.const 117)) ;; 'u'
        (i32.store8 offset=2 (i32.add (local.get $dst) (local.get $out)) (i32.const 48)) ;; '0'
        (i32.store8 offset=3 (i32.add (local.get $dst) (local.get $out)) (i32.const 48)) ;; '0'
        (i32.store8 offset=4 (i32.add (local.get $dst) (local.get $out))
          (i32.load8_u (i32.shr_u (local.get $c) (i32.const 4))))
        (i32.store8 offset=5 (i32.add (local.get $dst) (local.get $out))
          (i32.load8_u (i32.and (local.get $c) (i32.const 15))))
        (local.set $out (i32.add (local.get $out) (i32.const 6)))
        (br $lp)))

    (local.get $out))
)
