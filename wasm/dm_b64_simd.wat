;; dm_b64_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 Base64 codec.
;;
;; Static data layout (caller buffers must reside at offset >= 1024):
;;     0..63   : Standard Base64 alphabet ("A-Za-z0-9+/")
;;    64..127  : URL-safe Base64 alphabet ("A-Za-z0-9-_")
;;   256..511  : 256-byte Base64 decode LUT (0..63 valid, 0xfe '=', 0xff invalid)
;;   512..527  : 16-byte SIMD decode staging buffer (avoids overwriting past dst+12)
;;
;; Exports:
;;   memory
;;   b64_encode(src, len, dst, url_safe) -> out_len
;;     Encodes src[0..len) into dst using RFC 4648 standard (url_safe=0) or
;;     base64url (url_safe!=0) alphabet with '=' padding.
;;     Uses v128 SIMD128 fast path (12 input bytes -> 16 output bytes per iter).
;;   b64_decode(src, len, dst) -> out_len_or_neg1
;;     Decodes RFC 4648 standard or base64url (padded or unpadded) into dst.
;;     Uses v128 SIMD128 fast path (16 input bytes -> 12 output bytes per iter).
;;     Returns decoded byte count, or -1 on invalid input / length / padding.

(module
  (memory (export "memory") 4)

  ;; Offset 0..63: standard Base64 alphabet.
  (data (i32.const 0)
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")

  ;; Offset 64..127: URL-safe Base64 alphabet.
  (data (i32.const 64)
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_")

  ;; Offset 256..511: decode LUT (accepts both '+','/' and '-','_').
  ;; 0xfe = '=', 0xff = invalid.
  (data (i32.const 256)
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\3e\ff\3e\ff\3f"
    "\34\35\36\37\38\39\3a\3b\3c\3d\ff\ff\ff\fe\ff\ff"
    "\ff\00\01\02\03\04\05\06\07\08\09\0a\0b\0c\0d\0e"
    "\0f\10\11\12\13\14\15\16\17\18\19\ff\ff\ff\ff\3f"
    "\ff\1a\1b\1c\1d\1e\1f\20\21\22\23\24\25\26\27\28"
    "\29\2a\2b\2c\2d\2e\2f\30\31\32\33\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff"
    "\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff\ff")

  ;; SIMD128 constants for branchless 6-bit -> ASCII mapping.
  (global $v_3f_i32 v128 (v128.const i32x4 0x3f 0x3f 0x3f 0x3f))
  (global $v_26 v128 (v128.const i8x16 26 26 26 26 26 26 26 26 26 26 26 26 26 26 26 26))
  (global $v_52 v128 (v128.const i8x16 52 52 52 52 52 52 52 52 52 52 52 52 52 52 52 52))
  (global $v_62 v128 (v128.const i8x16 62 62 62 62 62 62 62 62 62 62 62 62 62 62 62 62))
  (global $v_63 v128 (v128.const i8x16 63 63 63 63 63 63 63 63 63 63 63 63 63 63 63 63))
  (global $v_off_AZ v128 (v128.const i8x16 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65))
  (global $v_off_az v128 (v128.const i8x16 71 71 71 71 71 71 71 71 71 71 71 71 71 71 71 71))
  (global $v_off_09 v128 (v128.const i8x16 252 252 252 252 252 252 252 252 252 252 252 252 252 252 252 252))
  (global $v_plus v128 (v128.const i8x16 43 43 43 43 43 43 43 43 43 43 43 43 43 43 43 43))
  (global $v_slash v128 (v128.const i8x16 47 47 47 47 47 47 47 47 47 47 47 47 47 47 47 47))
  (global $v_dash v128 (v128.const i8x16 45 45 45 45 45 45 45 45 45 45 45 45 45 45 45 45))
  (global $v_under v128 (v128.const i8x16 95 95 95 95 95 95 95 95 95 95 95 95 95 95 95 95))

  ;; SIMD128 constants for branchless ASCII -> 6-bit validation/decoding.
  (global $v_A v128 (v128.const i8x16 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65 65))
  (global $v_a v128 (v128.const i8x16 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97 97))
  (global $v_0 v128 (v128.const i8x16 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48 48))
  (global $v_10 v128 (v128.const i8x16 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10 10))
  (global $v_ff v128 (v128.const i8x16 255 255 255 255 255 255 255 255 255 255 255 255 255 255 255 255))

  ;; Exported b64_encode(src, len, dst, url_safe) -> out_len.
  (func (export "b64_encode")
    (param $src i32) (param $len i32) (param $dst i32) (param $url_safe i32)
    (result i32)
    (local $i i32)
    (local $o i32)
    (local $rem i32)
    (local $lut_base i32)
    (local $b0 i32) (local $b1 i32) (local $b2 i32)
    (local $v_c62 v128)
    (local $v_c63 v128)
    (local $in v128)
    (local $g v128)
    (local $s0 v128) (local $s1 v128) (local $s2 v128) (local $s3 v128)
    (local $idx v128)
    (local $out v128)
    (local $tmp v128)

    (if (i32.le_s (local.get $len) (i32.const 0)) (then (return (i32.const 0))))

    (if (local.get $url_safe)
      (then
        (local.set $lut_base (i32.const 64))
        (local.set $v_c62 (global.get $v_dash))
        (local.set $v_c63 (global.get $v_under)))
      (else
        (local.set $lut_base (i32.const 0))
        (local.set $v_c62 (global.get $v_plus))
        (local.set $v_c63 (global.get $v_slash))))

    ;; SIMD128 fast path: requires rem >= 16 so v128.load never reads past src+len.
    (block $simd_done
      (loop $slp
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (br_if $simd_done (i32.lt_u (local.get $rem) (i32.const 16)))

        (local.set $in (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
        ;; Pack each 3-byte group [a,b,c] into LE u32 = (a<<16)|(b<<8)|c.
        (local.set $g
          (i8x16.shuffle
            2 1 0 0  5 4 3 0  8 7 6 0  11 10 9 0
            (local.get $in) (local.get $in)))

        ;; Extract 4 6-bit indices per i32 lane (s0 in byte 0, s1 in byte 1, s2 in byte 2, s3 in byte 3).
        (local.set $s0 (v128.and (i32x4.shr_u (local.get $g) (i32.const 18)) (global.get $v_3f_i32)))
        (local.set $s1 (v128.and (i32x4.shr_u (local.get $g) (i32.const 12)) (global.get $v_3f_i32)))
        (local.set $s2 (v128.and (i32x4.shr_u (local.get $g) (i32.const 6)) (global.get $v_3f_i32)))
        (local.set $s3 (v128.and (local.get $g) (global.get $v_3f_i32)))
        (local.set $idx
          (v128.or
            (v128.or (local.get $s0) (i32x4.shl (local.get $s1) (i32.const 8)))
            (v128.or (i32x4.shl (local.get $s2) (i32.const 16)) (i32x4.shl (local.get $s3) (i32.const 24)))))

        ;; Map 6-bit indices (0..63) to ASCII bytes branchlessly.
        (local.set $out (i8x16.add (local.get $idx) (global.get $v_off_09)))
        (local.set $out
          (v128.bitselect
            (i8x16.add (local.get $idx) (global.get $v_off_az))
            (local.get $out)
            (i8x16.lt_u (local.get $idx) (global.get $v_52))))
        (local.set $out
          (v128.bitselect
            (i8x16.add (local.get $idx) (global.get $v_off_AZ))
            (local.get $out)
            (i8x16.lt_u (local.get $idx) (global.get $v_26))))
        (local.set $out
          (v128.bitselect
            (local.get $v_c62)
            (local.get $out)
            (i8x16.eq (local.get $idx) (global.get $v_62))))
        (local.set $out
          (v128.bitselect
            (local.get $v_c63)
            (local.get $out)
            (i8x16.eq (local.get $idx) (global.get $v_63))))

        (v128.store align=1 (i32.add (local.get $dst) (local.get $o)) (local.get $out))
        (local.set $i (i32.add (local.get $i) (i32.const 12)))
        (local.set $o (i32.add (local.get $o) (i32.const 16)))
        (br $slp)))

    ;; Scalar tail for full 3-byte groups.
    (block $tri_done
      (loop $tlp
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (br_if $tri_done (i32.lt_u (local.get $rem) (i32.const 3)))
        (local.set $b0 (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $b2 (i32.load8_u offset=2 (i32.add (local.get $src) (local.get $i))))
        (i32.store8 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base) (i32.shr_u (local.get $b0) (i32.const 2)))))
        (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base)
            (i32.or (i32.and (i32.shl (local.get $b0) (i32.const 4)) (i32.const 0x30))
                    (i32.shr_u (local.get $b1) (i32.const 4))))))
        (i32.store8 offset=2 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base)
            (i32.or (i32.and (i32.shl (local.get $b1) (i32.const 2)) (i32.const 0x3c))
                    (i32.shr_u (local.get $b2) (i32.const 6))))))
        (i32.store8 offset=3 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base) (i32.and (local.get $b2) (i32.const 0x3f)))))
        (local.set $i (i32.add (local.get $i) (i32.const 3)))
        (local.set $o (i32.add (local.get $o) (i32.const 4)))
        (br $tlp)))

    ;; Final 1 or 2 trailing bytes with '=' padding.
    (local.set $rem (i32.sub (local.get $len) (local.get $i)))
    (if (i32.eq (local.get $rem) (i32.const 1))
      (then
        (local.set $b0 (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (i32.store8 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base) (i32.shr_u (local.get $b0) (i32.const 2)))))
        (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
          (i32.load8_u (i32.add (local.get $lut_base) (i32.and (i32.shl (local.get $b0) (i32.const 4)) (i32.const 0x30)))))
        (i32.store8 offset=2 (i32.add (local.get $dst) (local.get $o)) (i32.const 61))
        (i32.store8 offset=3 (i32.add (local.get $dst) (local.get $o)) (i32.const 61))
        (local.set $o (i32.add (local.get $o) (i32.const 4))))
      (else
        (if (i32.eq (local.get $rem) (i32.const 2))
          (then
            (local.set $b0 (i32.load8_u (i32.add (local.get $src) (local.get $i))))
            (local.set $b1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
            (i32.store8 (i32.add (local.get $dst) (local.get $o))
              (i32.load8_u (i32.add (local.get $lut_base) (i32.shr_u (local.get $b0) (i32.const 2)))))
            (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
              (i32.load8_u (i32.add (local.get $lut_base)
                (i32.or (i32.and (i32.shl (local.get $b0) (i32.const 4)) (i32.const 0x30))
                        (i32.shr_u (local.get $b1) (i32.const 4))))))
            (i32.store8 offset=2 (i32.add (local.get $dst) (local.get $o))
              (i32.load8_u (i32.add (local.get $lut_base) (i32.and (i32.shl (local.get $b1) (i32.const 2)) (i32.const 0x3c)))))
            (i32.store8 offset=3 (i32.add (local.get $dst) (local.get $o)) (i32.const 61))
            (local.set $o (i32.add (local.get $o) (i32.const 4)))))))

    (local.get $o))

  ;; Exported b64_decode(src, len, dst) -> out_len_or_neg1.
  ;; Accepts standard (+,/) and url-safe (-,_), padded or unpadded.
  (func (export "b64_decode")
    (param $src i32) (param $len i32) (param $dst i32)
    (result i32)
    (local $i i32)
    (local $o i32)
    (local $rem i32)
    (local $c0 i32) (local $c1 i32) (local $c2 i32) (local $c3 i32)
    (local $v0 i32) (local $v1 i32) (local $v2 i32) (local $v3 i32)
    (local $in v128)
    (local $val v128)
    (local $m_AZ v128) (local $m_az v128) (local $m_09 v128)
    (local $m_62 v128) (local $m_63 v128)
    (local $valid v128)
    (local $d0 v128) (local $d1 v128) (local $d2 v128) (local $d3 v128)
    (local $packed v128)
    (local $out v128)

    (if (i32.lt_s (local.get $len) (i32.const 0)) (then (return (i32.const -1))))
    (if (i32.eqz (local.get $len)) (then (return (i32.const 0))))
    (if (i32.eq (i32.and (local.get $len) (i32.const 3)) (i32.const 1))
      (then (return (i32.const -1))))

    ;; SIMD128 fast path: 16 ASCII Base64 chars -> 12 decoded bytes per iter.
    ;; Breaks to scalar tail on '=' padding or any invalid byte.
    (block $simd_done
      (loop $slp
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (br_if $simd_done (i32.lt_u (local.get $rem) (i32.const 16)))

        (local.set $in (v128.load align=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $m_AZ (i8x16.lt_u (i8x16.sub (local.get $in) (global.get $v_A)) (global.get $v_26)))
        (local.set $m_az (i8x16.lt_u (i8x16.sub (local.get $in) (global.get $v_a)) (global.get $v_26)))
        (local.set $m_09 (i8x16.lt_u (i8x16.sub (local.get $in) (global.get $v_0)) (global.get $v_10)))
        (local.set $m_62 (v128.or (i8x16.eq (local.get $in) (global.get $v_plus)) (i8x16.eq (local.get $in) (global.get $v_dash))))
        (local.set $m_63 (v128.or (i8x16.eq (local.get $in) (global.get $v_slash)) (i8x16.eq (local.get $in) (global.get $v_under))))

        (local.set $valid
          (v128.or
            (v128.or (local.get $m_AZ) (local.get $m_az))
            (v128.or (local.get $m_09) (v128.or (local.get $m_62) (local.get $m_63)))))
        ;; If any lane is not one of the 64 valid non-padding chars, drop to scalar tail.
        (br_if $simd_done (i32.ne (i8x16.bitmask (local.get $valid)) (i32.const 0xffff)))

        ;; Compute 6-bit value for each lane.
        (local.set $val (v128.bitselect (i8x16.sub (local.get $in) (global.get $v_A)) (global.get $v_63) (local.get $m_AZ)))
        (local.set $val (v128.bitselect (i8x16.sub (local.get $in) (global.get $v_off_az)) (local.get $val) (local.get $m_az)))
        (local.set $val (v128.bitselect (i8x16.sub (local.get $in) (global.get $v_off_09)) (local.get $val) (local.get $m_09)))
        (local.set $val (v128.bitselect (global.get $v_62) (local.get $val) (local.get $m_62)))

        ;; Unpack 4 characters per i32 lane and pack 24 bits into bytes 0,1,2.
        (local.set $d0 (v128.and (local.get $val) (global.get $v_3f_i32)))
        (local.set $d1 (v128.and (i32x4.shr_u (local.get $val) (i32.const 8)) (global.get $v_3f_i32)))
        (local.set $d2 (v128.and (i32x4.shr_u (local.get $val) (i32.const 16)) (global.get $v_3f_i32)))
        (local.set $d3 (v128.and (i32x4.shr_u (local.get $val) (i32.const 24)) (global.get $v_3f_i32)))
        (local.set $packed
          (v128.or
            (v128.or (i32x4.shl (local.get $d0) (i32.const 18)) (i32x4.shl (local.get $d1) (i32.const 12)))
            (v128.or (i32x4.shl (local.get $d2) (i32.const 6)) (local.get $d3))))

        ;; Extract the 3 decoded bytes from each i32 lane in big-endian order (bytes 2,1,0).
        (local.set $out
          (i8x16.shuffle
            2 1 0  6 5 4  10 9 8  14 13 12  3 3 3 3
            (local.get $packed) (local.get $packed)))

        ;; Stage through offset 512 so we write exactly 12 bytes without clobbering dst+12..15.
        (v128.store align=1 (i32.const 512) (local.get $out))
        (i64.store align=1 (i32.add (local.get $dst) (local.get $o)) (i64.load align=1 (i32.const 512)))
        (i32.store offset=8 align=1 (i32.add (local.get $dst) (local.get $o)) (i32.load align=1 (i32.const 520)))

        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (local.set $o (i32.add (local.get $o) (i32.const 12)))
        (br $slp)))

    ;; Scalar loop for remaining quanta (handles '=' padding and rejects bad chars).
    (block $done
      (loop $lp
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (br_if $done (i32.eqz (local.get $rem)))

        (if (i32.lt_u (local.get $rem) (i32.const 4))
          (then
            ;; Unpadded trailing 2 or 3 chars.
            (if (i32.eq (local.get $rem) (i32.const 1)) (then (return (i32.const -1))))
            (local.set $v0 (i32.load8_u offset=256 (i32.load8_u (i32.add (local.get $src) (local.get $i)))))
            (local.set $v1 (i32.load8_u offset=256 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i)))))
            (if (i32.or (i32.ge_u (local.get $v0) (i32.const 64)) (i32.ge_u (local.get $v1) (i32.const 64)))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $o))
              (i32.or (i32.shl (local.get $v0) (i32.const 2)) (i32.shr_u (local.get $v1) (i32.const 4))))
            (local.set $o (i32.add (local.get $o) (i32.const 1)))
            (if (i32.eq (local.get $rem) (i32.const 3))
              (then
                (local.set $v2 (i32.load8_u offset=256 (i32.load8_u offset=2 (i32.add (local.get $src) (local.get $i)))))
                (if (i32.ge_u (local.get $v2) (i32.const 64)) (then (return (i32.const -1))))
                (i32.store8 (i32.add (local.get $dst) (local.get $o))
                  (i32.or (i32.and (i32.shl (local.get $v1) (i32.const 4)) (i32.const 0xf0))
                          (i32.shr_u (local.get $v2) (i32.const 2))))
                (local.set $o (i32.add (local.get $o) (i32.const 1)))))
            (br $done)))

        ;; Full 4-char quantum.
        (local.set $c0 (i32.load8_u (i32.add (local.get $src) (local.get $i))))
        (local.set $c1 (i32.load8_u offset=1 (i32.add (local.get $src) (local.get $i))))
        (local.set $c2 (i32.load8_u offset=2 (i32.add (local.get $src) (local.get $i))))
        (local.set $c3 (i32.load8_u offset=3 (i32.add (local.get $src) (local.get $i))))
        (local.set $v0 (i32.load8_u offset=256 (local.get $c0)))
        (local.set $v1 (i32.load8_u offset=256 (local.get $c1)))
        (local.set $v2 (i32.load8_u offset=256 (local.get $c2)))
        (local.set $v3 (i32.load8_u offset=256 (local.get $c3)))

        (if (i32.or (i32.ge_u (local.get $v0) (i32.const 64)) (i32.ge_u (local.get $v1) (i32.const 64)))
          (then (return (i32.const -1))))

        (if (i32.eq (local.get $v2) (i32.const 0xfe)) ;; '='
          (then
            ;; Must be 'XX==' at the very end of input.
            (if (i32.or (i32.ne (local.get $v3) (i32.const 0xfe))
                        (i32.ne (i32.add (local.get $i) (i32.const 4)) (local.get $len)))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $o))
              (i32.or (i32.shl (local.get $v0) (i32.const 2)) (i32.shr_u (local.get $v1) (i32.const 4))))
            (local.set $o (i32.add (local.get $o) (i32.const 1)))
            (br $done)))

        (if (i32.ge_u (local.get $v2) (i32.const 64)) (then (return (i32.const -1))))

        (if (i32.eq (local.get $v3) (i32.const 0xfe)) ;; '='
          (then
            ;; Must be 'XXX=' at the very end of input.
            (if (i32.ne (i32.add (local.get $i) (i32.const 4)) (local.get $len))
              (then (return (i32.const -1))))
            (i32.store8 (i32.add (local.get $dst) (local.get $o))
              (i32.or (i32.shl (local.get $v0) (i32.const 2)) (i32.shr_u (local.get $v1) (i32.const 4))))
            (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
              (i32.or (i32.and (i32.shl (local.get $v1) (i32.const 4)) (i32.const 0xf0))
                      (i32.shr_u (local.get $v2) (i32.const 2))))
            (local.set $o (i32.add (local.get $o) (i32.const 2)))
            (br $done)))

        (if (i32.ge_u (local.get $v3) (i32.const 64)) (then (return (i32.const -1))))

        (i32.store8 (i32.add (local.get $dst) (local.get $o))
          (i32.or (i32.shl (local.get $v0) (i32.const 2)) (i32.shr_u (local.get $v1) (i32.const 4))))
        (i32.store8 offset=1 (i32.add (local.get $dst) (local.get $o))
          (i32.or (i32.and (i32.shl (local.get $v1) (i32.const 4)) (i32.const 0xf0))
                  (i32.shr_u (local.get $v2) (i32.const 2))))
        (i32.store8 offset=2 (i32.add (local.get $dst) (local.get $o))
          (i32.or (i32.and (i32.shl (local.get $v2) (i32.const 6)) (i32.const 0xc0)) (local.get $v3)))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))
        (local.set $o (i32.add (local.get $o) (i32.const 3)))
        (br $lp)))

    (local.get $o))
)
