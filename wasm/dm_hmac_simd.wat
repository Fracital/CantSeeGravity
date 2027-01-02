;; dm_hmac_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 RFC 2104 /
;; RFC 4231 HMAC-SHA256.
;;
;; Static data and scratch memory layout (caller buffers key_ptr, msg_ptr, and
;; out_ptr MUST reside at offset >= 1024 so they never collide with scratch):
;;     0..255  : SHA-256 round constants K[0..63] (64 x u32 LE)
;;   256..287  : SHA-256 initial hash values H0..H7 (8 x u32 LE)
;;   288..543  : Working message schedule W[0..63] (64 x u32 LE)
;;   544..607  : Streaming block buffer (64 B)
;;   608..671  : HMAC key block (64 B)
;;   672..735  : HMAC ipad / opad block (64 B)
;;   736..767  : HMAC inner digest (32 B)
;;   768..799  : Working hash state H[0..7] (32 B)
;;   800..807  : Working total byte count (i64)
;;   808..811  : Working buffer fill length (i32)
;;   812..1023 : Reserved scratch padding
;;
;; Exports:
;;   memory (4 pages = 262144 bytes)
;;   hmac_sha256(key_ptr, key_len, msg_ptr, msg_len, out_ptr) -> i32
;;     Computes RFC 2104 / RFC 4231 HMAC-SHA256 (32 bytes big-endian) and writes
;;     it to out_ptr[0..32). Returns 32 on success, or -1 if key_len < 0 or
;;     msg_len < 0. Keys > 64 bytes are hashed with SHA-256 first. Uses v128
;;     SIMD128 XOR for ipad (0x36) and opad (0x5c) key block derivation.

