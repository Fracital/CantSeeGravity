;; dm_varint_simd.wat - Pure hand-written WAT + WebAssembly SIMD128 protobuf3
;; unsigned LEB128 varint codec and ConnectRPC envelope header reader.
;;
;; Exports:
;;   memory
;;   varint_decode(ptr, len, out_val_ptr) -> consumed_or_0_need_more_or_neg1_err
;;     Decodes an unsigned 64-bit LEB128 varint from ptr[0..len).
;;     Uses v128 + i8x16.bitmask when len >= 16 to find the terminating byte
;;     in one SIMD instruction.
;;     Writes 8-byte little-endian i64 to out_val_ptr on success.
;;     Returns:
;;       1..10 : bytes consumed
;;           0 : need more bytes (truncated before MSB cleared)
;;          -1 : overflow (> 10 bytes or 10th byte > 0x01)
;;   varint_encode(val, out_ptr, out_cap) -> bytes_written_or_neg1_err
;;     Encodes i64 val as unsigned LEB128 varint into out_ptr[0..out_cap).
;;     Returns 1..10 on success, -1 if out_cap is insufficient.
;;   connect_frame_peek(ptr, len, out_ptr) -> total_frame_bytes_or_0_need_more_or_neg1_err
;;     Reads a 5-byte ConnectRPC envelope header (1-byte flags + 4-byte BE u32 len).
;;     Writes 12-byte little-endian struct to out_ptr when len >= 5 and valid:
;;       offset 0 (i32): flags (bit 0 = compressed, bit 1 = end-of-stream)
;;       offset 4 (i32): payload_len (u32 LE)
;;       offset 8 (i32): complete (1 if len >= 5 + payload_len, else 0)
;;     Returns:
;;       >= 5 : total frame bytes (5 + payload_len)
;;          0 : need more bytes (len < 5)
;;         -1 : invalid flags (reserved bits 0xfc set) or length overflow (> 0x7ffffffa)

