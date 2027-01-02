;; dm_ws_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 RFC 6455
;; WebSocket frame XOR mask/unmask and header parser.
;;
;; Exports:
;;   memory
;;   ws_unmask(ptr, len, mask_le)
;;     In-place RFC 6455 payload XOR mask/unmask using v128 SIMD128.
;;     mask_le is the 4-byte masking key in little-endian i32 order:
;;       b0 | (b1 << 8) | (b2 << 16) | (b3 << 24).
;;   ws_parse_header(ptr, len, out_ptr) -> header_bytes_or_0_need_more_or_neg1_err
;;     Parses an RFC 6455 WebSocket frame header from ptr[0..len).
;;     Returns:
;;       > 0 : total header byte length (2..14)
;;         0 : need more bytes
;;        -1 : protocol error (RSV bits set, reserved opcode, fragmented or
;;             oversized control frame, or 64-bit length MSB set)
;;     Writes 24-byte little-endian struct to out_ptr on success:
;;       offset  0 (i32): flags (bit 0 = FIN, bit 1 = MASK, bits 8..11 = opcode)
;;       offset  4 (i32): opcode (0..15)
;;       offset  8 (i64): payload_len
;;       offset 16 (i32): mask_le (0 if MASK == 0)
;;       offset 20 (i32): header_len

