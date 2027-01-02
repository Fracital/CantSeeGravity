/* Hand-crafted x86_64 GAS assembly kernels for CantSeeGravity.
 * SysV AMD64 ABI, non-executable stack, CPUID runtime dispatch with scalar
 * x86_64 fallbacks for every SIMD/SHA-NI path.
 */

#if defined(__x86_64__)

.equ CSG_ASM_CAP_AVX2,  1
.equ CSG_ASM_CAP_SHANI, 2
.equ CSG_ASM_CAP_SSE42, 4
.equ CSG_ASM_CAP_AESNI, 8
.equ CSG_CAPS_INIT_BIT, 0x80000000

.section .bss
.p2align 2
csg_asm_caps_cached:
  .space 4

.section .rodata
.p2align 4
csg_sha256_shuf_mask:
  .byte 0x03, 0x02, 0x01, 0x00, 0x07, 0x06, 0x05, 0x04
  .byte 0x0b, 0x0a, 0x09, 0x08, 0x0f, 0x0e, 0x0d, 0x0c

.p2align 4
csg_sha256_k:
  .long 0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5
  .long 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5
  .long 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3
  .long 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174
  .long 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc
  .long 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da
  .long 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7
  .long 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967
  .long 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13
  .long 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85
  .long 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3
  .long 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070
  .long 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5
  .long 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3
  .long 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208
  .long 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2

.p2align 5
csg_hex_lut:
  .ascii "0123456789abcdef"
  .ascii "0123456789abcdef"

.p2align 4
csg_hex_dec_lut:
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff

.p2align 4
csg_b64_enc_lut:
  .ascii "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

.p2align 4
csg_b64_dec_lut:
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x3e, 0xff, 0xff, 0xff, 0x3f
  .byte 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0xff, 0xff, 0xff, 0xfe, 0xff, 0xff
  .byte 0xff, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e
  .byte 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28
  .byte 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x32, 0x33, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff
  .byte 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff

.p2align 4
csg_chacha_sigma:
  .long 0x61707865, 0x3320646e, 0x79622d32, 0x6b206574

.p2align 4
csg_chacha_one:
  .long 1, 0, 0, 0

.p2align 4
csg_aes_sbox:
  .byte 0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76
  .byte 0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0
  .byte 0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15
  .byte 0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75
  .byte 0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84
  .byte 0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf
  .byte 0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8
  .byte 0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2
  .byte 0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73
  .byte 0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb
  .byte 0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79
  .byte 0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08
  .byte 0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a
  .byte 0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e
  .byte 0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf
  .byte 0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16

.p2align 4
csg_aes_rcon:
  .byte 0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36

.text

/* --------------------------------------------------------------------------
 * uint32_t csg_asm_caps(void)
 * Probes CPUID leaves 0, 1, 7 and XGETBV(0). Caches result with bit 31 set.
 * -------------------------------------------------------------------------- */
.globl csg_asm_caps
.type csg_asm_caps, @function
csg_asm_caps:
  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jz .Lcaps_probe
  andl $(~CSG_CAPS_INIT_BIT), %eax
  ret

.Lcaps_probe:
  pushq %rbx
  pushq %r12
  pushq %r13

  xorl %r12d, %r12d           /* result bitmask */
  xorl %eax, %eax
  cpuid
  movl %eax, %r13d            /* max basic leaf */
  cmpl $1, %r13d
  jl .Lcaps_store

  movl $1, %eax
  xorl %ecx, %ecx
  cpuid
  /* Save ECX (feature flags) in %r8d. */
  movl %ecx, %r8d

  /* SSE4.2: leaf 1 ECX bit 20 */
  btl $20, %r8d
  jnc .Lcaps_no_sse42
  orl $CSG_ASM_CAP_SSE42, %r12d
.Lcaps_no_sse42:

  /* AES-NI: leaf 1 ECX bit 25 */
  btl $25, %r8d
  jnc .Lcaps_no_aesni
  orl $CSG_ASM_CAP_AESNI, %r12d
.Lcaps_no_aesni:

  /* Check OSXSAVE (bit 27) and AVX (bit 28) + XCR0 bits 1:2 (XMM/YMM) */
  xorl %r9d, %r9d             /* r9d = 1 if OS AVX enabled */
  movl %r8d, %eax
  andl $((1 << 27) | (1 << 28)), %eax
  cmpl $((1 << 27) | (1 << 28)), %eax
  jne .Lcaps_leaf7
  xorl %ecx, %ecx
  xgetbv
  andl $6, %eax
  cmpl $6, %eax
  jne .Lcaps_leaf7
  movl $1, %r9d

.Lcaps_leaf7:
  cmpl $7, %r13d
  jl .Lcaps_store

  movl $7, %eax
  xorl %ecx, %ecx
  cpuid
  /* AVX2: leaf 7 subleaf 0 EBX bit 5 (requires OS AVX). */
  testl %r9d, %r9d
  jz .Lcaps_no_avx2
  btl $5, %ebx
  jnc .Lcaps_no_avx2
  orl $CSG_ASM_CAP_AVX2, %r12d
.Lcaps_no_avx2:

  /* SHA-NI: leaf 7 subleaf 0 EBX bit 29 + SSSE3 (ECX bit 9) + SSE4.1 (ECX bit 19). */
  btl $29, %ebx
  jnc .Lcaps_store
  movl %r8d, %eax
  andl $((1 << 9) | (1 << 19)), %eax
  cmpl $((1 << 9) | (1 << 19)), %eax
  jne .Lcaps_store
  orl $CSG_ASM_CAP_SHANI, %r12d

.Lcaps_store:
  movl %r12d, %eax
  orl $CSG_CAPS_INIT_BIT, %r12d
  movl %r12d, csg_asm_caps_cached(%rip)
  popq %r13
  popq %r12
  popq %rbx
  ret
.size csg_asm_caps, .-csg_asm_caps

/* --------------------------------------------------------------------------
 * void csg_asm_sha256_block(uint32_t state[8], const uint8_t *blocks, size_t nblocks)
 * rdi = state, rsi = blocks, rdx = nblocks
 * -------------------------------------------------------------------------- */
.globl csg_asm_sha256_block
.type csg_asm_sha256_block, @function
csg_asm_sha256_block:
  testq %rdx, %rdx
  jz .Lsha_done

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lsha_dispatch
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lsha_dispatch:
  testl $CSG_ASM_CAP_SHANI, %eax
  jnz .Lsha256_shani
  jmp .Lsha256_scalar

.Lsha_done:
  ret

.Lsha256_shani:
  /* Load state[0..7] into Intel SHA-NI layout:
   *   xmm1 (STATE0) = {A, B, E, F}
   *   xmm2 (STATE1) = {C, D, G, H}
   */
  movdqu 0(%rdi), %xmm5             /* {D, C, B, A} */
  movdqu 16(%rdi), %xmm2            /* {H, G, F, E} */
  pshufd $0xb1, %xmm5, %xmm5        /* {C, D, A, B} */
  pshufd $0x1b, %xmm2, %xmm2        /* {E, F, G, H} */
  movdqa %xmm5, %xmm1
  palignr $8, %xmm2, %xmm1          /* {A, B, E, F} */
  pblendw $0xf0, %xmm5, %xmm2       /* {C, D, G, H} */

  movdqa csg_sha256_shuf_mask(%rip), %xmm9
  leaq csg_sha256_k(%rip), %rcx