(module
  (memory (export "memory") 4)

  ;; Offset 0..255: FIPS 180-4 SHA-256 round constants K[0..63] (u32 LE).
  (data (i32.const 0)
    "\98\2f\8a\42\91\44\37\71\cf\fb\c0\b5\a5\db\b5\e9"
    "\5b\c2\56\39\f1\11\f1\59\a4\82\3f\92\d5\5e\1c\ab"
    "\98\aa\07\d8\01\5b\83\12\be\85\31\24\c3\7d\0c\55"
    "\74\5d\be\72\fe\b1\de\80\a7\06\dc\9b\74\f1\9b\c1"
    "\c1\69\9b\e4\86\47\be\ef\c6\9d\c1\0f\cc\a1\0c\24"
    "\6f\2c\e9\2d\aa\84\74\4a\dc\a9\b0\5c\da\88\f9\76"
    "\52\51\3e\98\6d\c6\31\a8\c8\27\03\b0\c7\7f\59\bf"
    "\f3\0b\e0\c6\47\91\a7\d5\51\63\ca\06\67\29\29\14"
    "\85\0a\b7\27\38\21\1b\2e\fc\6d\2c\4d\13\0d\38\53"
    "\54\73\0a\65\bb\0a\6a\76\2e\c9\c2\81\85\2c\72\92"
    "\a1\e8\bf\a2\4b\66\1a\a8\70\8b\4b\c2\a3\51\6c\c7"
    "\19\e8\92\d1\24\06\99\d6\85\35\0e\f4\70\a0\6a\10"
    "\16\c1\a4\19\08\6c\37\1e\4c\77\48\27\b5\bc\b0\34"
    "\b3\0c\1c\39\4a\aa\d8\4e\4f\ca\9c\5b\f3\6f\2e\68"
    "\ee\82\8f\74\6f\63\a5\78\14\78\c8\84\08\02\c7\8c"
    "\fa\ff\be\90\eb\6c\50\a4\f7\a3\f9\be\f2\78\71\c6")

  ;; Offset 256..287: FIPS 180-4 SHA-256 initial hash values H0..H7 (u32 LE).
  (data (i32.const 256)
    "\67\e6\09\6a\85\ae\67\bb\72\f3\6e\3c\3a\f5\4f\a5"
    "\7f\52\0e\51\8c\68\05\9b\ab\d9\83\1f\19\cd\e0\5b")

  ;; SIMD128 constants.
  (global $v_ipad v128 (v128.const i8x16 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36 0x36))
  (global $v_opad v128 (v128.const i8x16 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c 0x5c))

  ;; Byte-swap 32-bit integer (big-endian <-> little-endian).
  (func $bswap32 (param $x i32) (result i32)
    (i32.or
      (i32.or
        (i32.shl (local.get $x) (i32.const 24))
        (i32.and (i32.shl (local.get $x) (i32.const 8)) (i32.const 0x00ff0000)))
      (i32.or
        (i32.and (i32.shr_u (local.get $x) (i32.const 8)) (i32.const 0x0000ff00))
        (i32.shr_u (local.get $x) (i32.const 24)))))

  (func $load_be32 (param $ptr i32) (result i32)
    (call $bswap32 (i32.load align=1 (local.get $ptr))))

  (func $store_be32 (param $ptr i32) (param $val i32)
    (i32.store align=1 (local.get $ptr) (call $bswap32 (local.get $val))))

  ;; Initialize streaming SHA-256 state at offset 768.
  (func $sha256_init
    (v128.store align=1 (i32.const 768) (v128.load align=1 (i32.const 256)))
    (v128.store align=1 (i32.const 784) (v128.load align=1 (i32.const 272)))
    (i64.store align=1 (i32.const 800) (i64.const 0))
    (i32.store align=1 (i32.const 808) (i32.const 0)))

  ;; Compress one 64-byte block at $blk into state at offset 768.
  (func $sha256_compress (param $blk i32)
    (local $i i32)
    (local $a i32) (local $b i32) (local $c i32) (local $d i32)
    (local $e i32) (local $f i32) (local $g i32) (local $h i32)
    (local $w i32) (local $w15 i32) (local $w2 i32)
    (local $s0 i32) (local $s1 i32)
    (local $t1 i32) (local $t2 i32)
    (local $ch i32) (local $maj i32)
    (local $off i32)

    ;; Load first 16 words big-endian into W[0..15] at offset 288.
    (local.set $i (i32.const 0))
    (loop $ld
      (i32.store align=4
        (i32.add (i32.const 288) (i32.shl (local.get $i) (i32.const 2)))
        (call $load_be32 (i32.add (local.get $blk) (i32.shl (local.get $i) (i32.const 2)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $ld (i32.lt_u (local.get $i) (i32.const 16))))

    ;; Extend message schedule W[16..63].
    (local.set $i (i32.const 16))
    (loop $ext
      (local.set $off (i32.add (i32.const 288) (i32.shl (local.get $i) (i32.const 2))))
      (local.set $w15 (i32.load align=4 (i32.sub (local.get $off) (i32.const 60))))
      (local.set $w2 (i32.load align=4 (i32.sub (local.get $off) (i32.const 8))))
      (local.set $s0
        (i32.xor
          (i32.xor (i32.rotr (local.get $w15) (i32.const 7)) (i32.rotr (local.get $w15) (i32.const 18)))
          (i32.shr_u (local.get $w15) (i32.const 3))))
      (local.set $s1
        (i32.xor
          (i32.xor (i32.rotr (local.get $w2) (i32.const 17)) (i32.rotr (local.get $w2) (i32.const 19)))
          (i32.shr_u (local.get $w2) (i32.const 10))))
      (local.set $w
        (i32.add
          (i32.add (i32.load align=4 (i32.sub (local.get $off) (i32.const 64))) (local.get $s0))
          (i32.add (i32.load align=4 (i32.sub (local.get $off) (i32.const 28))) (local.get $s1))))
      (i32.store align=4 (local.get $off) (local.get $w))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $ext (i32.lt_u (local.get $i) (i32.const 64))))

    ;; Initialize working variables from state at 768.
    (local.set $a (i32.load align=4 (i32.const 768)))
    (local.set $b (i32.load align=4 (i32.const 772)))
    (local.set $c (i32.load align=4 (i32.const 776)))
    (local.set $d (i32.load align=4 (i32.const 780)))
    (local.set $e (i32.load align=4 (i32.const 784)))
    (local.set $f (i32.load align=4 (i32.const 788)))
    (local.set $g (i32.load align=4 (i32.const 792)))
    (local.set $h (i32.load align=4 (i32.const 796)))

    ;; 64 compression rounds.
    (local.set $i (i32.const 0))
    (loop $rnd
      (local.set $off (i32.shl (local.get $i) (i32.const 2)))
      (local.set $s1
        (i32.xor
          (i32.xor (i32.rotr (local.get $e) (i32.const 6)) (i32.rotr (local.get $e) (i32.const 11)))
          (i32.rotr (local.get $e) (i32.const 25))))
      (local.set $ch
        (i32.xor
          (i32.and (local.get $e) (local.get $f))
          (i32.and (i32.xor (local.get $e) (i32.const -1)) (local.get $g))))
      (local.set $t1
        (i32.add
          (i32.add (local.get $h) (local.get $s1))
          (i32.add
            (local.get $ch)
            (i32.add
              (i32.load align=4 offset=0 (local.get $off))
              (i32.load align=4 offset=288 (local.get $off))))))
      (local.set $s0
        (i32.xor
          (i32.xor (i32.rotr (local.get $a) (i32.const 2)) (i32.rotr (local.get $a) (i32.const 13)))
          (i32.rotr (local.get $a) (i32.const 22))))
      (local.set $maj
        (i32.xor
          (i32.xor (i32.and (local.get $a) (local.get $b)) (i32.and (local.get $a) (local.get $c)))
          (i32.and (local.get $b) (local.get $c))))
      (local.set $t2 (i32.add (local.get $s0) (local.get $maj)))

      (local.set $h (local.get $g))
      (local.set $g (local.get $f))
      (local.set $f (local.get $e))
      (local.set $e (i32.add (local.get $d) (local.get $t1)))
      (local.set $d (local.get $c))
      (local.set $c (local.get $b))
      (local.set $b (local.get $a))
      (local.set $a (i32.add (local.get $t1) (local.get $t2)))

      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $rnd (i32.lt_u (local.get $i) (i32.const 64))))

    ;; Add compressed chunk to state.
    (i32.store align=4 (i32.const 768) (i32.add (i32.load align=4 (i32.const 768)) (local.get $a)))
    (i32.store align=4 (i32.const 772) (i32.add (i32.load align=4 (i32.const 772)) (local.get $b)))
    (i32.store align=4 (i32.const 776) (i32.add (i32.load align=4 (i32.const 776)) (local.get $c)))
    (i32.store align=4 (i32.const 780) (i32.add (i32.load align=4 (i32.const 780)) (local.get $d)))
    (i32.store align=4 (i32.const 784) (i32.add (i32.load align=4 (i32.const 784)) (local.get $e)))
    (i32.store align=4 (i32.const 788) (i32.add (i32.load align=4 (i32.const 788)) (local.get $f)))
    (i32.store align=4 (i32.const 792) (i32.add (i32.load align=4 (i32.const 792)) (local.get $g)))
    (i32.store align=4 (i32.const 796) (i32.add (i32.load align=4 (i32.const 796)) (local.get $h))))

  ;; Feed in_ptr[0..in_len) into streaming SHA-256 state.
  (func $sha256_update (param $in_ptr i32) (param $in_len i32)
    (local $buf_len i32)
    (local $pos i32)
    (local $rem i32)
    (local $take i32)

    (if (i32.le_s (local.get $in_len) (i32.const 0)) (then (return)))

    (i64.store align=1 (i32.const 800)
      (i64.add (i64.load align=1 (i32.const 800)) (i64.extend_i32_u (local.get $in_len))))
    (local.set $buf_len (i32.load align=1 (i32.const 808)))

    (if (local.get $buf_len)
      (then
        (local.set $take (i32.sub (i32.const 64) (local.get $buf_len)))
        (if (i32.lt_u (local.get $in_len) (local.get $take))
          (then
            (memory.copy
              (i32.add (i32.const 544) (local.get $buf_len))
              (local.get $in_ptr)
              (local.get $in_len))
            (i32.store align=1 (i32.const 808) (i32.add (local.get $buf_len) (local.get $in_len)))
            (return)))
        (memory.copy
          (i32.add (i32.const 544) (local.get $buf_len))
          (local.get $in_ptr)
          (local.get $take))
        (call $sha256_compress (i32.const 544))
        (local.set $pos (local.get $take))
        (local.set $buf_len (i32.const 0))))

    (block $blk_done
      (loop $blk_lp
        (local.set $rem (i32.sub (local.get $in_len) (local.get $pos)))
        (br_if $blk_done (i32.lt_u (local.get $rem) (i32.const 64)))
        (call $sha256_compress (i32.add (local.get $in_ptr) (local.get $pos)))
        (local.set $pos (i32.add (local.get $pos) (i32.const 64)))
        (br $blk_lp)))

    (local.set $rem (i32.sub (local.get $in_len) (local.get $pos)))
    (if (local.get $rem)
      (then
        (memory.copy (i32.const 544) (i32.add (local.get $in_ptr) (local.get $pos)) (local.get $rem))))
    (i32.store align=1 (i32.const 808) (local.get $rem)))

  ;; Finalize SHA-256 digest and write 32 big-endian bytes to out_ptr.
  (func $sha256_final (param $out_ptr i32)
    (local $buf_len i32)
    (local $bit_len i64)
    (local $hi i32)
    (local $lo i32)
    (local $i i32)

    (local.set $buf_len (i32.load align=1 (i32.const 808)))
    (local.set $bit_len (i64.shl (i64.load align=1 (i32.const 800)) (i64.const 3)))
    (local.set $hi (i32.wrap_i64 (i64.shr_u (local.get $bit_len) (i64.const 32))))
    (local.set $lo (i32.wrap_i64 (local.get $bit_len)))

    (i32.store8 (i32.add (i32.const 544) (local.get $buf_len)) (i32.const 0x80))
    (local.set $buf_len (i32.add (local.get $buf_len) (i32.const 1)))

    (if (i32.gt_u (local.get $buf_len) (i32.const 56))
      (then
        (memory.fill (i32.add (i32.const 544) (local.get $buf_len)) (i32.const 0)
          (i32.sub (i32.const 64) (local.get $buf_len)))
        (call $sha256_compress (i32.const 544))
        (memory.fill (i32.const 544) (i32.const 0) (i32.const 56)))
      (else
        (memory.fill (i32.add (i32.const 544) (local.get $buf_len)) (i32.const 0)
          (i32.sub (i32.const 56) (local.get $buf_len)))))

    (call $store_be32 (i32.const 600) (local.get $hi))
    (call $store_be32 (i32.const 604) (local.get $lo))
    (call $sha256_compress (i32.const 544))

    (local.set $i (i32.const 0))
    (loop $wr
      (call $store_be32
        (i32.add (local.get $out_ptr) (i32.shl (local.get $i) (i32.const 2)))
        (i32.load align=4 offset=768 (i32.shl (local.get $i) (i32.const 2))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $wr (i32.lt_u (local.get $i) (i32.const 8)))))

  ;; Exported hmac_sha256(key_ptr, key_len, msg_ptr, msg_len, out_ptr) -> i32.
  ;; Returns 32 on success, or -1 if key_len < 0 or msg_len < 0.
  (func (export "hmac_sha256")
    (param $key_ptr i32) (param $key_len i32)
    (param $msg_ptr i32) (param $msg_len i32)
    (param $out_ptr i32)
    (result i32)
    (local $vi v128)
    (local $vo v128)

    (if (i32.or (i32.lt_s (local.get $key_len) (i32.const 0))
                (i32.lt_s (local.get $msg_len) (i32.const 0)))
      (then (return (i32.const -1))))

    ;; Zero 64-byte key block at 608..671.
    (memory.fill (i32.const 608) (i32.const 0) (i32.const 64))

    (if (i32.gt_u (local.get $key_len) (i32.const 64))
      (then
        (call $sha256_init)
        (call $sha256_update (local.get $key_ptr) (local.get $key_len))
        (call $sha256_final (i32.const 608)))
      (else
        (if (i32.gt_u (local.get $key_len) (i32.const 0))
          (then
            (memory.copy (i32.const 608) (local.get $key_ptr) (local.get $key_len))))))

    ;; Inner hash: SHA256((key ^ ipad) || msg) using 4 x v128.xor.
    (local.set $vi (global.get $v_ipad))
    (v128.store align=1 (i32.const 672) (v128.xor (v128.load align=1 (i32.const 608)) (local.get $vi)))
    (v128.store align=1 (i32.const 688) (v128.xor (v128.load align=1 (i32.const 624)) (local.get $vi)))
    (v128.store align=1 (i32.const 704) (v128.xor (v128.load align=1 (i32.const 640)) (local.get $vi)))
    (v128.store align=1 (i32.const 720) (v128.xor (v128.load align=1 (i32.const 656)) (local.get $vi)))

    (call $sha256_init)
    (call $sha256_update (i32.const 672) (i32.const 64))
    (call $sha256_update (local.get $msg_ptr) (local.get $msg_len))
    (call $sha256_final (i32.const 736))

    ;; Outer hash: SHA256((key ^ opad) || inner_hash) using 4 x v128.xor.
    (local.set $vo (global.get $v_opad))
    (v128.store align=1 (i32.const 672) (v128.xor (v128.load align=1 (i32.const 608)) (local.get $vo)))
    (v128.store align=1 (i32.const 688) (v128.xor (v128.load align=1 (i32.const 624)) (local.get $vo)))
    (v128.store align=1 (i32.const 704) (v128.xor (v128.load align=1 (i32.const 640)) (local.get $vo)))
    (v128.store align=1 (i32.const 720) (v128.xor (v128.load align=1 (i32.const 656)) (local.get $vo)))

    (call $sha256_init)
    (call $sha256_update (i32.const 672) (i32.const 64))
    (call $sha256_update (i32.const 736) (i32.const 32))
    (call $sha256_final (local.get $out_ptr))

    (i32.const 32))
)