(module
  (memory (export "memory") 4)

  ;; In-place RFC 6455 XOR unmask/mask (32 B/iter unrolled SIMD128 + 16 B + 4 B + tail).
  (func (export "ws_unmask")
    (param $ptr i32) (param $len i32) (param $mask_le i32)
    (local $i i32)
    (local $rem i32)
    (local $vmask v128)
    (local $w0 v128)
    (local $w1 v128)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return)))

    (local.set $vmask (i32x4.splat (local.get $mask_le)))

    ;; 32-byte unrolled SIMD128 loop.
    (block $u32_done
      (loop $u32
        (local.set $rem (i32.sub (local.get $len) (local.get $i)))
        (br_if $u32_done (i32.lt_u (local.get $rem) (i32.const 32)))
        (local.set $w0 (v128.load align=1 (i32.add (local.get $ptr) (local.get $i))))
        (local.set $w1 (v128.load offset=16 align=1 (i32.add (local.get $ptr) (local.get $i))))
        (v128.store align=1 (i32.add (local.get $ptr) (local.get $i))
          (v128.xor (local.get $w0) (local.get $vmask)))
        (v128.store offset=16 align=1 (i32.add (local.get $ptr) (local.get $i))
          (v128.xor (local.get $w1) (local.get $vmask)))
        (local.set $i (i32.add (local.get $i) (i32.const 32)))
        (br $u32)))

    ;; Optional 16-byte SIMD128 chunk.
    (if (i32.ge_u (i32.sub (local.get $len) (local.get $i)) (i32.const 16))
      (then
        (v128.store align=1 (i32.add (local.get $ptr) (local.get $i))
          (v128.xor
            (v128.load align=1 (i32.add (local.get $ptr) (local.get $i)))
            (local.get $vmask)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))))

    ;; 4-byte scalar loop.
    (block $w4_done
      (loop $w4
        (br_if $w4_done (i32.lt_u (i32.sub (local.get $len) (local.get $i)) (i32.const 4)))
        (i32.store align=1 (i32.add (local.get $ptr) (local.get $i))
          (i32.xor
            (i32.load align=1 (i32.add (local.get $ptr) (local.get $i)))
            (local.get $mask_le)))
        (local.set $i (i32.add (local.get $i) (i32.const 4)))
        (br $w4)))

    ;; 0..3 byte tail.
    (block $tail_done
      (loop $tail
        (br_if $tail_done (i32.ge_u (local.get $i) (local.get $len)))
        (i32.store8 (i32.add (local.get $ptr) (local.get $i))
          (i32.xor
            (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))
            (i32.shr_u (local.get $mask_le) (i32.shl (i32.and (local.get $i) (i32.const 3)) (i32.const 3)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $tail))))

  ;; Parse RFC 6455 WebSocket frame header.
  (func (export "ws_parse_header")
    (param $ptr i32) (param $len i32) (param $out_ptr i32)
    (result i32)
    (local $b0 i32)
    (local $b1 i32)
    (local $fin i32)
    (local $opcode i32)
    (local $masked i32)
    (local $len7 i32)
    (local $hdr_len i32)
    (local $payload_len i64)
    (local $mask_off i32)
    (local $mask_le i32)
    (local $flags i32)

    (if (i32.lt_s (local.get $len) (i32.const 2))
      (then (return (i32.const 0))))

    (local.set $b0 (i32.load8_u (local.get $ptr)))
    (local.set $b1 (i32.load8_u offset=1 (local.get $ptr)))

    ;; RSV1 | RSV2 | RSV3 must be 0 without negotiated extensions.
    (if (i32.and (local.get $b0) (i32.const 0x70))
      (then (return (i32.const -1))))

    (local.set $fin (i32.shr_u (local.get $b0) (i32.const 7)))
    (local.set $opcode (i32.and (local.get $b0) (i32.const 0x0f)))
    (local.set $masked (i32.shr_u (local.get $b1) (i32.const 7)))
    (local.set $len7 (i32.and (local.get $b1) (i32.const 0x7f)))

    ;; Reject reserved opcodes 3..7 and 11..15.
    (if (i32.and (i32.ge_u (local.get $opcode) (i32.const 3))
                 (i32.le_u (local.get $opcode) (i32.const 7)))
      (then (return (i32.const -1))))
    (if (i32.ge_u (local.get $opcode) (i32.const 11))
      (then (return (i32.const -1))))

    ;; Control frames (opcode >= 8) must have FIN=1 and payload_len <= 125.
    (if (i32.ge_u (local.get $opcode) (i32.const 8))
      (then
        (if (i32.or (i32.eqz (local.get $fin)) (i32.gt_u (local.get $len7) (i32.const 125)))
          (then (return (i32.const -1))))))

    ;; Compute header length and decode payload length (network big-endian order).
    (if (i32.le_u (local.get $len7) (i32.const 125))
      (then
        (local.set $payload_len (i64.extend_i32_u (local.get $len7)))
        (local.set $mask_off (i32.const 2)))
      (else
        (if (i32.eq (local.get $len7) (i32.const 126))
          (then
            (if (i32.lt_u (local.get $len) (i32.const 4))
              (then (return (i32.const 0))))
            (local.set $payload_len
              (i64.extend_i32_u
                (i32.or
                  (i32.shl (i32.load8_u offset=2 (local.get $ptr)) (i32.const 8))
                  (i32.load8_u offset=3 (local.get $ptr)))))
            (local.set $mask_off (i32.const 4)))
          (else ;; len7 == 127 (64-bit big-endian length)
            (if (i32.lt_u (local.get $len) (i32.const 10))
              (then (return (i32.const 0))))
            ;; RFC 6455: most significant bit of 64-bit payload length must be 0.
            (if (i32.and (i32.load8_u offset=2 (local.get $ptr)) (i32.const 0x80))
              (then (return (i32.const -1))))
            (local.set $payload_len
              (i64.or
                (i64.or
                  (i64.shl (i64.extend_i32_u (i32.load8_u offset=2 (local.get $ptr))) (i64.const 56))
                  (i64.shl (i64.extend_i32_u (i32.load8_u offset=3 (local.get $ptr))) (i64.const 48)))
                (i64.or
                  (i64.shl (i64.extend_i32_u (i32.load8_u offset=4 (local.get $ptr))) (i64.const 40))
                  (i64.shl (i64.extend_i32_u (i32.load8_u offset=5 (local.get $ptr))) (i64.const 32)))))
            (local.set $payload_len
              (i64.or
                (local.get $payload_len)
                (i64.or
                  (i64.or
                    (i64.shl (i64.extend_i32_u (i32.load8_u offset=6 (local.get $ptr))) (i64.const 24))
                    (i64.shl (i64.extend_i32_u (i32.load8_u offset=7 (local.get $ptr))) (i64.const 16)))
                  (i64.or
                    (i64.shl (i64.extend_i32_u (i32.load8_u offset=8 (local.get $ptr))) (i64.const 8))
                    (i64.extend_i32_u (i32.load8_u offset=9 (local.get $ptr)))))))
            (local.set $mask_off (i32.const 10))))))

    (if (local.get $masked)
      (then
        (local.set $hdr_len (i32.add (local.get $mask_off) (i32.const 4)))
        (if (i32.lt_u (local.get $len) (local.get $hdr_len))
          (then (return (i32.const 0))))
        (local.set $mask_le (i32.load align=1 (i32.add (local.get $ptr) (local.get $mask_off)))))
      (else
        (local.set $hdr_len (local.get $mask_off))
        (local.set $mask_le (i32.const 0))))

    (local.set $flags
      (i32.or
        (i32.or (local.get $fin) (i32.shl (local.get $masked) (i32.const 1)))
        (i32.shl (local.get $opcode) (i32.const 8))))

    (i32.store align=1 (local.get $out_ptr) (local.get $flags))
    (i32.store align=1 offset=4 (local.get $out_ptr) (local.get $opcode))
    (i64.store align=1 offset=8 (local.get $out_ptr) (local.get $payload_len))
    (i32.store align=1 offset=16 (local.get $out_ptr) (local.get $mask_le))
    (i32.store align=1 offset=20 (local.get $out_ptr) (local.get $hdr_len))

    (local.get $hdr_len))
)