(module
  (memory (export "memory") 4)

  ;; Decode unsigned 64-bit LEB128 varint.
  (func (export "varint_decode")
    (param $ptr i32) (param $len i32) (param $out_val_ptr i32)
    (result i32)
    (local $v v128)
    (local $cont_mask i32)
    (local $term_mask i32)
    (local $term_idx i32)
    (local $i i32)
    (local $b i32)
    (local $shift i64)
    (local $val i64)
    (local $count i32)

    (if (i32.le_s (local.get $len) (i32.const 0))
      (then (return (i32.const 0))))

    ;; SIMD128 fast path: scan 16 bytes at once for the first byte with bit 7 == 0.
    (if (i32.ge_u (local.get $len) (i32.const 16))
      (then
        (local.set $v (v128.load align=1 (local.get $ptr)))
        (local.set $cont_mask (i8x16.bitmask (local.get $v)))
        (local.set $term_mask (i32.xor (local.get $cont_mask) (i32.const 0xffff)))
        (if (i32.eqz (local.get $term_mask))
          (then (return (i32.const -1))))
        (local.set $term_idx (i32.ctz (local.get $term_mask)))
        (if (i32.ge_u (local.get $term_idx) (i32.const 10))
          (then (return (i32.const -1))))
        (local.set $count (i32.add (local.get $term_idx) (i32.const 1)))
        ;; 10th byte may only carry bit 0 (64th bit of u64).
        (if (i32.and
              (i32.eq (local.get $count) (i32.const 10))
              (i32.gt_u (i32.load8_u offset=9 (local.get $ptr)) (i32.const 1)))
          (then (return (i32.const -1))))
        (local.set $val (i64.const 0))
        (local.set $shift (i64.const 0))
        (local.set $i (i32.const 0))
        (block $simd_done
          (loop $simd_lp
            (br_if $simd_done (i32.ge_u (local.get $i) (local.get $count)))
            (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
            (local.set $val
              (i64.or (local.get $val)
                (i64.shl
                  (i64.extend_i32_u (i32.and (local.get $b) (i32.const 0x7f)))
                  (local.get $shift))))
            (local.set $shift (i64.add (local.get $shift) (i64.const 7)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $simd_lp)))
        (i64.store align=1 (local.get $out_val_ptr) (local.get $val))
        (return (local.get $count))))

    ;; Scalar path for len < 16.
    (local.set $val (i64.const 0))
    (local.set $shift (i64.const 0))
    (local.set $i (i32.const 0))
    (block $sc_done
      (loop $sc_lp
        (if (i32.ge_u (local.get $i) (local.get $len))
          (then (return (i32.const 0))))
        (if (i32.ge_u (local.get $i) (i32.const 10))
          (then (return (i32.const -1))))
        (local.set $b (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
        (if (i32.and (i32.eq (local.get $i) (i32.const 9)) (i32.gt_u (local.get $b) (i32.const 1)))
          (then (return (i32.const -1))))
        (local.set $val
          (i64.or (local.get $val)
            (i64.shl
              (i64.extend_i32_u (i32.and (local.get $b) (i32.const 0x7f)))
              (local.get $shift))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (if (i32.eqz (i32.and (local.get $b) (i32.const 0x80)))
          (then
            (i64.store align=1 (local.get $out_val_ptr) (local.get $val))
            (return (local.get $i))))
        (local.set $shift (i64.add (local.get $shift) (i64.const 7)))
        (br $sc_lp)))

    (i32.const 0))

  ;; Encode unsigned 64-bit LEB128 varint.
  (func (export "varint_encode")
    (param $val i64) (param $out_ptr i32) (param $out_cap i32)
    (result i32)
    (local $i i32)
    (local $byte i32)

    (if (i32.le_s (local.get $out_cap) (i32.const 0))
      (then (return (i32.const -1))))

    (local.set $i (i32.const 0))
    (block $done
      (loop $lp
        (if (i32.ge_u (local.get $i) (local.get $out_cap))
          (then (return (i32.const -1))))
        (local.set $byte (i32.and (i32.wrap_i64 (local.get $val)) (i32.const 0x7f)))
        (local.set $val (i64.shr_u (local.get $val) (i64.const 7)))
        (if (i64.ne (local.get $val) (i64.const 0))
          (then
            (i32.store8
              (i32.add (local.get $out_ptr) (local.get $i))
              (i32.or (local.get $byte) (i32.const 0x80)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $lp))
          (else
            (i32.store8
              (i32.add (local.get $out_ptr) (local.get $i))
              (local.get $byte))
            (return (i32.add (local.get $i) (i32.const 1)))))))

    (i32.const -1))

  ;; Peek a 5-byte ConnectRPC envelope header (1-byte flags + 4-byte BE u32 len).
  (func (export "connect_frame_peek")
    (param $ptr i32) (param $len i32) (param $out_ptr i32)
    (result i32)
    (local $flags i32)
    (local $payload_len i32)
    (local $total i32)
    (local $complete i32)

    (if (i32.lt_s (local.get $len) (i32.const 5))
      (then (return (i32.const 0))))

    (local.set $flags (i32.load8_u (local.get $ptr)))
    ;; Reject reserved flag bits (only bit 0 compressed and bit 1 end-of-stream are valid).
    (if (i32.and (local.get $flags) (i32.const 0xfc))
      (then (return (i32.const -1))))

    (local.set $payload_len
      (i32.or
        (i32.or
          (i32.shl (i32.load8_u offset=1 (local.get $ptr)) (i32.const 24))
          (i32.shl (i32.load8_u offset=2 (local.get $ptr)) (i32.const 16)))
        (i32.or
          (i32.shl (i32.load8_u offset=3 (local.get $ptr)) (i32.const 8))
          (i32.load8_u offset=4 (local.get $ptr)))))

    ;; Guard signed 32-bit return value against overflow.
    (if (i32.gt_u (local.get $payload_len) (i32.const 0x7ffffffa))
      (then (return (i32.const -1))))

    (local.set $total (i32.add (local.get $payload_len) (i32.const 5)))
    (local.set $complete (i32.ge_u (local.get $len) (local.get $total)))

    (i32.store align=1 (local.get $out_ptr) (local.get $flags))
    (i32.store offset=4 align=1 (local.get $out_ptr) (local.get $payload_len))
    (i32.store offset=8 align=1 (local.get $out_ptr) (local.get $complete))

    (local.get $total))
)
