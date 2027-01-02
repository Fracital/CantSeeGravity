/* Hand-crafted x86_64 GAS assembly kernels for CantSeeGravity.
 * SysV AMD64 ABI, non-executable stack, CPUID runtime dispatch with scalar
 * x86_64 fallbacks for every SIMD/SHA-NI path.
 */

#if defined(__x86_64__)

.equ CSG_ASM_CAP_AVX2,  1
.equ CSG_ASM_CAP_SHANI, 2
.equ CSG_ASM_CAP_SSE42, 4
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

.section .note.GNU-stack,"",@progbits

#endif /* defined(__x86_64__) */
