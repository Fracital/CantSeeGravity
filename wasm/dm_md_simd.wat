;; dm_md_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 Markdown
;; block scanner and code fence finder.
;;
;; Exports:
;;   memory
;;   md_find_fence(src, len, start) -> offset_or_neg1
;;     Scans src[start..len) for a Markdown fenced code block delimiter
;;     ("```" or "~~~" preceded by 0..3 spaces at line start).
;;     Returns byte offset (relative to src) of the first backtick/tilde
;;     character, or -1 if not found. Uses v128 SIMD128 newline/backtick/tilde scan.
;;   md_scan_blocks(src, len, out_ptr, max_blocks) -> count
;;     Scans src[0..len) and writes 16-byte block descriptors to out_ptr + i*16:
;;       +0  : start (i32 byte offset relative to src)
;;       +4  : end   (i32 byte offset exclusive, stripping trailing \r/\n)
;;       +8  : kind  (i32):
;;               0 = paragraph
;;               1 = ATX heading (# .. ######)
;;               2 = fenced code block (``` or ~~~)
;;               3 = blockquote (>)
;;               4 = list item (-, *, +, or digits + '.'/')')
;;               5 = horizontal rule (---, ***, ___)
;;       +12 : level (i32): heading level 1..6, fence length (>=3), 1 for list/quote, else 0.
;;     Uses v128 SIMD128 newline scan (32 B/iter unrolled, then 16 B step).

(module
  (memory (export "memory") 4)

  (global $v_lf v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))
  (global $v_bt v128 (v128.const i8x16 96 96 96 96 96 96 96 96 96 96 96 96 96 96 96 96))
  (global $v_tl v128 (v128.const i8x16 126 126 126 126 126 126 126 126 126 126 126 126 126 126 126 126))
  (global $v_hash v128 (v128.const i8x16 35 35 35 35 35 35 35 35 35 35 35 35 35 35 35 35))

  ;; Find next '\n' starting at pos. Returns offset of '\n' or len if not found.
  (func $find_lf (param $src i32) (param $len i32) (param $pos i32) (result i32)
    (local $i i32)
    (local $rem i32)
    (local $vlf v128)
    (local $w0 v128) (local $w1 v128)
    (local $m0 v128) (local $m1 v128)
    (local $mask i32)

    (local.set $i (local.get $pos))
    (local.set $vlf (global.get $v_lf))

    (block $found
      (loop $simd
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (if (i32.ge_u (local.get $rem) (i32.const 32))
          (then
            (local.set $w0 (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $m0 (i8x16.eq (local.get $w0) (local.get $vlf)))
            (local.set $m1 (i8x16.eq (local.get $w1) (local.get $vlf)))
            (if (v128.any_true (v128.or (local.get $m0) (local.get $m1)))
              (then
                (local.set $mask (i8x16.bitmask (local.get $m0)))
                (if (local.get $mask)
                  (then (return (i32.add (local.get $i) (i32.ctz (local.get $mask)))))
                  (else
                    (return
                      (i32.add (i32.add (local.get $i) (i32.const 16))
                        (i32.ctz (i8x16.bitmask (local.get $m1)))))))))
            (local.set $i (i32.add (local.get $i) (i32.const 32)))
            (br $simd)))
        (if (i32.ge_u (local.get $rem) (i32.const 16))
          (then
            (local.set $w0 (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $mask (i8x16.bitmask (i8x16.eq (local.get $w0) (local.get $vlf))))
            (if (local.get $mask)
              (then (return (i32.add (local.get $i) (i32.ctz (local.get $mask))))))
            (local.set $i (i32.add (local.get $i) (i32.const 16)))
            (br $simd)))
        (br $found)))

    (block $done
      (loop $slp
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $i))) (i32.const 10))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $slp)))
    (local.get $len))

  ;; Check if line src[ls..le) starts with 0..3 spaces followed by >=3 '`' or '~'.
  ;; Returns (fence_char_count) if fence, 0 otherwise.
  ;; Writes fence_pos to global $g_fence_pos and fence_char to global $g_fence_ch.
  (global $g_fence_pos (mut i32) (i32.const 0))
  (global $g_fence_ch (mut i32) (i32.const 0))

  (func $check_fence_line (param $src i32) (param $ls i32) (param $le i32) (result i32)
    (local $p i32)
    (local $spaces i32)
    (local $ch i32)
    (local $cnt i32)

    (local.set $p (local.get $ls))
    (block $sp_done
      (loop $sp
        (br_if $sp_done (i32.ge_u (local.get $p) (local.get $le)))
        (br_if $sp_done (i32.ge_u (local.get $spaces) (i32.const 4)))
        (if (i32.ne (i32.load8_u (i32.add (local.get $src) (local.get $p))) (i32.const 32))
          (then (br $sp_done)))
        (local.set $spaces (i32.add (local.get $spaces) (i32.const 1)))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $sp)))

    (if (i32.or (i32.ge_u (local.get $spaces) (i32.const 4)) (i32.ge_u (local.get $p) (local.get $le)))
      (then (return (i32.const 0))))

    (local.set $ch (i32.load8_u (i32.add (local.get $src) (local.get $p))))
    (if (i32.and (i32.ne (local.get $ch) (i32.const 96)) (i32.ne (local.get $ch) (i32.const 126)))
      (then (return (i32.const 0))))

    (global.set $g_fence_pos (local.get $p))
    (global.set $g_fence_ch (local.get $ch))
    (block $cnt_done
      (loop $clp
        (br_if $cnt_done (i32.ge_u (local.get $p) (local.get $le)))
        (br_if $cnt_done (i32.ne (i32.load8_u (i32.add (local.get $src) (local.get $p))) (local.get $ch)))
        (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $clp)))

    (if (i32.ge_u (local.get $cnt) (i32.const 3))
      (then (return (local.get $cnt))))
    (i32.const 0))

  ;; Check if line src[ls..le) is blank (only space/tab/\r).
  (func $is_blank (param $src i32) (param $ls i32) (param $le i32) (result i32)
    (local $p i32)
    (local $c i32)
    (local.set $p (local.get $ls))
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $p) (local.get $le)))
        (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $p))))
        (if (i32.and
              (i32.ne (local.get $c) (i32.const 32))
              (i32.and (i32.ne (local.get $c) (i32.const 9)) (i32.ne (local.get $c) (i32.const 13))))
          (then (return (i32.const 0))))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $lp)))
    (i32.const 1))

  ;; Skip up to 3 leading spaces; returns offset or -1 if 4+ spaces.
  (func $skip_indent3 (param $src i32) (param $ls i32) (param $le i32) (result i32)
    (local $p i32)
    (local $sp i32)
    (local.set $p (local.get $ls))
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $p) (local.get $le)))
        (if (i32.ne (i32.load8_u (i32.add (local.get $src) (local.get $p))) (i32.const 32))
          (then (return (local.get $p))))
        (local.set $sp (i32.add (local.get $sp) (i32.const 1)))
        (if (i32.ge_u (local.get $sp) (i32.const 4)) (then (return (i32.const -1))))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $lp)))
    (local.get $p))

  ;; Check horizontal rule: >= 3 matching '-', '*', or '_' chars, only spaces/tabs/chars.
  (func $is_hr (param $src i32) (param $p i32) (param $le i32) (result i32)
    (local $ch i32)
    (local $c i32)
    (local $cnt i32)
    (if (i32.ge_u (local.get $p) (local.get $le)) (then (return (i32.const 0))))
    (local.set $ch (i32.load8_u (i32.add (local.get $src) (local.get $p))))
    (if (i32.and
          (i32.ne (local.get $ch) (i32.const 45)) ;; '-'
          (i32.and (i32.ne (local.get $ch) (i32.const 42)) (i32.ne (local.get $ch) (i32.const 95)))) ;; '*', '_'
      (then (return (i32.const 0))))
    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $p) (local.get $le)))
        (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $p))))
        (if (i32.eq (local.get $c) (local.get $ch))
          (then (local.set $cnt (i32.add (local.get $cnt) (i32.const 1))))
          (else
            (if (i32.and (i32.ne (local.get $c) (i32.const 32)) (i32.ne (local.get $c) (i32.const 9)))
              (then (return (i32.const 0))))))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (br $lp)))
    (i32.ge_u (local.get $cnt) (i32.const 3)))

  ;; Strip trailing '\r' from line end.
  (func $trim_cr (param $src i32) (param $ls i32) (param $le i32) (result i32)
    (if (i32.and
          (i32.gt_u (local.get $le) (local.get $ls))
          (i32.eq (i32.load8_u (i32.add (local.get $src) (i32.sub (local.get $le) (i32.const 1)))) (i32.const 13)))
      (then (return (i32.sub (local.get $le) (i32.const 1)))))
    (local.get $le))

  ;; Emit a 16-byte block descriptor to out_ptr + count * 16.
  (func $emit_block
    (param $out_ptr i32) (param $count i32)
    (param $start i32) (param $end i32) (param $kind i32) (param $level i32)
    (local $dst i32)
    (local.set $dst (i32.add (local.get $out_ptr) (i32.shl (local.get $count) (i32.const 4))))
    (i32.store align=4 (local.get $dst) (local.get $start))
    (i32.store align=4 offset=4 (local.get $dst) (local.get $end))
    (i32.store align=4 offset=8 (local.get $dst) (local.get $kind))
    (i32.store align=4 offset=12 (local.get $dst) (local.get $level)))

  ;; Exported md_find_fence(src, len, start) -> offset_or_neg1.
  ;; Uses v128 SIMD128 scan for '`' or '~' to skip lines with no fence chars.
  (func (export "md_find_fence")
    (param $src i32) (param $len i32) (param $start i32)
    (result i32)
    (local $i i32)
    (local $ls i32)
    (local $le i32)
    (local $rem i32)
    (local $vbt v128) (local $vtl v128)
    (local $w v128)
    (local $mask i32)

    (if (i32.or (i32.lt_s (local.get $start) (i32.const 0)) (i32.ge_u (local.get $start) (local.get $len)))
      (then (return (i32.const -1))))

    (local.set $i (local.get $start))
    (local.set $vbt (global.get $v_bt))
    (local.set $vtl (global.get $v_tl))

    (block $done
      (loop $lp
        ;; SIMD128 scan for '`' or '~' to jump directly toward candidate bytes.
        (block $hit
          (loop $simd
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $rem (i32.sub (local.get $len) (local.get $i)))
            (br_if $hit (i32.lt_u (local.get $rem) (i32.const 16)))
            (local.set $w (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
            (local.set $mask
              (i8x16.bitmask
                (v128.or (i8x16.eq (local.get $w) (local.get $vbt)) (i8x16.eq (local.get $w) (local.get $vtl)))))
            (if (local.get $mask)
              (then
                (local.set $i (i32.add (local.get $i) (i32.ctz (local.get $mask))))
                (br $hit)))
            (local.set $i (i32.add (local.get $i) (i32.const 16)))
            (br $simd)))

        ;; Walk backward from $i to start of its line (within current search window >= start).
        (local.set $ls (local.get $i))
        (block $bol
          (loop $blp
            (br_if $bol (i32.le_u (local.get $ls) (local.get $start)))
            (br_if $bol (i32.eq (i32.load8_u (i32.add (local.get $src) (i32.sub (local.get $ls) (i32.const 1)))) (i32.const 10)))
            (local.set $ls (i32.sub (local.get $ls) (i32.const 1)))
            (br $blp)))

        (local.set $le (call $trim_cr (local.get $src) (local.get $ls) (call $find_lf (local.get $src) (local.get $len) (local.get $ls))))
        (if (call $check_fence_line (local.get $src) (local.get $ls) (local.get $le))
          (then (return (global.get $g_fence_pos))))

        ;; Advance past end of this line.
        (local.set $i (i32.add (call $find_lf (local.get $src) (local.get $len) (local.get $ls)) (i32.const 1)))
        (br $lp)))

    (i32.const -1))

  ;; Exported md_scan_blocks(src, len, out_ptr, max_blocks) -> count.
  (func (export "md_scan_blocks")
    (param $src i32) (param $len i32) (param $out_ptr i32) (param $max_blocks i32)
    (result i32)
    (local $pos i32)
    (local $count i32)
    (local $lf i32)
    (local $le i32)
    (local $p i32)
    (local $c i32)
    (local $h_lvl i32)
    (local $fence_len i32)
    (local $fence_ch i32)
    (local $blk_start i32)
    (local $blk_end i32)
    (local $dpos i32)
    (local $next_lf i32)
    (local $next_le i32)
    (local $close_len i32)
    (local $vh v128)

    (if (i32.or (i32.le_s (local.get $len) (i32.const 0)) (i32.le_s (local.get $max_blocks) (i32.const 0)))
      (then (return (i32.const 0))))

    (local.set $vh (global.get $v_hash))

    (block $done
      (loop $lp
        (br_if $done (i32.ge_u (local.get $pos) (local.get $len)))
        (br_if $done (i32.ge_s (local.get $count) (local.get $max_blocks)))

        (local.set $lf (call $find_lf (local.get $src) (local.get $len) (local.get $pos)))
        (local.set $le (call $trim_cr (local.get $src) (local.get $pos) (local.get $lf)))

        ;; Skip blank lines.
        (if (call $is_blank (local.get $src) (local.get $pos) (local.get $le))
          (then
            (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
            (br $lp)))

        ;; 1. Fenced code block (kind=2).
        (local.set $fence_len (call $check_fence_line (local.get $src) (local.get $pos) (local.get $le)))
        (if (local.get $fence_len)
          (then
            (local.set $fence_ch (global.get $g_fence_ch))
            (local.set $blk_start (local.get $pos))
            (local.set $blk_end (local.get $le))
            (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
            ;; Consume until matching closing fence or EOF.
            (block $f_end
              (loop $flp
                (br_if $f_end (i32.ge_u (local.get $pos) (local.get $len)))
                (local.set $next_lf (call $find_lf (local.get $src) (local.get $len) (local.get $pos)))
                (local.set $next_le (call $trim_cr (local.get $src) (local.get $pos) (local.get $next_lf)))
                (local.set $blk_end (local.get $next_le))
                (local.set $dpos (local.get $pos))
                (local.set $pos (i32.add (local.get $next_lf) (i32.const 1)))
                (local.set $close_len (call $check_fence_line (local.get $src) (local.get $dpos) (local.get $next_le)))
                (if (i32.and
                      (i32.ge_u (local.get $close_len) (local.get $fence_len))
                      (i32.eq (global.get $g_fence_ch) (local.get $fence_ch)))
                  (then (br $f_end)))
                (br $flp)))
            (call $emit_block (local.get $out_ptr) (local.get $count)
              (local.get $blk_start) (local.get $blk_end) (i32.const 2) (local.get $fence_len))
            (local.set $count (i32.add (local.get $count) (i32.const 1)))
            (br $lp)))

        (local.set $p (call $skip_indent3 (local.get $src) (local.get $pos) (local.get $le)))
        (if (i32.ge_s (local.get $p) (i32.const 0))
          (then
            (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $p))))

            ;; 2. ATX heading (# .. ###### followed by space, tab, or EOL) (kind=1).
            (if (i32.eq (local.get $c) (i32.const 35)) ;; '#'
              (then
                (local.set $h_lvl (i32.const 0))
                (local.set $dpos (local.get $p))
                (block $h_end
                  (loop $hlp
                    (br_if $h_end (i32.ge_u (local.get $dpos) (local.get $le)))
                    (br_if $h_end (i32.ge_u (local.get $h_lvl) (i32.const 7)))
                    (br_if $h_end (i32.ne (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 35)))
                    (local.set $h_lvl (i32.add (local.get $h_lvl) (i32.const 1)))
                    (local.set $dpos (i32.add (local.get $dpos) (i32.const 1)))
                    (br $hlp)))
                (if (i32.and
                      (i32.le_u (local.get $h_lvl) (i32.const 6))
                      (i32.or
                        (i32.ge_u (local.get $dpos) (local.get $le))
                        (i32.or
                          (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 32))
                          (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 9)))))
                  (then
                    (call $emit_block (local.get $out_ptr) (local.get $count)
                      (local.get $pos) (local.get $le) (i32.const 1) (local.get $h_lvl))
                    (local.set $count (i32.add (local.get $count) (i32.const 1)))
                    (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
                    (br $lp)))))

            ;; 3. Horizontal rule (---, ***, ___) (kind=5).
            (if (call $is_hr (local.get $src) (local.get $p) (local.get $le))
              (then
                (call $emit_block (local.get $out_ptr) (local.get $count)
                  (local.get $pos) (local.get $le) (i32.const 5) (i32.const 0))
                (local.set $count (i32.add (local.get $count) (i32.const 1)))
                (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
                (br $lp)))

            ;; 4. Blockquote ('>') (kind=3).
            (if (i32.eq (local.get $c) (i32.const 62)) ;; '>'
              (then
                (local.set $blk_start (local.get $pos))
                (local.set $blk_end (local.get $le))
                (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
                (block $q_end
                  (loop $qlp
                    (br_if $q_end (i32.ge_u (local.get $pos) (local.get $len)))
                    (local.set $next_lf (call $find_lf (local.get $src) (local.get $len) (local.get $pos)))
                    (local.set $next_le (call $trim_cr (local.get $src) (local.get $pos) (local.get $next_lf)))
                    (local.set $dpos (call $skip_indent3 (local.get $src) (local.get $pos) (local.get $next_le)))
                    (br_if $q_end
                      (i32.or (i32.lt_s (local.get $dpos) (i32.const 0))
                        (i32.or (i32.ge_u (local.get $dpos) (local.get $next_le))
                          (i32.ne (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 62)))))
                    (local.set $blk_end (local.get $next_le))
                    (local.set $pos (i32.add (local.get $next_lf) (i32.const 1)))
                    (br $qlp)))
                (call $emit_block (local.get $out_ptr) (local.get $count)
                  (local.get $blk_start) (local.get $blk_end) (i32.const 3) (i32.const 1))
                (local.set $count (i32.add (local.get $count) (i32.const 1)))
                (br $lp)))

            ;; 5. Unordered list item (-, *, + followed by space/tab) (kind=4).
            (if (i32.and
                  (i32.or (i32.eq (local.get $c) (i32.const 45))
                    (i32.or (i32.eq (local.get $c) (i32.const 42)) (i32.eq (local.get $c) (i32.const 43))))
                  (i32.and
                    (i32.lt_u (i32.add (local.get $p) (i32.const 1)) (local.get $le))
                    (i32.or
                      (i32.eq (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $p))) (i32.const 32))
                      (i32.eq (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $p))) (i32.const 9)))))
              (then
                (call $emit_block (local.get $out_ptr) (local.get $count)
                  (local.get $pos) (local.get $le) (i32.const 4) (i32.const 1))
                (local.set $count (i32.add (local.get $count) (i32.const 1)))
                (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
                (br $lp)))

            ;; 6. Ordered list item (digits followed by '.' or ')' and space/tab) (kind=4).
            (if (i32.and (i32.ge_u (local.get $c) (i32.const 48)) (i32.le_u (local.get $c) (i32.const 57)))
              (then
                (local.set $dpos (local.get $p))
                (block $d_end
                  (loop $dlp
                    (br_if $d_end (i32.ge_u (local.get $dpos) (local.get $le)))
                    (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $dpos))))
                    (br_if $d_end (i32.or (i32.lt_u (local.get $c) (i32.const 48)) (i32.gt_u (local.get $c) (i32.const 57))))
                    (local.set $dpos (i32.add (local.get $dpos) (i32.const 1)))
                    (br $dlp)))
                (if (i32.and
                      (i32.lt_u (i32.add (local.get $dpos) (i32.const 1)) (local.get $le))
                      (i32.and
                        (i32.or
                          (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 46)) ;; '.'
                          (i32.eq (i32.load8_u (i32.add (local.get $src) (local.get $dpos))) (i32.const 41))) ;; ')'
                        (i32.or
                          (i32.eq (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $dpos))) (i32.const 32))
                          (i32.eq (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $dpos))) (i32.const 9)))))
                  (then
                    (call $emit_block (local.get $out_ptr) (local.get $count)
                      (local.get $pos) (local.get $le) (i32.const 4) (i32.const 1))
                    (local.set $count (i32.add (local.get $count) (i32.const 1)))
                    (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
                    (br $lp)))))))

        ;; Default: paragraph (kind=0) consuming consecutive non-blank non-block lines.
        (local.set $blk_start (local.get $pos))
        (local.set $blk_end (local.get $le))
        (local.set $pos (i32.add (local.get $lf) (i32.const 1)))
        (block $p_end
          (loop $plp
            (br_if $p_end (i32.ge_u (local.get $pos) (local.get $len)))
            (local.set $next_lf (call $find_lf (local.get $src) (local.get $len) (local.get $pos)))
            (local.set $next_le (call $trim_cr (local.get $src) (local.get $pos) (local.get $next_lf)))
            (br_if $p_end (call $is_blank (local.get $src) (local.get $pos) (local.get $next_le)))
            (br_if $p_end (call $check_fence_line (local.get $src) (local.get $pos) (local.get $next_le)))
            (local.set $dpos (call $skip_indent3 (local.get $src) (local.get $pos) (local.get $next_le)))
            (if (i32.ge_s (local.get $dpos) (i32.const 0))
              (then
                (local.set $c (i32.load8_u (i32.add (local.get $src) (local.get $dpos))))
                (br_if $p_end (i32.eq (local.get $c) (i32.const 35))) ;; '#'
                (br_if $p_end (i32.eq (local.get $c) (i32.const 62))) ;; '>'
                (br_if $p_end (call $is_hr (local.get $src) (local.get $dpos) (local.get $next_le)))))
            (local.set $blk_end (local.get $next_le))
            (local.set $pos (i32.add (local.get $next_lf) (i32.const 1)))
            (br $plp)))
        (call $emit_block (local.get $out_ptr) (local.get $count)
          (local.get $blk_start) (local.get $blk_end) (i32.const 0) (i32.const 0))
        (local.set $count (i32.add (local.get $count) (i32.const 1)))
        (br $lp)))

    (local.get $count))
)
