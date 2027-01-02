;; dm_ansi_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 ANSI stripper
;; and strict RFC 3629 UTF-8 validator.
;;
;; Exports:
;;   memory
;;   ansi_strip(src, len, dst) -> out_len
;;     Copies src[0..len) to dst while stripping ANSI escape sequences:
;;       - CSI: ESC '[' [0x30..0x3f]* [0x20..0x2f]* [0x40..0x7e]
;;       - OSC: ESC ']' ... (BEL 0x07 | ST ESC '\')
;;       - DCS/SOS/PM/APC: ESC ('P'|'X'|'^'|'_') ... (BEL 0x07 | ST ESC '\')
;;       - Charset designators: ESC ('('|')'|'*'|'+') <byte>
;;       - Other 2-byte escapes: ESC [0x20..0x7e]
;;     Uses v128 SIMD128 bulk scan & copy for ESC (0x1b) free runs.
;;   utf8_valid(src, len) -> 0_or_1
;;     Validates src[0..len) as strict RFC 3629 UTF-8 (rejects overlong
;;     encodings, UTF-16 surrogates U+D800..U+DFFF, and code points > U+10FFFF).
;;     Uses v128 SIMD128 ASCII fast path (32 B/iter unrolled, then 16 B step).

(module
  (memory (export "memory") 4)

  (global $v_esc v128 (v128.const i8x16 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b 0x1b))

  ;; Exported ansi_strip(src, len, dst) -> out_len.
  (func (export "ansi_strip")
    (param $src i32) (param $len i32) (param $dst i32)
    (result i32)
    (local $i i32)
    (local $o i32)
    (local $rem i32)
    (local $c i32)
    (local $run i32)
    (local $mask i32)
    (local $vesc v128)
    (local $w v128)

    (if (i32.le_s (local.get $len) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $vesc (global.get $v_esc))

    (block $done
      (loop $lp
        ;; SIMD128 bulk copy of 16-byte runs with no ESC (0x1b).
        (block $esc_hit
          (loop $simd
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (br_if $esc_hit (i32.lt_u (local.get $rem) (i32.const 16)))
            (local.set $w (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $w) (local.get $vesc))))
            (if (i32.eqz (local.get $mask))
              (then
                (v128.store align=1 (i32.add (local.get $dst) (local.get $o)) (local.get $w))
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (local.set $o (i32.add (local.get $o) (i32.const 16)))
                (br $simd)))
            (local.set $run (i32.ctz (local.get $mask)))
            (if (local.get $run)
              (then
                (memory.copy
                  (i32.add (local.get $dst) (local.get $o))
                  (i32.add (local.get $src) (local.get $i))
                  (local.get $run))
                (local.set $i (i32.add (local.get $i) (local.get $run)))
                (local.set $o (i32.add (local.get $o) (local.get $run)))))
            (br $esc_hit)))

        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $i))))

        (if (i32.ne (local.get $c) (i32.const 0x1b))
          (then
            (i32.store8 (i32.add (local.get $dst) (local.get $o)) (local.get $c))
            (local.set $o (i32.add (local.get $o) (i32.const 1)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $lp)))

        ;; At ESC (0x1b). Consume ESC.
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))

        ;; CSI: ESC '[' [0x30..0x3f]* [0x20..0x2f]* [0x40..0x7e]
        (if (i32.eq (local.get $c) (i32.const 0x5b)) ;; '['
          (then
            (block $csi_end
              (loop $csi_lp
                (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
                (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br_if $csi_end
                  (i32.and (i32.ge_u (local.get $c) (i32.const 0x40)) (i32.le_u (local.get $c) (i32.const 0x7e))))
                (br $csi_lp)))
            (br $lp)))

        ;; OSC (']'), DCS ('P'), SOS ('X'), PM ('^'), APC ('_'): skip until BEL or ST (ESC '\').
        (if (i32.or
              (i32.eq (local.get $c) (i32.const 0x5d)) ;; ']'
              (i32.or
                (i32.or (i32.eq (local.get $c) (i32.const 0x50)) (i32.eq (local.get $c) (i32.const 0x58)))
                (i32.or (i32.eq (local.get $c) (i32.const 0x5e)) (i32.eq (local.get $c) (i32.const 0x5f)))))
          (then
            (block $st_end
              (loop $st_lp
                (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
                (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $i))))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br_if $st_end (i32.eq (local.get $c) (i32.const 0x07))) ;; BEL
                (if (i32.and (i32.eq (local.get $c) (i32.const 0x1b)) (i32.lt_u (local.get $i) (local.get $len)))
                  (then
                    (if (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $i))) (i32.const 0x5c)) ;; '\'
                      (then
                        (local.set $i (i32.add (local.get $i) (i32.const 1)))
                        (br $st_end)))))
                (br $st_lp)))
            (br $lp)))

        ;; Charset designators: ESC ('('|')'|'*'|'+') <byte>.
        (if (i32.and (i32.ge_u (local.get $c) (i32.const 0x28)) (i32.le_u (local.get $c) (i32.const 0x2b)))
          (then
            (if (i32.lt_u (local.get $i) (local.get $len))
              (then (local.set $i (i32.add (local.get $i) (i32.const 1)))))
            (br $lp)))

        ;; Other 2-byte escape sequence already consumed.
        (br $lp)))

    (local.get $o))

  ;; Helper: check if byte is a UTF-8 continuation byte (0x80..0xbf).
  (func $is_cont (param $b i32) (result i32)
    (i32.eq (i32.and (local.get $b) (i32.const 0xc0)) (i32.const 0x80)))

  ;; Exported utf8_valid(src, len) -> 0_or_1.
  ;; Uses v128 SIMD128 i8x16.bitmask (checks high bit of 16 bytes at once).
  (func (export "utf8_valid") (param $src i32) (param $len i32) (result i32)
    (local $i i32)
    (local $rem i32)
    (local $b0 i32) (local $b1 i32) (local $b2 i32) (local $b3 i32)
    (local $w0 v128) (local $w1 v128)

    (if (i32.lt_s (local.get $len) (i32.const 0)) (then (return (i32.const 0))))

    (block $done
      (loop $lp
        ;; SIMD128 ASCII fast path (32 B/iter, then 16 B/iter).
        (block $non_ascii
          (loop $simd
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (if (i32.ge_u (local.get $rem) (i32.const 32))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
                (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $src) (local.get $i))))
                (if (i32.eqz (i8x16.bitmask (v128.or (local.get $w0) (local.get $w1))))
                  (then
                    (local.set $i (i32.add (local.get $i) (i32.const 32)))
                    (br $simd)))
                (br $non_ascii)))
            (if (i32.ge_u (local.get $rem) (i32.const 16))
              (then
                (local.set $w0 (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
                (if (i32.eqz (i8x16.bitmask (local.get $w0)))
                  (then
                    (local.set $i (i32.add (local.get $i) (i32.const 16)))
                    (br $simd)))
                (br $non_ascii)))
            (br $non_ascii)))

        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $b0 (i32.load8_u (i32.add (local.get $src) (local.get $i))))

        ;; 1-byte ASCII (0x00..0x7f).
        (if (i32.lt_u (local.get $b0) (i32.const 0x80))
          (then
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $lp)))

        (local.set $rem (i32.sub (local.get $len) (local.get $i)))

        ;; 2-byte sequence: 0xc2..0xdf, 0x80..0xbf.
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xc2)) (i32.le_u (local.get $b0) (i32.const 0xdf)))
          (then
            (if (i32.lt_u (local.get $rem) (i32.const 2)) (then (return (i32.const 0))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
            (if (i32.eqz (call $is_cont (local.get $b1))) (then (return (i32.const 0))))
            (local.set $i (i32.add (local.get $i) (i32.const 2)))
            (br $lp)))

        ;; 3-byte sequence: 0xe0..0xef.
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xe0)) (i32.le_u (local.get $b0) (i32.const 0xef)))
          (then
            (if (i32.lt_u (local.get $rem) (i32.const 3)) (then (return (i32.const 0))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $b2 (i32.load8_u offset=2 (i32.add (local.get $src) (local.get $i))))
            (if (i32.eqz (call $is_cont (local.get $b2))) (then (return (i32.const 0))))
            (if (i32.eq (local.get $b0) (i32.const 0xe0))
              (then
                ;; Reject overlong: b1 must be 0xa0..0xbf.
                (if (i32.or (i32.lt_u (local.get $b1) (i32.const 0xa0)) (i32.gt_u (local.get $b1) (i32.const 0xbf)))
                  (then (return (i32.const 0)))))
              (else
                (if (i32.eq (local.get $b0) (i32.const 0xed))
                  (then
                    ;; Reject UTF-16 surrogates: b1 must be 0x80..0x9f.
                    (if (i32.or (i32.lt_u (local.get $b1) (i32.const 0x80)) (i32.gt_u (local.get $b1) (i32.const 0x9f)))
                      (then (return (i32.const 0)))))
                  (else
                    (if (i32.eqz (call $is_cont (local.get $b1))) (then (return (i32.const 0))))))))
            (local.set $i (i32.add (local.get $i) (i32.const 3)))
            (br $lp)))

        ;; 4-byte sequence: 0xf0..0xf4.
        (if (i32.and (i32.ge_u (local.get $b0) (i32.const 0xf0)) (i32.le_u (local.get $b0) (i32.const 0xf4)))
          (then
            (if (i32.lt_u (local.get $rem) (i32.const 4)) (then (return (i32.const 0))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $b2 (i32.load8_u offset=2 (i32.add (local.get $src) (local.get $i))))
            (local.set $b3 (i32.load8_u offset=3 (i32.add (local.get $src) (local.get $i))))
            (if (i32.or (i32.eqz (call $is_cont (local.get $b2))) (i32.eqz (call $is_cont (local.get $b3))))
              (then (return (i32.const 0))))
            (if (i32.eq (local.get $b0) (i32.const 0xf0))
              (then
                ;; Reject overlong: b1 must be 0x90..0xbf.
                (if (i32.or (i32.lt_u (local.get $b1) (i32.const 0x90)) (i32.gt_u (local.get $b1) (i32.const 0xbf)))
                  (then (return (i32.const 0)))))
              (else
                (if (i32.eq (local.get $b0) (i32.const 0xf4))
                  (then
                    ;; Reject > U+10FFFF: b1 must be 0x80..0x8f.
                    (if (i32.or (i32.lt_u (local.get $b1) (i32.const 0x80)) (i32.gt_u (local.get $b1) (i32.const 0x8f)))
                      (then (return (i32.const 0)))))
                  (else
                    (if (i32.eqz (call $is_cont (local.get $b1))) (then (return (i32.const 0))))))))
            (local.set $i (i32.add (local.get $i) (i32.const 4)))
            (br $lp)))

        ;; Invalid lead byte (0x80..0xc1, 0xf5..0xff).
        (return (i32.const 0))))

    (i32.const 1))
)