.Lsha_ni_loop:
  movdqa %xmm1, %xmm7               /* ABEF_SAVE */
  movdqa %xmm2, %xmm8               /* CDGH_SAVE */

  /* Rounds 0-3 */
  movdqu 0(%rsi), %xmm3
  pshufb %xmm9, %xmm3
  movdqa %xmm3, %xmm0
  paddd 0(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1

  /* Rounds 4-7 */
  movdqu 16(%rsi), %xmm4
  pshufb %xmm9, %xmm4
  movdqa %xmm4, %xmm0
  paddd 16(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm4, %xmm3

  /* Rounds 8-11 */
  movdqu 32(%rsi), %xmm5
  pshufb %xmm9, %xmm5
  movdqa %xmm5, %xmm0
  paddd 32(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm5, %xmm4

  /* Rounds 12-15 */
  movdqu 48(%rsi), %xmm6
  pshufb %xmm9, %xmm6
  movdqa %xmm6, %xmm0
  paddd 48(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm6, %xmm10
  palignr $4, %xmm5, %xmm10
  paddd %xmm10, %xmm3
  sha256msg2 %xmm6, %xmm3
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm6, %xmm5

  /* Rounds 16-19 */
  movdqa %xmm3, %xmm0
  paddd 64(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm3, %xmm10
  palignr $4, %xmm6, %xmm10
  paddd %xmm10, %xmm4
  sha256msg2 %xmm3, %xmm4
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm3, %xmm6

  /* Rounds 20-23 */
  movdqa %xmm4, %xmm0
  paddd 80(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm4, %xmm10
  palignr $4, %xmm3, %xmm10
  paddd %xmm10, %xmm5
  sha256msg2 %xmm4, %xmm5
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm4, %xmm3

  /* Rounds 24-27 */
  movdqa %xmm5, %xmm0
  paddd 96(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm5, %xmm10
  palignr $4, %xmm4, %xmm10
  paddd %xmm10, %xmm6
  sha256msg2 %xmm5, %xmm6
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm5, %xmm4

  /* Rounds 28-31 */
  movdqa %xmm6, %xmm0
  paddd 112(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm6, %xmm10
  palignr $4, %xmm5, %xmm10
  paddd %xmm10, %xmm3
  sha256msg2 %xmm6, %xmm3
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm6, %xmm5

  /* Rounds 32-35 */
  movdqa %xmm3, %xmm0
  paddd 128(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm3, %xmm10
  palignr $4, %xmm6, %xmm10
  paddd %xmm10, %xmm4
  sha256msg2 %xmm3, %xmm4
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm3, %xmm6

  /* Rounds 36-39 */
  movdqa %xmm4, %xmm0
  paddd 144(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm4, %xmm10
  palignr $4, %xmm3, %xmm10
  paddd %xmm10, %xmm5
  sha256msg2 %xmm4, %xmm5
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm4, %xmm3

  /* Rounds 40-43 */
  movdqa %xmm5, %xmm0
  paddd 160(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm5, %xmm10
  palignr $4, %xmm4, %xmm10
  paddd %xmm10, %xmm6
  sha256msg2 %xmm5, %xmm6
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm5, %xmm4

  /* Rounds 44-47 */
  movdqa %xmm6, %xmm0
  paddd 176(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm6, %xmm10
  palignr $4, %xmm5, %xmm10
  paddd %xmm10, %xmm3
  sha256msg2 %xmm6, %xmm3
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm6, %xmm5

  /* Rounds 48-51 */
  movdqa %xmm3, %xmm0
  paddd 192(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm3, %xmm10
  palignr $4, %xmm6, %xmm10
  paddd %xmm10, %xmm4
  sha256msg2 %xmm3, %xmm4
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1
  sha256msg1 %xmm3, %xmm6

  /* Rounds 52-55 */
  movdqa %xmm4, %xmm0
  paddd 208(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm4, %xmm10
  palignr $4, %xmm3, %xmm10
  paddd %xmm10, %xmm5
  sha256msg2 %xmm4, %xmm5
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1

  /* Rounds 56-59 */
  movdqa %xmm5, %xmm0
  paddd 224(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  movdqa %xmm5, %xmm10
  palignr $4, %xmm4, %xmm10
  paddd %xmm10, %xmm6
  sha256msg2 %xmm5, %xmm6
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1

  /* Rounds 60-63 */
  movdqa %xmm6, %xmm0
  paddd 240(%rcx), %xmm0
  sha256rnds2 %xmm0, %xmm1, %xmm2
  pshufd $0x0e, %xmm0, %xmm0
  sha256rnds2 %xmm0, %xmm2, %xmm1

  paddd %xmm7, %xmm1
  paddd %xmm8, %xmm2

  addq $64, %rsi
  decq %rdx
  jnz .Lsha_ni_loop

  /* Rearrange back from {A,B,E,F}, {C,D,G,H} to state[0..7] = {A..H}. */
  pshufd $0x1b, %xmm1, %xmm5        /* {F, E, B, A} */
  pshufd $0xb1, %xmm2, %xmm2        /* {D, C, H, G} */
  movdqa %xmm5, %xmm1
  pblendw $0xf0, %xmm2, %xmm1       /* {D, C, B, A} */
  palignr $8, %xmm5, %xmm2          /* {H, G, F, E} */
  movdqu %xmm1, 0(%rdi)
  movdqu %xmm2, 16(%rdi)
  ret

.Lsha256_scalar:
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15
  subq $264, %rsp                   /* w[64] (256 bytes) + 8-byte align pad */

  movq %rdi, %r14                   /* state ptr */
  movq %rsi, %r15                   /* blocks ptr */
  movq %rdx, %r13                   /* nblocks */
  leaq csg_sha256_k(%rip), %r12

.Lsha_sc_block:
  /* Load 16 big-endian words into w[0..15] */
  xorl %ecx, %ecx
.Lsha_sc_load:
  movl (%r15,%rcx,4), %eax
  bswapl %eax
  movl %eax, (%rsp,%rcx,4)
  incq %rcx
  cmpq $16, %rcx
  jl .Lsha_sc_load

  /* Message schedule w[16..63] */
.Lsha_sc_sched:
  movl -60(%rsp,%rcx,4), %eax       /* w[i-15] */
  movl %eax, %edx
  movl %eax, %ebx
  rorl $7, %eax
  rorl $18, %edx
  shrl $3, %ebx
  xorl %edx, %eax
  xorl %ebx, %eax                   /* s0 */

  movl -8(%rsp,%rcx,4), %edx        /* w[i-2] */
  movl %edx, %ebx
  movl %edx, %ebp
  rorl $17, %edx
  rorl $19, %ebx
  shrl $10, %ebp
  xorl %ebx, %edx
  xorl %ebp, %edx                   /* s1 */

  addl -64(%rsp,%rcx,4), %eax       /* + w[i-16] */
  addl -28(%rsp,%rcx,4), %eax       /* + w[i-7] */
  addl %edx, %eax                   /* + s1 */
  movl %eax, (%rsp,%rcx,4)
  incq %rcx
  cmpq $64, %rcx
  jl .Lsha_sc_sched

  /* Load working vars a..h into r8d..r11d? No, use saved stack? Use registers carefully:
   * Keep a=eax, b=ebx, c=ecx, d=edx, e=esi, f=edi, g=ebp, h=r8d; round index in r9.
   */
  pushq %r14
  pushq %r15
  pushq %r13
  leaq 24(%rsp), %r10               /* w[0] base after 3 pushes */
  movl 0(%r14), %eax                /* a */
  movl 4(%r14), %ebx                /* b */
  movl 8(%r14), %ecx                /* c */
  movl 12(%r14), %edx               /* d */
  movl 16(%r14), %esi               /* e */
  movl 20(%r14), %edi               /* f */
  movl 24(%r14), %ebp               /* g */
  movl 28(%r14), %r8d               /* h */
  xorq %r9, %r9

.Lsha_sc_round:
  /* S1(e) = rotr(e,6) ^ rotr(e,11) ^ rotr(e,25) */
  movl %esi, %r11d
  rorl $6, %r11d
  movl %esi, %r13d
  rorl $11, %r13d
  xorl %r13d, %r11d
  movl %esi, %r13d
  rorl $25, %r13d
  xorl %r13d, %r11d

  /* ch = (e & f) ^ (~e & g) */
  movl %esi, %r13d
  andl %edi, %r13d
  movl %esi, %r14d
  notl %r14d
  andl %ebp, %r14d
  xorl %r14d, %r13d

  /* t1 = h + S1 + ch + k[i] + w[i] */
  addl %r8d, %r11d
  addl %r13d, %r11d
  addl (%r12,%r9,4), %r11d
  addl (%r10,%r9,4), %r11d

  /* S0(a) = rotr(a,2) ^ rotr(a,13) ^ rotr(a,22) */
  movl %eax, %r13d
  rorl $2, %r13d
  movl %eax, %r14d
  rorl $13, %r14d
  xorl %r14d, %r13d
  movl %eax, %r14d
  rorl $22, %r14d
  xorl %r14d, %r13d

  /* maj = (a & b) ^ (a & c) ^ (b & c) */
  movl %eax, %r14d
  andl %ebx, %r14d
  movl %eax, %r15d
  andl %ecx, %r15d
  xorl %r15d, %r14d
  movl %ebx, %r15d
  andl %ecx, %r15d
  xorl %r15d, %r14d

  /* t2 = S0 + maj */
  addl %r14d, %r13d

  /* Rotate working vars */
  movl %ebp, %r8d                   /* h = g */
  movl %edi, %ebp                   /* g = f */
  movl %esi, %edi                   /* f = e */
  addl %r11d, %edx                  /* e = d + t1 */
  movl %edx, %esi
  movl %ecx, %edx                   /* d = c */
  movl %ebx, %ecx                   /* c = b */
  movl %eax, %ebx                   /* b = a */
  addl %r13d, %r11d                 /* a = t1 + t2 */
  movl %r11d, %eax

  incq %r9
  cmpq $64, %r9
  jl .Lsha_sc_round

  popq %r13
  popq %r15
  popq %r14

  addl %eax, 0(%r14)
  addl %ebx, 4(%r14)
  addl %ecx, 8(%r14)
  addl %edx, 12(%r14)
  addl %esi, 16(%r14)
  addl %edi, 20(%r14)
  addl %ebp, 24(%r14)
  addl %r8d, 28(%r14)

  addq $64, %r15
  decq %r13
  jnz .Lsha_sc_block

  addq $264, %rsp
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
  ret
.size csg_asm_sha256_block, .-csg_asm_sha256_block

/* --------------------------------------------------------------------------
 * void csg_asm_ws_unmask(uint8_t *buf, size_t len, uint32_t mask_le)
 * rdi = buf, rsi = len, edx = mask_le
 * -------------------------------------------------------------------------- */
.globl csg_asm_ws_unmask
.type csg_asm_ws_unmask, @function
csg_asm_ws_unmask:
  testq %rsi, %rsi
  jz .Lws_done

  cmpq $32, %rsi
  jb .Lws_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lws_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lws_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lws_scalar

  vmovd %edx, %xmm0
  vpbroadcastd %xmm0, %ymm0
.p2align 4
.Lws_avx2_loop:
  vpxor (%rdi), %ymm0, %ymm1
  vmovdqu %ymm1, (%rdi)
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lws_avx2_loop
  vzeroupper

.Lws_scalar:
  cmpq $8, %rsi
  jb .Lws_tail_bytes
  movl %edx, %eax
  movq %rax, %rcx
  shlq $32, %rax
  orq %rcx, %rax
.p2align 4
.Lws_qword_loop:
  xorq %rax, (%rdi)
  addq $8, %rdi
  subq $8, %rsi
  cmpq $8, %rsi
  jae .Lws_qword_loop

.Lws_tail_bytes:
  testq %rsi, %rsi
  jz .Lws_done
.Lws_byte_loop:
  xorb %dl, (%rdi)
  incq %rdi
  rorl $8, %edx
  decq %rsi
  jnz .Lws_byte_loop

.Lws_done:
  ret
.size csg_asm_ws_unmask, .-csg_asm_ws_unmask

/* --------------------------------------------------------------------------
 * size_t csg_asm_find_crlf(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * Returns byte index of first "\r\n", or SIZE_MAX if not found.
 * -------------------------------------------------------------------------- */
.globl csg_asm_find_crlf
.type csg_asm_find_crlf, @function
csg_asm_find_crlf:
  xorq %rcx, %rcx                   /* index i = 0 */
  cmpq $2, %rsi
  jb .Lcrlf_not_found

  cmpq $33, %rsi
  jb .Lcrlf_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lcrlf_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  popq %rsi
  popq %rdi
  xorq %rcx, %rcx

.Lcrlf_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lcrlf_scalar

  movl $0x0d, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* all '\r' */
  movl $0x0a, %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* all '\n' */
  leaq -33(%rsi), %r8               /* last valid AVX2 start index */

.p2align 4
.Lcrlf_avx2_loop:
  vmovdqu (%rdi,%rcx), %ymm3
  vmovdqu 1(%rdi,%rcx), %ymm4
  vpcmpeqb %ymm1, %ymm3, %ymm3
  vpcmpeqb %ymm2, %ymm4, %ymm4
  vpand %ymm4, %ymm3, %ymm3
  vpmovmskb %ymm3, %eax
  testl %eax, %eax
  jnz .Lcrlf_avx2_hit
  addq $32, %rcx
  cmpq %r8, %rcx
  jbe .Lcrlf_avx2_loop
  vzeroupper
  jmp .Lcrlf_scalar

.Lcrlf_avx2_hit:
  tzcnt %eax, %eax
  addq %rcx, %rax
  vzeroupper
  ret

.Lcrlf_scalar:
  leaq -1(%rsi), %r8                /* loop while i < len - 1 */
  cmpq %r8, %rcx
  jae .Lcrlf_not_found
.p2align 4
.Lcrlf_scalar_loop:
  cmpb $0x0d, (%rdi,%rcx)
  jne .Lcrlf_scalar_next
  cmpb $0x0a, 1(%rdi,%rcx)
  je .Lcrlf_scalar_hit
.Lcrlf_scalar_next:
  incq %rcx
  cmpq %r8, %rcx
  jb .Lcrlf_scalar_loop

.Lcrlf_not_found:
  movq $-1, %rax
  ret

.Lcrlf_scalar_hit:
  movq %rcx, %rax
  ret
.size csg_asm_find_crlf, .-csg_asm_find_crlf

/* --------------------------------------------------------------------------
 * uint32_t csg_asm_fnv1a32(const uint8_t *buf, size_t len, uint32_t seed)
 * rdi = buf, rsi = len, edx = seed
 * -------------------------------------------------------------------------- */
.globl csg_asm_fnv1a32
.type csg_asm_fnv1a32, @function
csg_asm_fnv1a32:
  movl %edx, %eax
  movl $0x01000193, %r8d
  cmpq $4, %rsi
  jb .Lfnv_tail

.p2align 4
.Lfnv_loop4:
  movzbl 0(%rdi), %ecx
  xorl %ecx, %eax
  imull %r8d, %eax
  movzbl 1(%rdi), %ecx
  xorl %ecx, %eax
  imull %r8d, %eax
  movzbl 2(%rdi), %ecx
  xorl %ecx, %eax
  imull %r8d, %eax
  movzbl 3(%rdi), %ecx
  xorl %ecx, %eax
  imull %r8d, %eax
  addq $4, %rdi
  subq $4, %rsi
  cmpq $4, %rsi
  jae .Lfnv_loop4

.Lfnv_tail:
  testq %rsi, %rsi
  jz .Lfnv_done
.Lfnv_tail_loop:
  movzbl (%rdi), %ecx
  xorl %ecx, %eax
  imull %r8d, %eax
  incq %rdi
  decq %rsi
  jnz .Lfnv_tail_loop

.Lfnv_done:
  ret
.size csg_asm_fnv1a32, .-csg_asm_fnv1a32

/* --------------------------------------------------------------------------
 * int csg_asm_ct_eq(const uint8_t *a, const uint8_t *b, size_t len)
 * rdi = a, rsi = b, rdx = len
 * Constant-time equality: zero branches on secret bytes. Returns 1 or 0.
 * -------------------------------------------------------------------------- */
.globl csg_asm_ct_eq
.type csg_asm_ct_eq, @function
csg_asm_ct_eq:
  xorq %rax, %rax
  cmpq $8, %rdx
  jb .Lct_tail

.p2align 4
.Lct_qword_loop:
  movq (%rdi), %rcx
  xorq (%rsi), %rcx
  orq %rcx, %rax
  addq $8, %rdi
  addq $8, %rsi
  subq $8, %rdx
  cmpq $8, %rdx
  jae .Lct_qword_loop

.Lct_tail:
  testq %rdx, %rdx
  jz .Lct_finish
.Lct_byte_loop:
  movzbl (%rdi), %ecx
  movzbl (%rsi), %r8d
  xorl %r8d, %ecx
  orq %rcx, %rax
  incq %rdi
  incq %rsi
  decq %rdx
  jnz .Lct_byte_loop

.Lct_finish:
  testq %rax, %rax
  sete %al
  movzbl %al, %eax
  ret
.size csg_asm_ct_eq, .-csg_asm_ct_eq

/* --------------------------------------------------------------------------
 * size_t csg_asm_json_scan_safe(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * Returns index of first byte needing JSON escape ('"', '\\', or < 0x20),
 * or len if clean.
 * -------------------------------------------------------------------------- */
.globl csg_asm_json_scan_safe
.type csg_asm_json_scan_safe, @function
csg_asm_json_scan_safe:
  xorq %rcx, %rcx
  testq %rsi, %rsi
  jz .Ljson_clean

  cmpq $32, %rsi
  jb .Ljson_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Ljson_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  popq %rsi
  popq %rdi
  xorq %rcx, %rcx

.Ljson_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Ljson_scalar

  movl $0x1f, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* 0x1f threshold for ctrl (< 0x20) */
  movl $0x22, %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* '"' */
  movl $0x5c, %eax
  vmovd %eax, %xmm3
  vpbroadcastb %xmm3, %ymm3         /* '\\' */
  leaq -32(%rsi), %r8               /* last valid AVX2 start index */

.p2align 4
.Ljson_avx2_loop:
  vmovdqu (%rdi,%rcx), %ymm0
  vpminub %ymm1, %ymm0, %ymm4
  vpcmpeqb %ymm0, %ymm4, %ymm4      /* 0xff where byte <= 0x1f */
  vpcmpeqb %ymm2, %ymm0, %ymm5      /* 0xff where byte == '"' */
  vpcmpeqb %ymm3, %ymm0, %ymm6      /* 0xff where byte == '\\' */
  vpor %ymm5, %ymm4, %ymm4
  vpor %ymm6, %ymm4, %ymm4
  vpmovmskb %ymm4, %eax
  testl %eax, %eax
  jnz .Ljson_avx2_hit
  addq $32, %rcx
  cmpq %r8, %rcx
  jbe .Ljson_avx2_loop
  vzeroupper
  jmp .Ljson_scalar

.Ljson_avx2_hit:
  tzcnt %eax, %eax
  addq %rcx, %rax
  vzeroupper
  ret

.Ljson_scalar:
  cmpq %rsi, %rcx
  jae .Ljson_clean
.p2align 4
.Ljson_scalar_loop:
  movzbl (%rdi,%rcx), %eax
  cmpl $0x20, %eax
  jb .Ljson_scalar_hit
  cmpl $0x22, %eax
  je .Ljson_scalar_hit
  cmpl $0x5c, %eax
  je .Ljson_scalar_hit
  incq %rcx
  cmpq %rsi, %rcx
  jb .Ljson_scalar_loop

.Ljson_clean:
  movq %rsi, %rax
  ret

.Ljson_scalar_hit:
  movq %rcx, %rax
  ret
.size csg_asm_json_scan_safe, .-csg_asm_json_scan_safe

/* --------------------------------------------------------------------------
 * void csg_asm_ascii_lower(uint8_t *dst, const uint8_t *src, size_t len)
 * rdi = dst, rsi = src, rdx = len
 * Branchless ASCII lowercase; supports in-place dst == src.
 * -------------------------------------------------------------------------- */
.globl csg_asm_ascii_lower
.type csg_asm_ascii_lower, @function
csg_asm_ascii_lower:
  testq %rdx, %rdx
  jz .Llower_done

  cmpq $32, %rdx
  jb .Llower_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Llower_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Llower_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Llower_scalar

  movl $0x3f, %eax                  /* 128 - 'A' */
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1
  movl $0x9a, %eax                  /* -102 signed: ('Z' + 0x3f + 1) */
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2
  movl $0x20, %eax
  vmovd %eax, %xmm3
  vpbroadcastb %xmm3, %ymm3

.p2align 4
.Llower_avx2_loop:
  vmovdqu (%rsi), %ymm0
  vpaddb %ymm1, %ymm0, %ymm4        /* maps 'A'..'Z' to -128..-103 */
  vpcmpgtb %ymm4, %ymm2, %ymm4      /* 0xff where -102 > shifted */
  vpand %ymm3, %ymm4, %ymm4         /* 0x20 where 'A'..'Z' */
  vpor %ymm4, %ymm0, %ymm0
  vmovdqu %ymm0, (%rdi)
  addq $32, %rsi
  addq $32, %rdi
  subq $32, %rdx
  cmpq $32, %rdx
  jae .Llower_avx2_loop
  vzeroupper

.Llower_scalar:
  testq %rdx, %rdx
  jz .Llower_done
.p2align 4
.Llower_scalar_loop:
  movzbl (%rsi), %eax
  leal -0x41(%rax), %ecx
  cmpb $26, %cl
  sbbl %ecx, %ecx
  andl $0x20, %ecx
  orl %ecx, %eax
  movb %al, (%rdi)
  incq %rsi
  incq %rdi
  decq %rdx
  jnz .Llower_scalar_loop

.Llower_done:
  ret
.size csg_asm_ascii_lower, .-csg_asm_ascii_lower

/* --------------------------------------------------------------------------
 * void csg_asm_hex_encode(char *dst, const uint8_t *src, size_t len)
 * rdi = dst, rsi = src, rdx = len
 * Lowercase hex encoder writing 2*len bytes (no NUL terminator).
 * -------------------------------------------------------------------------- */
.globl csg_asm_hex_encode
.type csg_asm_hex_encode, @function
csg_asm_hex_encode:
  testq %rdx, %rdx
  jz .Lhexe_done

  cmpq $32, %rdx
  jb .Lhexe_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lhexe_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lhexe_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lhexe_scalar

  vmovdqa csg_hex_lut(%rip), %ymm6
  movl $0x0f, %eax
  vmovd %eax, %xmm7
  vpbroadcastb %xmm7, %ymm7

.p2align 4
.Lhexe_avx2_loop:
  vmovdqu (%rsi), %ymm0
  vpsrld $4, %ymm0, %ymm1
  vpand %ymm7, %ymm1, %ymm1         /* high nibbles */
  vpand %ymm7, %ymm0, %ymm0         /* low nibbles */
  vpshufb %ymm1, %ymm6, %ymm1       /* high hex chars */
  vpshufb %ymm0, %ymm6, %ymm0       /* low hex chars */
  vpunpcklbw %ymm0, %ymm1, %ymm2    /* lanes: [0..7] | [16..23] */
  vpunpckhbw %ymm0, %ymm1, %ymm3    /* lanes: [8..15] | [24..31] */
  vperm2i128 $0x20, %ymm3, %ymm2, %ymm4
  vperm2i128 $0x31, %ymm3, %ymm2, %ymm5
  vmovdqu %ymm4, 0(%rdi)
  vmovdqu %ymm5, 32(%rdi)
  addq $32, %rsi
  addq $64, %rdi
  subq $32, %rdx
  cmpq $32, %rdx
  jae .Lhexe_avx2_loop
  vzeroupper

.Lhexe_scalar:
  testq %rdx, %rdx
  jz .Lhexe_done
  leaq csg_hex_lut(%rip), %r8
.p2align 4
.Lhexe_scalar_loop:
  movzbl (%rsi), %eax
  movl %eax, %ecx
  shrl $4, %ecx
  andl $0x0f, %eax
  movb (%r8,%rcx), %cl
  movb (%r8,%rax), %al
  movb %cl, 0(%rdi)
  movb %al, 1(%rdi)
  incq %rsi
  addq $2, %rdi
  decq %rdx
  jnz .Lhexe_scalar_loop

.Lhexe_done:
  ret
.size csg_asm_hex_encode, .-csg_asm_hex_encode

/* --------------------------------------------------------------------------
 * int csg_asm_hex_decode(uint8_t *dst, const char *src, size_t hex_len)
 * rdi = dst, rsi = src, rdx = hex_len
 * Returns 1 on valid even-length hex input, 0 on odd length or invalid byte.
 * -------------------------------------------------------------------------- */
.globl csg_asm_hex_decode
.type csg_asm_hex_decode, @function
csg_asm_hex_decode:
  testq $1, %rdx
  jnz .Lhexd_invalid
  testq %rdx, %rdx
  jz .Lhexd_ok

  leaq csg_hex_dec_lut(%rip), %r8
.p2align 4
.Lhexd_loop:
  movzbl 0(%rsi), %eax
  movzbl 1(%rsi), %ecx
  movzbl (%r8,%rax), %eax
  movzbl (%r8,%rcx), %ecx
  movl %eax, %r9d
  orl %ecx, %r9d
  testb $0xf0, %r9b
  jnz .Lhexd_invalid
  shll $4, %eax
  orl %ecx, %eax
  movb %al, (%rdi)
  addq $2, %rsi
  incq %rdi
  subq $2, %rdx
  jnz .Lhexd_loop

.Lhexd_ok:
  movl $1, %eax
  ret

.Lhexd_invalid:
  xorl %eax, %eax
  ret
.size csg_asm_hex_decode, .-csg_asm_hex_decode

/* --------------------------------------------------------------------------
 * size_t csg_asm_memchr2(const uint8_t *buf, size_t len, uint8_t c1, uint8_t c2)
 * rdi = buf, rsi = len, dl = c1, cl = c2
 * Returns index of first byte matching c1 or c2, or SIZE_MAX if not found.
 * -------------------------------------------------------------------------- */
.globl csg_asm_memchr2
.type csg_asm_memchr2, @function
csg_asm_memchr2:
  xorq %r8, %r8
  testq %rsi, %rsi
  jz .Lmc2_not_found

  cmpq $32, %rsi
  jb .Lmc2_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lmc2_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  call csg_asm_caps
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi
  xorq %r8, %r8

.Lmc2_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lmc2_scalar

  movzbl %dl, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* all c1 */
  movzbl %cl, %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* all c2 */
  leaq -32(%rsi), %r9               /* last valid AVX2 start index */

.p2align 4
.Lmc2_avx2_loop:
  vmovdqu (%rdi,%r8), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm3
  vpcmpeqb %ymm2, %ymm0, %ymm4
  vpor %ymm4, %ymm3, %ymm3
  vpmovmskb %ymm3, %eax
  testl %eax, %eax
  jnz .Lmc2_avx2_hit
  addq $32, %r8
  cmpq %r9, %r8
  jbe .Lmc2_avx2_loop
  vzeroupper
  jmp .Lmc2_scalar

.Lmc2_avx2_hit:
  tzcnt %eax, %eax
  addq %r8, %rax
  vzeroupper
  ret

.Lmc2_scalar:
  cmpq %rsi, %r8
  jae .Lmc2_not_found
.p2align 4
.Lmc2_scalar_loop:
  movzbl (%rdi,%r8), %eax
  cmpb %dl, %al
  je .Lmc2_scalar_hit
  cmpb %cl, %al
  je .Lmc2_scalar_hit
  incq %r8
  cmpq %rsi, %r8
  jb .Lmc2_scalar_loop

.Lmc2_not_found:
  movq $-1, %rax
  ret

.Lmc2_scalar_hit:
  movq %r8, %rax
  ret
.size csg_asm_memchr2, .-csg_asm_memchr2

/* --------------------------------------------------------------------------
 * uint32_t csg_asm_crc32c(const uint8_t *buf, size_t len, uint32_t seed)
 * rdi = buf, rsi = len, edx = seed
 * Hardware SSE4.2 Castagnoli CRC32C with scalar fallback.
 * Inverts seed on entry and exit so crc32c("123456789", 9, 0) == 0xe3069283.
 * -------------------------------------------------------------------------- */
.globl csg_asm_crc32c
.type csg_asm_crc32c, @function
csg_asm_crc32c:
  notl %edx
  testq %rsi, %rsi
  jz .Lcrc_done_rdx

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lcrc_check_sse42
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lcrc_check_sse42:
  testl $CSG_ASM_CAP_SSE42, %eax
  jz .Lcrc_scalar

  movl %edx, %eax
  cmpq $8, %rsi
  jb .Lcrc_hw_tail
.p2align 4
.Lcrc_hw_qword:
  crc32q (%rdi), %rax
  addq $8, %rdi
  subq $8, %rsi
  cmpq $8, %rsi
  jae .Lcrc_hw_qword

.Lcrc_hw_tail:
  testq %rsi, %rsi
  jz .Lcrc_finish
.Lcrc_hw_byte:
  crc32b (%rdi), %eax
  incq %rdi
  decq %rsi
  jnz .Lcrc_hw_byte

.Lcrc_finish:
  notl %eax
  ret

.Lcrc_done_rdx:
  movl %edx, %eax
  notl %eax
  ret

.Lcrc_scalar:
  movl %edx, %eax
  movl $0x82f63b78, %r9d
.p2align 4
.Lcrc_sc_byte:
  movzbl (%rdi), %ecx
  xorl %ecx, %eax
  movl $8, %ecx
.Lcrc_sc_bit:
  movl %eax, %r8d
  shrl $1, %eax
  andl $1, %r8d
  negl %r8d
  andl %r9d, %r8d
  xorl %r8d, %eax
  decl %ecx
  jnz .Lcrc_sc_bit
  incq %rdi
  decq %rsi
  jnz .Lcrc_sc_byte
  notl %eax
  ret
.size csg_asm_crc32c, .-csg_asm_crc32c

/* --------------------------------------------------------------------------
 * size_t csg_asm_base64_encode(char *dst, const uint8_t *src, size_t len)
 * rdi = dst, rsi = src, rdx = len
 * Standard RFC 4648 Base64 with '=' padding. Returns exact output length.
 * -------------------------------------------------------------------------- */
.globl csg_asm_base64_encode
.type csg_asm_base64_encode, @function
csg_asm_base64_encode:
  testq %rdx, %rdx
  jz .Lb64e_zero

  movq %rdi, %r11                   /* save dst start */
  leaq csg_b64_enc_lut(%rip), %r8

  cmpq $3, %rdx
  jb .Lb64e_tail
.p2align 4
.Lb64e_loop:
  movzbl 0(%rsi), %eax
  movzbl 1(%rsi), %ecx
  movzbl 2(%rsi), %r9d
  shll $16, %eax
  shll $8, %ecx
  orl %ecx, %eax
  orl %r9d, %eax

  movl %eax, %ecx
  shrl $18, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 0(%rdi)

  movl %eax, %ecx
  shrl $12, %ecx
  andl $0x3f, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 1(%rdi)

  movl %eax, %ecx
  shrl $6, %ecx
  andl $0x3f, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 2(%rdi)

  andl $0x3f, %eax
  movb (%r8,%rax), %r10b
  movb %r10b, 3(%rdi)

  addq $3, %rsi
  addq $4, %rdi
  subq $3, %rdx
  cmpq $3, %rdx
  jae .Lb64e_loop

.Lb64e_tail:
  testq %rdx, %rdx
  jz .Lb64e_done
  cmpq $1, %rdx
  je .Lb64e_rem1

  /* rem == 2 */
  movzbl 0(%rsi), %eax
  movzbl 1(%rsi), %ecx
  shll $16, %eax
  shll $8, %ecx
  orl %ecx, %eax

  movl %eax, %ecx
  shrl $18, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 0(%rdi)

  movl %eax, %ecx
  shrl $12, %ecx
  andl $0x3f, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 1(%rdi)

  shrl $6, %eax
  andl $0x3f, %eax
  movb (%r8,%rax), %r10b
  movb %r10b, 2(%rdi)
  movb $0x3d, 3(%rdi)               /* '=' */
  addq $4, %rdi
  jmp .Lb64e_done

.Lb64e_rem1:
  movzbl 0(%rsi), %eax
  shll $16, %eax

  movl %eax, %ecx
  shrl $18, %ecx
  movb (%r8,%rcx), %r10b
  movb %r10b, 0(%rdi)

  shrl $12, %eax
  andl $0x3f, %eax
  movb (%r8,%rax), %r10b
  movb %r10b, 1(%rdi)
  movb $0x3d, 2(%rdi)               /* '=' */
  movb $0x3d, 3(%rdi)               /* '=' */
  addq $4, %rdi

.Lb64e_done:
  movq %rdi, %rax
  subq %r11, %rax
  ret

.Lb64e_zero:
  xorl %eax, %eax
  ret
.size csg_asm_base64_encode, .-csg_asm_base64_encode

/* --------------------------------------------------------------------------
 * ptrdiff_t csg_asm_base64_decode(uint8_t *dst, const char *src, size_t b64_len)
 * rdi = dst, rsi = src, rdx = b64_len
 * Strict RFC 4648 decoder. Rejects invalid chars, bad padding, and non-zero
 * unused padding bits. Returns decoded length or -1 on invalid input.
 * -------------------------------------------------------------------------- */
.globl csg_asm_base64_decode
.type csg_asm_base64_decode, @function
csg_asm_base64_decode:
  testq %rdx, %rdx
  jz .Lb64d_zero
  testq $3, %rdx
  jnz .Lb64d_err

  pushq %rdi                        /* save dst start on stack */
  leaq csg_b64_dec_lut(%rip), %r8

  cmpq $4, %rdx
  jbe .Lb64d_last
.p2align 4
.Lb64d_loop:
  movzbl 0(%rsi), %eax
  movzbl 1(%rsi), %ecx
  movzbl 2(%rsi), %r9d
  movzbl 3(%rsi), %r10d
  movzbl (%r8,%rax), %eax
  movzbl (%r8,%rcx), %ecx
  movzbl (%r8,%r9), %r9d
  movzbl (%r8,%r10), %r10d

  movl %eax, %r11d
  orl %ecx, %r11d
  orl %r9d, %r11d
  orl %r10d, %r11d
  testl $0xc0, %r11d
  jnz .Lb64d_pop_err

  shll $2, %eax
  movl %ecx, %r11d
  shrl $4, %r11d
  orl %r11d, %eax
  movb %al, 0(%rdi)

  andl $0x0f, %ecx
  shll $4, %ecx
  movl %r9d, %r11d
  shrl $2, %r11d
  orl %r11d, %ecx
  movb %cl, 1(%rdi)

  andl $0x03, %r9d
  shll $6, %r9d
  orl %r10d, %r9d
  movb %r9b, 2(%rdi)

  addq $4, %rsi
  addq $3, %rdi
  subq $4, %rdx
  cmpq $4, %rdx
  ja .Lb64d_loop

.Lb64d_last:
  movzbl 0(%rsi), %eax
  movzbl 1(%rsi), %ecx
  movzbl 2(%rsi), %r9d
  movzbl 3(%rsi), %r10d
  movzbl (%r8,%rax), %eax
  movzbl (%r8,%rcx), %ecx
  movzbl (%r8,%r9), %r9d
  movzbl (%r8,%r10), %r10d

  movl %eax, %r11d
  orl %ecx, %r11d
  testl $0xc0, %r11d
  jnz .Lb64d_pop_err

  cmpl $0xfe, %r9d
  je .Lb64d_pad2
  cmpl $0xff, %r9d
  je .Lb64d_pop_err
  cmpl $0xfe, %r10d
  je .Lb64d_pad1
  cmpl $0xff, %r10d
  je .Lb64d_pop_err

  /* No padding: 3 output bytes */
  shll $2, %eax
  movl %ecx, %r11d
  shrl $4, %r11d
  orl %r11d, %eax
  movb %al, 0(%rdi)

  andl $0x0f, %ecx
  shll $4, %ecx
  movl %r9d, %r11d
  shrl $2, %r11d
  orl %r11d, %ecx
  movb %cl, 1(%rdi)

  andl $0x03, %r9d
  shll $6, %r9d
  orl %r10d, %r9d
  movb %r9b, 2(%rdi)
  addq $3, %rdi
  jmp .Lb64d_ok

.Lb64d_pad2:
  cmpl $0xfe, %r10d
  jne .Lb64d_pop_err
  testl $0x0f, %ecx
  jnz .Lb64d_pop_err
  shll $2, %eax
  shrl $4, %ecx
  orl %ecx, %eax
  movb %al, 0(%rdi)
  incq %rdi
  jmp .Lb64d_ok

.Lb64d_pad1:
  testl $0x03, %r9d
  jnz .Lb64d_pop_err
  shll $2, %eax
  movl %ecx, %r11d
  shrl $4, %r11d
  orl %r11d, %eax
  movb %al, 0(%rdi)

  andl $0x0f, %ecx
  shll $4, %ecx
  shrl $2, %r9d
  orl %r9d, %ecx
  movb %cl, 1(%rdi)
  addq $2, %rdi

.Lb64d_ok:
  popq %r8                          /* saved dst start */
  movq %rdi, %rax
  subq %r8, %rax
  ret

.Lb64d_pop_err:
  popq %r8
.Lb64d_err:
  movq $-1, %rax
  ret

.Lb64d_zero:
  xorl %eax, %eax
  ret
.size csg_asm_base64_decode, .-csg_asm_base64_decode

/* --------------------------------------------------------------------------
 * void csg_asm_chacha20_xor(uint8_t *out, const uint8_t *in, size_t len,
 *                           const uint8_t key[32], uint32_t counter,
 *                           const uint8_t nonce[12])
 * rdi=out, rsi=in, rdx=len, rcx=key, r8d=counter, r9=nonce
 * RFC 8439 section 2.4.2 exact ChaCha20 using baseline SSE2 XMM registers.
 * -------------------------------------------------------------------------- */
.macro CSG_CHACHA_QR a, b, c, d, t
  paddd \b, \a
  pxor \a, \d
  pshuflw $0xb1, \d, \d
  pshufhw $0xb1, \d, \d

  paddd \d, \c
  pxor \c, \b
  movdqa \b, \t
  pslld $12, \b
  psrld $20, \t
  por \t, \b

  paddd \b, \a
  pxor \a, \d
  movdqa \d, \t
  pslld $8, \d
  psrld $24, \t
  por \t, \d

  paddd \d, \c
  pxor \c, \b
  movdqa \b, \t
  pslld $7, \b
  psrld $25, \t
  por \t, \b
.endm

.globl csg_asm_chacha20_xor
.type csg_asm_chacha20_xor, @function
csg_asm_chacha20_xor:
  testq %rdx, %rdx
  jz .Lcc_done

  subq $72, %rsp                    /* 64-byte keystream buf + 8 align */

  /* Build initial state matrix in xmm8..xmm11 */
  movdqa csg_chacha_sigma(%rip), %xmm8
  movdqu 0(%rcx), %xmm9
  movdqu 16(%rcx), %xmm10

  /* xmm11 = {counter, nonce[0..3], nonce[4..7], nonce[8..11]} */
  movd %r8d, %xmm11
  movd 0(%r9), %xmm4
  punpckldq %xmm4, %xmm11           /* {ctr, n0, ?, ?} */
  movq 4(%r9), %xmm5                /* {n1, n2, 0, 0} */
  punpcklqdq %xmm5, %xmm11          /* {ctr, n0, n1, n2} */

  movdqa csg_chacha_one(%rip), %xmm12

.p2align 4
.Lcc_block_loop:
  movdqa %xmm8, %xmm0
  movdqa %xmm9, %xmm1
  movdqa %xmm10, %xmm2
  movdqa %xmm11, %xmm3

  movl $10, %eax
.p2align 4
.Lcc_round_loop:
  /* Column round */
  CSG_CHACHA_QR %xmm0, %xmm1, %xmm2, %xmm3, %xmm4
  /* Rotate rows left by 1, 2, 3 dwords for diagonal round */
  pshufd $0x39, %xmm1, %xmm1
  pshufd $0x4e, %xmm2, %xmm2
  pshufd $0x93, %xmm3, %xmm3
  /* Diagonal round */
  CSG_CHACHA_QR %xmm0, %xmm1, %xmm2, %xmm3, %xmm4
  /* Rotate rows back */
  pshufd $0x93, %xmm1, %xmm1
  pshufd $0x4e, %xmm2, %xmm2
  pshufd $0x39, %xmm3, %xmm3
  decl %eax
  jnz .Lcc_round_loop

  paddd %xmm8, %xmm0
  paddd %xmm9, %xmm1
  paddd %xmm10, %xmm2
  paddd %xmm11, %xmm3

  paddd %xmm12, %xmm11              /* counter += 1 */

  cmpq $64, %rdx
  jb .Lcc_tail

  movdqu 0(%rsi), %xmm4
  movdqu 16(%rsi), %xmm5
  movdqu 32(%rsi), %xmm6
  movdqu 48(%rsi), %xmm7
  pxor %xmm4, %xmm0
  pxor %xmm5, %xmm1
  pxor %xmm6, %xmm2
  pxor %xmm7, %xmm3
  movdqu %xmm0, 0(%rdi)
  movdqu %xmm1, 16(%rdi)
  movdqu %xmm2, 32(%rdi)
  movdqu %xmm3, 48(%rdi)

  addq $64, %rsi
  addq $64, %rdi
  subq $64, %rdx
  jnz .Lcc_block_loop
  addq $72, %rsp
.Lcc_done:
  ret

.Lcc_tail:
  movdqa %xmm0, 0(%rsp)
  movdqa %xmm1, 16(%rsp)
  movdqa %xmm2, 32(%rsp)
  movdqa %xmm3, 48(%rsp)
  xorq %rcx, %rcx
.Lcc_tail_loop:
  movzbl (%rsi,%rcx), %eax
  xorb (%rsp,%rcx), %al
  movb %al, (%rdi,%rcx)
  incq %rcx
  cmpq %rdx, %rcx
  jb .Lcc_tail_loop
  addq $72, %rsp
  ret
.size csg_asm_chacha20_xor, .-csg_asm_chacha20_xor

/* --------------------------------------------------------------------------
 * void csg_asm_aes128_ctr_xor(uint8_t *out, const uint8_t *in, size_t len,
 *                             const uint8_t key[16], const uint8_t nonce_ctr[16])
 * rdi=out, rsi=in, rdx=len, rcx=key, r8=nonce_ctr
 * NIST SP 800-38A F.5.1 exact AES-128-CTR with AES-NI dispatch + scalar fallback.
 * -------------------------------------------------------------------------- */
.macro CSG_AESNI_KEYGEN_STEP rcon, off
  aeskeygenassist $\rcon, %xmm1, %xmm2
  pshufd $0xff, %xmm2, %xmm2
  movdqa %xmm1, %xmm3
  pslldq $4, %xmm3
  pxor %xmm3, %xmm1
  pslldq $4, %xmm3
  pxor %xmm3, %xmm1
  pslldq $4, %xmm3
  pxor %xmm3, %xmm1
  pxor %xmm2, %xmm1
  movdqa %xmm1, \off(%rsp)
.endm

.globl csg_asm_aes128_ctr_xor
.type csg_asm_aes128_ctr_xor, @function
csg_asm_aes128_ctr_xor:
  testq %rdx, %rdx
  jz .Laes_done

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Laes_dispatch
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  pushq %r8
  call csg_asm_caps
  popq %r8
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi

.Laes_dispatch:
  testl $CSG_ASM_CAP_AESNI, %eax
  jnz .Laes_ctr_aesni
  jmp .Laes_ctr_scalar

.Laes_done:
  ret

.Laes_ctr_aesni:
  subq $200, %rsp                   /* 11*16=176 round keys + 16 tail + 8 align */
  movdqu (%rcx), %xmm1
  movdqa %xmm1, 0(%rsp)
  CSG_AESNI_KEYGEN_STEP 0x01, 16
  CSG_AESNI_KEYGEN_STEP 0x02, 32
  CSG_AESNI_KEYGEN_STEP 0x04, 48
  CSG_AESNI_KEYGEN_STEP 0x08, 64
  CSG_AESNI_KEYGEN_STEP 0x10, 80
  CSG_AESNI_KEYGEN_STEP 0x20, 96
  CSG_AESNI_KEYGEN_STEP 0x40, 112
  CSG_AESNI_KEYGEN_STEP 0x80, 128
  CSG_AESNI_KEYGEN_STEP 0x1b, 144
  CSG_AESNI_KEYGEN_STEP 0x36, 160

  /* Load 128-bit big-endian counter into r9 (hi) : r10 (lo) */
  movq 0(%r8), %r9
  bswapq %r9
  movq 8(%r8), %r10
  bswapq %r10

.p2align 4
.Laesni_loop:
  movq %r9, %rax
  bswapq %rax
  movq %rax, %xmm0
  movq %r10, %rax
  bswapq %rax
  movq %rax, %xmm1
  punpcklqdq %xmm1, %xmm0

  addq $1, %r10
  adcq $0, %r9

  pxor 0(%rsp), %xmm0
  aesenc 16(%rsp), %xmm0
  aesenc 32(%rsp), %xmm0
  aesenc 48(%rsp), %xmm0
  aesenc 64(%rsp), %xmm0
  aesenc 80(%rsp), %xmm0
  aesenc 96(%rsp), %xmm0
  aesenc 112(%rsp), %xmm0
  aesenc 128(%rsp), %xmm0
  aesenc 144(%rsp), %xmm0
  aesenclast 160(%rsp), %xmm0

  cmpq $16, %rdx
  jb .Laesni_tail
  movdqu (%rsi), %xmm1
  pxor %xmm1, %xmm0
  movdqu %xmm0, (%rdi)
  addq $16, %rsi
  addq $16, %rdi
  subq $16, %rdx
  jnz .Laesni_loop
  addq $200, %rsp
  ret

.Laesni_tail:
  movdqa %xmm0, 176(%rsp)
  xorq %rcx, %rcx
.Laesni_tail_loop:
  movzbl (%rsi,%rcx), %eax
  xorb 176(%rsp,%rcx), %al
  movb %al, (%rdi,%rcx)
  incq %rcx
  cmpq %rdx, %rcx
  jb .Laesni_tail_loop
  addq $200, %rsp
  ret

/* Scalar x86_64 AES-128-CTR fallback */
.Laes_ctr_scalar:
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15
  subq $216, %rsp                   /* 176 rk + 16 ctr + 16 state + 8 align */

  movq %rdi, %r12                   /* out */
  movq %rsi, %r13                   /* in */
  movq %rdx, %r14                   /* len */
  leaq csg_aes_sbox(%rip), %r15     /* sbox */

  /* Copy initial key to rk[0..15] */
  movq 0(%rcx), %rax
  movq %rax, 0(%rsp)
  movq 8(%rcx), %rax
  movq %rax, 8(%rsp)

  /* Copy nonce_ctr to ctr[0..15] at 176(%rsp) */
  movq 0(%r8), %rax
  movq %rax, 176(%rsp)
  movq 8(%r8), %rax
  movq %rax, 184(%rsp)

  /* Key expansion: 10 rounds */
  leaq csg_aes_rcon(%rip), %rbp
  xorq %rbx, %rbx
.Laes_sc_ks:
  movq %rbx, %rcx
  shlq $4, %rcx                     /* prev offset = r*16 */
  leaq 16(%rsp,%rcx), %rdi          /* cur = rk + (r+1)*16 */
  leaq 0(%rsp,%rcx), %rsi           /* prev = rk + r*16 */

  movzbl 13(%rsi), %eax
  movzbl (%r15,%rax), %eax
  xorb (%rbp,%rbx), %al
  xorb 0(%rsi), %al
  movb %al, 0(%rdi)

  movzbl 14(%rsi), %eax
  movzbl (%r15,%rax), %eax
  xorb 1(%rsi), %al
  movb %al, 1(%rdi)

  movzbl 15(%rsi), %eax
  movzbl (%r15,%rax), %eax
  xorb 2(%rsi), %al
  movb %al, 2(%rdi)

  movzbl 12(%rsi), %eax
  movzbl (%r15,%rax), %eax
  xorb 3(%rsi), %al
  movb %al, 3(%rdi)

  movl $4, %ecx
.Laes_sc_ks_inner:
  movzbl (%rsi,%rcx), %eax
  xorb -4(%rdi,%rcx), %al
  movb %al, (%rdi,%rcx)
  incl %ecx
  cmpl $16, %ecx
  jl .Laes_sc_ks_inner

  incq %rbx
  cmpq $10, %rbx
  jl .Laes_sc_ks

.Laes_sc_block:
  /* state[0..15] = ctr ^ rk[0] at 192(%rsp) */
  movq 176(%rsp), %rax
  xorq 0(%rsp), %rax
  movq %rax, 192(%rsp)
  movq 184(%rsp), %rax
  xorq 8(%rsp), %rax
  movq %rax, 200(%rsp)

  movq $1, %rbx                     /* round 1..10 */
.Laes_sc_round:
  /* SubBytes + ShiftRows into 16 registers / tmp via GPRs */
  leaq 192(%rsp), %rsi
  /* Row 0: s[0], s[4], s[8], s[12] stay */
  movzbl 0(%rsi), %eax
  movzbl (%r15,%rax), %eax
  movb %al, 0(%rsi)
  movzbl 4(%rsi), %eax
  movzbl (%r15,%rax), %eax
  movb %al, 4(%rsi)
  movzbl 8(%rsi), %eax
  movzbl (%r15,%rax), %eax
  movb %al, 8(%rsi)
  movzbl 12(%rsi), %eax
  movzbl (%r15,%rax), %eax
  movb %al, 12(%rsi)

  /* Row 1: 1,5,9,13 -> 13,1,5,9 */
  movzbl 1(%rsi), %eax
  movzbl (%r15,%rax), %r8d
  movzbl 5(%rsi), %eax
  movzbl (%r15,%rax), %r9d
  movzbl 9(%rsi), %eax
  movzbl (%r15,%rax), %r10d
  movzbl 13(%rsi), %eax
  movzbl (%r15,%rax), %r11d
  movb %r9b, 1(%rsi)
  movb %r10b, 5(%rsi)
  movb %r11b, 9(%rsi)
  movb %r8b, 13(%rsi)

  /* Row 2: 2,6,10,14 -> 10,14,2,6 */
  movzbl 2(%rsi), %eax
  movzbl (%r15,%rax), %r8d
  movzbl 6(%rsi), %eax
  movzbl (%r15,%rax), %r9d
  movzbl 10(%rsi), %eax
  movzbl (%r15,%rax), %r10d
  movzbl 14(%rsi), %eax
  movzbl (%r15,%rax), %r11d
  movb %r10b, 2(%rsi)
  movb %r11b, 6(%rsi)
  movb %r8b, 10(%rsi)
  movb %r9b, 14(%rsi)

  /* Row 3: 3,7,11,15 -> 7,11,15,3 */
  movzbl 3(%rsi), %eax
  movzbl (%r15,%rax), %r8d
  movzbl 7(%rsi), %eax
  movzbl (%r15,%rax), %r9d
  movzbl 11(%rsi), %eax
  movzbl (%r15,%rax), %r10d
  movzbl 15(%rsi), %eax
  movzbl (%r15,%rax), %r11d
  movb %r11b, 3(%rsi)
  movb %r8b, 7(%rsi)
  movb %r9b, 11(%rsi)
  movb %r10b, 15(%rsi)

  cmpq $10, %rbx
  je .Laes_sc_ark

  /* MixColumns for each of 4 columns */
  xorq %rcx, %rcx
.Laes_sc_mc:
  leaq 192(%rsp,%rcx), %rdi
  movzbl 0(%rdi), %r8d              /* a */
  movzbl 1(%rdi), %r9d              /* b */
  movzbl 2(%rdi), %r10d             /* c */
  movzbl 3(%rdi), %r11d             /* d */
  movl %r8d, %ebp
  xorl %r9d, %ebp
  xorl %r10d, %ebp
  xorl %r11d, %ebp                  /* u = a^b^c^d */

  /* col[0] = a ^ u ^ xtime(a^b) */
  movl %r8d, %eax
  xorl %r9d, %eax
  movl %eax, %edx
  addl %eax, %eax
  shrl $7, %edx
  negl %edx
  andl $0x1b, %edx
  xorl %edx, %eax
  xorl %ebp, %eax
  xorl %r8d, %eax
  movb %al, 0(%rdi)

  /* col[1] = b ^ u ^ xtime(b^c) */
  movl %r9d, %eax
  xorl %r10d, %eax
  movl %eax, %edx
  addl %eax, %eax
  shrl $7, %edx
  negl %edx
  andl $0x1b, %edx
  xorl %edx, %eax
  xorl %ebp, %eax
  xorl %r9d, %eax
  movb %al, 1(%rdi)

  /* col[2] = c ^ u ^ xtime(c^d) */
  movl %r10d, %eax
  xorl %r11d, %eax
  movl %eax, %edx
  addl %eax, %eax
  shrl $7, %edx
  negl %edx
  andl $0x1b, %edx
  xorl %edx, %eax
  xorl %ebp, %eax
  xorl %r10d, %eax
  movb %al, 2(%rdi)

  /* col[3] = d ^ u ^ xtime(d^a) */
  movl %r11d, %eax
  xorl %r8d, %eax
  movl %eax, %edx
  addl %eax, %eax
  shrl $7, %edx
  negl %edx
  andl $0x1b, %edx
  xorl %edx, %eax
  xorl %ebp, %eax
  xorl %r11d, %eax
  movb %al, 3(%rdi)

  addq $4, %rcx
  cmpq $16, %rcx
  jl .Laes_sc_mc

.Laes_sc_ark:
  movq %rbx, %rcx
  shlq $4, %rcx
  movq 0(%rsp,%rcx), %rax
  xorq %rax, 192(%rsp)
  movq 8(%rsp,%rcx), %rax
  xorq %rax, 200(%rsp)

  incq %rbx
  cmpq $10, %rbx
  jle .Laes_sc_round

  /* XOR keystream with input to output */
  movq $16, %rcx
  cmpq %rcx, %r14
  cmovb %r14, %rcx
  xorq %rax, %rax
.Laes_sc_xor:
  movzbl (%r13,%rax), %edx
  xorb 192(%rsp,%rax), %dl
  movb %dl, (%r12,%rax)
  incq %rax
  cmpq %rcx, %rax
  jb .Laes_sc_xor

  /* Increment 128-bit BE counter at 176(%rsp) */
  movq $15, %rax
.Laes_sc_inc:
  addb $1, 176(%rsp,%rax)
  jnc .Laes_sc_inc_done
  subq $1, %rax
  jns .Laes_sc_inc
.Laes_sc_inc_done:

  addq %rcx, %r12
  addq %rcx, %r13
  subq %rcx, %r14
  jnz .Laes_sc_block

  addq $216, %rsp
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
  ret
.size csg_asm_aes128_ctr_xor, .-csg_asm_aes128_ctr_xor

/* --------------------------------------------------------------------------
 * int csg_asm_utf8_validate(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32-byte ASCII fast path + strict RFC 3629 validation.
 * Rejects overlongs, UTF-16 surrogates (U+D800..U+DFFF), and > U+10FFFF.
 * Returns 1 if valid UTF-8, 0 otherwise.
 * -------------------------------------------------------------------------- */
.globl csg_asm_utf8_validate
.type csg_asm_utf8_validate, @function
csg_asm_utf8_validate:
  testq %rsi, %rsi
  jz .Lutf8_ok

  xorl %r9d, %r9d                   /* avx2 enabled flag */
  cmpq $32, %rsi
  jb .Lutf8_loop

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lutf8_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  popq %rsi
  popq %rdi
.Lutf8_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lutf8_loop
  movl $1, %r9d

.p2align 4
.Lutf8_loop:
  testq %rsi, %rsi
  jz .Lutf8_ok

  testl %r9d, %r9d
  jz .Lutf8_scalar
  cmpq $32, %rsi
  jb .Lutf8_scalar
.p2align 4
.Lutf8_avx2_ascii:
  vmovdqu (%rdi), %ymm0
  vpmovmskb %ymm0, %eax
  testl %eax, %eax
  jnz .Lutf8_avx2_non_ascii
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lutf8_avx2_ascii
  vzeroupper
  testq %rsi, %rsi
  jz .Lutf8_ok
  jmp .Lutf8_scalar

.Lutf8_avx2_non_ascii:
  tzcnt %eax, %eax
  addq %rax, %rdi
  subq %rax, %rsi
  vzeroupper

.Lutf8_scalar:
  movzbl (%rdi), %eax
  testb %al, %al
  jns .Lutf8_1byte

  /* 2-byte: 0xC2..0xDF */
  cmpl $0xc2, %eax
  jb .Lutf8_bad
  cmpl $0xdf, %eax
  jbe .Lutf8_2byte

  /* 3-byte: 0xE0..0xEF */
  cmpl $0xef, %eax
  jbe .Lutf8_3byte

  /* 4-byte: 0xF0..0xF4 */
  cmpl $0xf4, %eax
  jbe .Lutf8_4byte
  jmp .Lutf8_bad

.Lutf8_1byte:
  incq %rdi
  decq %rsi
  jmp .Lutf8_loop

.Lutf8_2byte:
  cmpq $2, %rsi
  jb .Lutf8_bad
  movzbl 1(%rdi), %ecx
  andl $0xc0, %ecx
  cmpl $0x80, %ecx
  jne .Lutf8_bad
  addq $2, %rdi
  subq $2, %rsi
  jmp .Lutf8_loop

.Lutf8_3byte:
  cmpq $3, %rsi
  jb .Lutf8_bad
  movzbl 1(%rdi), %ecx
  movzbl 2(%rdi), %edx
  movl %edx, %r8d
  andl $0xc0, %r8d
  cmpl $0x80, %r8d
  jne .Lutf8_bad
  cmpl $0xe0, %eax
  je .Lutf8_3byte_e0
  cmpl $0xed, %eax
  je .Lutf8_3byte_ed
  andl $0xc0, %ecx
  cmpl $0x80, %ecx
  jne .Lutf8_bad
  addq $3, %rdi
  subq $3, %rsi
  jmp .Lutf8_loop

.Lutf8_3byte_e0:
  cmpl $0xa0, %ecx
  jb .Lutf8_bad
  cmpl $0xbf, %ecx
  ja .Lutf8_bad
  addq $3, %rdi
  subq $3, %rsi
  jmp .Lutf8_loop

.Lutf8_3byte_ed:
  cmpl $0x80, %ecx
  jb .Lutf8_bad
  cmpl $0x9f, %ecx
  ja .Lutf8_bad
  addq $3, %rdi
  subq $3, %rsi
  jmp .Lutf8_loop

.Lutf8_4byte:
  cmpq $4, %rsi
  jb .Lutf8_bad
  movzbl 1(%rdi), %ecx
  movzbl 2(%rdi), %edx
  andl $0xc0, %edx
  cmpl $0x80, %edx
  jne .Lutf8_bad
  movzbl 3(%rdi), %r8d
  andl $0xc0, %r8d
  cmpl $0x80, %r8d
  jne .Lutf8_bad
  cmpl $0xf0, %eax
  je .Lutf8_4byte_f0
  cmpl $0xf4, %eax
  je .Lutf8_4byte_f4
  andl $0xc0, %ecx
  cmpl $0x80, %ecx
  jne .Lutf8_bad
  addq $4, %rdi
  subq $4, %rsi
  jmp .Lutf8_loop

.Lutf8_4byte_f0:
  cmpl $0x90, %ecx
  jb .Lutf8_bad
  cmpl $0xbf, %ecx
  ja .Lutf8_bad
  addq $4, %rdi
  subq $4, %rsi
  jmp .Lutf8_loop

.Lutf8_4byte_f4:
  cmpl $0x80, %ecx
  jb .Lutf8_bad
  cmpl $0x8f, %ecx
  ja .Lutf8_bad
  addq $4, %rdi
  subq $4, %rsi
  jmp .Lutf8_loop

.Lutf8_ok:
  movl $1, %eax
  ret

.Lutf8_bad:
  xorl %eax, %eax
  ret
.size csg_asm_utf8_validate, .-csg_asm_utf8_validate

/* --------------------------------------------------------------------------
 * size_t csg_asm_varint_decode(uint64_t *out, const uint8_t *buf, size_t len)
 * rdi = out, rsi = buf, rdx = len
 * Protobuf3 unsigned varint decoder. Returns bytes consumed (1..10), or 0
 * on empty, truncated, or > 64-bit overflow.
 * -------------------------------------------------------------------------- */
.globl csg_asm_varint_decode
.type csg_asm_varint_decode, @function
csg_asm_varint_decode:
  testq %rdx, %rdx
  jz .Lvi_fail

  movl $10, %r8d
  cmpq $10, %rdx
  cmovb %rdx, %r8                   /* limit = min(len, 10) */

  xorq %rax, %rax                   /* val = 0 */
  xorl %ecx, %ecx                   /* shift = 0 */
  xorq %r9, %r9                     /* i = 0 */

.p2align 4
.Lvi_loop:
  movzbl (%rsi,%r9), %r10d
  cmpq $9, %r9
  jne .Lvi_acc
  cmpl $1, %r10d
  ja .Lvi_fail                      /* 10th byte > 0x01 overflows uint64 */
.Lvi_acc:
  movl %r10d, %r11d
  andl $0x7f, %r11d
  shlq %cl, %r11
  orq %r11, %rax
  testb $0x80, %r10b
  jz .Lvi_ok
  addl $7, %ecx
  incq %r9
  cmpq %r8, %r9
  jb .Lvi_loop

.Lvi_fail:
  xorl %eax, %eax
  ret

.Lvi_ok:
  movq %rax, (%rdi)
  leaq 1(%r9), %rax
  ret
.size csg_asm_varint_decode, .-csg_asm_varint_decode

/* --------------------------------------------------------------------------
 * const uint8_t *csg_asm_strcasestr_ascii(const uint8_t *haystack, size_t hlen,
 *                                         const uint8_t *needle, size_t nlen)
 * rdi = haystack, rsi = hlen, rdx = needle, rcx = nlen
 * AVX2 32-byte/iter case-insensitive ASCII substring search.
 * -------------------------------------------------------------------------- */
.globl csg_asm_strcasestr_ascii
.type csg_asm_strcasestr_ascii, @function
csg_asm_strcasestr_ascii:
  testq %rcx, %rcx
  jz .Lscs_match_start
  cmpq %rsi, %rcx
  ja .Lscs_null

  /* last_start = hlen - nlen */
  movq %rsi, %r8
  subq %rcx, %r8                    /* r8 = max valid start index */
  xorq %r9, %r9                     /* current start index i = 0 */

  /* Lowercase needle[0] into r10b; r11d = 0x20 if letter else 0 */
  movzbl (%rdx), %r10d
  xorl %r11d, %r11d
  leal -0x41(%r10), %eax
  cmpl $26, %eax
  jb .Lscs_n0_alpha
  leal -0x61(%r10), %eax
  cmpl $26, %eax
  jb .Lscs_n0_alpha_lo
  jmp .Lscs_n0_ready
.Lscs_n0_alpha:
  orl $0x20, %r10d
.Lscs_n0_alpha_lo:
  movl $0x20, %r11d
.Lscs_n0_ready:

  /* Check if we can use AVX2 (need at least 32 candidate positions) */
  cmpq $31, %r8
  jb .Lscs_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lscs_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  pushq %r8
  pushq %r9
  pushq %r10
  pushq %r11
  call csg_asm_caps
  popq %r11
  popq %r10
  popq %r9
  popq %r8
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi
.Lscs_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lscs_scalar

  vmovd %r10d, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* lowered needle[0] */
  vmovd %r11d, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* 0x20 if alpha else 0x00 */
  leaq -31(%r8), %rsi               /* last valid AVX2 start offset (i <= rsi) */

.p2align 4
.Lscs_avx2_loop:
  vmovdqu (%rdi,%r9), %ymm0
  vpor %ymm2, %ymm0, %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm0
  vpmovmskb %ymm0, %eax
  testl %eax, %eax
  jz .Lscs_avx2_next

.Lscs_avx2_bits:
  pushq %rbx
  pushq %r12
  movl %eax, %ebx                   /* candidate bitmask */
.Lscs_avx2_bit_loop:
  tzcnt %ebx, %r10d
  leaq (%r9,%r10), %r12             /* candidate start index */
  movq $1, %rax                     /* j = 1 (byte 0 already matched) */
  cmpq %rcx, %rax
  jae .Lscs_avx2_found
.Lscs_avx2_verify:
  pushq %rsi
  leaq (%r12,%rax), %rsi
  movzbl (%rdi,%rsi), %r10d
  movzbl (%rdx,%rax), %r11d
  leal -0x41(%r10), %esi
  cmpl $26, %esi
  jae .Lscs_av_a_ok
  orl $0x20, %r10d
.Lscs_av_a_ok:
  leal -0x41(%r11), %esi
  cmpl $26, %esi
  jae .Lscs_av_b_ok
  orl $0x20, %r11d
.Lscs_av_b_ok:
  popq %rsi
  cmpl %r11d, %r10d
  jne .Lscs_avx2_bit_next
  incq %rax
  cmpq %rcx, %rax
  jb .Lscs_avx2_verify
.Lscs_avx2_found:
  leaq (%rdi,%r12), %rax
  popq %r12
  popq %rbx
  vzeroupper
  ret

.Lscs_avx2_bit_next:
  leal -1(%rbx), %eax
  andl %eax, %ebx                   /* clear lowest set bit (no BMI1 required) */
  testl %ebx, %ebx
  jnz .Lscs_avx2_bit_loop
  popq %r12
  popq %rbx

.Lscs_avx2_next:
  addq $32, %r9
  cmpq %rsi, %r9
  jbe .Lscs_avx2_loop
  vzeroupper

.Lscs_scalar:
  cmpq %r8, %r9
  ja .Lscs_null
.p2align 4
.Lscs_scalar_loop:
  xorq %rax, %rax                   /* j = 0 */
.Lscs_sc_inner:
  leaq (%r9,%rax), %rsi
  movzbl (%rdi,%rsi), %r10d
  movzbl (%rdx,%rax), %r11d
  leal -0x41(%r10), %esi
  cmpl $26, %esi
  jae .Lscs_sc_a_ok
  orl $0x20, %r10d
.Lscs_sc_a_ok:
  leal -0x41(%r11), %esi
  cmpl $26, %esi
  jae .Lscs_sc_b_ok
  orl $0x20, %r11d
.Lscs_sc_b_ok:
  cmpl %r11d, %r10d
  jne .Lscs_sc_next
  incq %rax
  cmpq %rcx, %rax
  jb .Lscs_sc_inner
  leaq (%rdi,%r9), %rax
  ret
.Lscs_sc_next:
  incq %r9
  cmpq %r8, %r9
  jbe .Lscs_scalar_loop

.Lscs_null:
  xorl %eax, %eax
  ret

.Lscs_match_start:
  movq %rdi, %rax
  ret
.size csg_asm_strcasestr_ascii, .-csg_asm_strcasestr_ascii

.section .note.GNU-stack,"",@progbits

#endif /* defined(__x86_64__) */
