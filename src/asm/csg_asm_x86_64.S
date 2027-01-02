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

.p2align 4
csg_crc32_ieee_t0:
  .long 0x00000000, 0x77073096, 0xee0e612c, 0x990951ba, 0x076dc419, 0x706af48f, 0xe963a535, 0x9e6495a3
  .long 0x0edb8832, 0x79dcb8a4, 0xe0d5e91e, 0x97d2d988, 0x09b64c2b, 0x7eb17cbd, 0xe7b82d07, 0x90bf1d91
  .long 0x1db71064, 0x6ab020f2, 0xf3b97148, 0x84be41de, 0x1adad47d, 0x6ddde4eb, 0xf4d4b551, 0x83d385c7
  .long 0x136c9856, 0x646ba8c0, 0xfd62f97a, 0x8a65c9ec, 0x14015c4f, 0x63066cd9, 0xfa0f3d63, 0x8d080df5
  .long 0x3b6e20c8, 0x4c69105e, 0xd56041e4, 0xa2677172, 0x3c03e4d1, 0x4b04d447, 0xd20d85fd, 0xa50ab56b
  .long 0x35b5a8fa, 0x42b2986c, 0xdbbbc9d6, 0xacbcf940, 0x32d86ce3, 0x45df5c75, 0xdcd60dcf, 0xabd13d59
  .long 0x26d930ac, 0x51de003a, 0xc8d75180, 0xbfd06116, 0x21b4f4b5, 0x56b3c423, 0xcfba9599, 0xb8bda50f
  .long 0x2802b89e, 0x5f058808, 0xc60cd9b2, 0xb10be924, 0x2f6f7c87, 0x58684c11, 0xc1611dab, 0xb6662d3d
  .long 0x76dc4190, 0x01db7106, 0x98d220bc, 0xefd5102a, 0x71b18589, 0x06b6b51f, 0x9fbfe4a5, 0xe8b8d433
  .long 0x7807c9a2, 0x0f00f934, 0x9609a88e, 0xe10e9818, 0x7f6a0dbb, 0x086d3d2d, 0x91646c97, 0xe6635c01
  .long 0x6b6b51f4, 0x1c6c6162, 0x856530d8, 0xf262004e, 0x6c0695ed, 0x1b01a57b, 0x8208f4c1, 0xf50fc457
  .long 0x65b0d9c6, 0x12b7e950, 0x8bbeb8ea, 0xfcb9887c, 0x62dd1ddf, 0x15da2d49, 0x8cd37cf3, 0xfbd44c65
  .long 0x4db26158, 0x3ab551ce, 0xa3bc0074, 0xd4bb30e2, 0x4adfa541, 0x3dd895d7, 0xa4d1c46d, 0xd3d6f4fb
  .long 0x4369e96a, 0x346ed9fc, 0xad678846, 0xda60b8d0, 0x44042d73, 0x33031de5, 0xaa0a4c5f, 0xdd0d7cc9
  .long 0x5005713c, 0x270241aa, 0xbe0b1010, 0xc90c2086, 0x5768b525, 0x206f85b3, 0xb966d409, 0xce61e49f
  .long 0x5edef90e, 0x29d9c998, 0xb0d09822, 0xc7d7a8b4, 0x59b33d17, 0x2eb40d81, 0xb7bd5c3b, 0xc0ba6cad
  .long 0xedb88320, 0x9abfb3b6, 0x03b6e20c, 0x74b1d29a, 0xead54739, 0x9dd277af, 0x04db2615, 0x73dc1683
  .long 0xe3630b12, 0x94643b84, 0x0d6d6a3e, 0x7a6a5aa8, 0xe40ecf0b, 0x9309ff9d, 0x0a00ae27, 0x7d079eb1
  .long 0xf00f9344, 0x8708a3d2, 0x1e01f268, 0x6906c2fe, 0xf762575d, 0x806567cb, 0x196c3671, 0x6e6b06e7
  .long 0xfed41b76, 0x89d32be0, 0x10da7a5a, 0x67dd4acc, 0xf9b9df6f, 0x8ebeeff9, 0x17b7be43, 0x60b08ed5
  .long 0xd6d6a3e8, 0xa1d1937e, 0x38d8c2c4, 0x4fdff252, 0xd1bb67f1, 0xa6bc5767, 0x3fb506dd, 0x48b2364b
  .long 0xd80d2bda, 0xaf0a1b4c, 0x36034af6, 0x41047a60, 0xdf60efc3, 0xa867df55, 0x316e8eef, 0x4669be79
  .long 0xcb61b38c, 0xbc66831a, 0x256fd2a0, 0x5268e236, 0xcc0c7795, 0xbb0b4703, 0x220216b9, 0x5505262f
  .long 0xc5ba3bbe, 0xb2bd0b28, 0x2bb45a92, 0x5cb36a04, 0xc2d7ffa7, 0xb5d0cf31, 0x2cd99e8b, 0x5bdeae1d
  .long 0x9b64c2b0, 0xec63f226, 0x756aa39c, 0x026d930a, 0x9c0906a9, 0xeb0e363f, 0x72076785, 0x05005713
  .long 0x95bf4a82, 0xe2b87a14, 0x7bb12bae, 0x0cb61b38, 0x92d28e9b, 0xe5d5be0d, 0x7cdcefb7, 0x0bdbdf21
  .long 0x86d3d2d4, 0xf1d4e242, 0x68ddb3f8, 0x1fda836e, 0x81be16cd, 0xf6b9265b, 0x6fb077e1, 0x18b74777
  .long 0x88085ae6, 0xff0f6a70, 0x66063bca, 0x11010b5c, 0x8f659eff, 0xf862ae69, 0x616bffd3, 0x166ccf45
  .long 0xa00ae278, 0xd70dd2ee, 0x4e048354, 0x3903b3c2, 0xa7672661, 0xd06016f7, 0x4969474d, 0x3e6e77db
  .long 0xaed16a4a, 0xd9d65adc, 0x40df0b66, 0x37d83bf0, 0xa9bcae53, 0xdebb9ec5, 0x47b2cf7f, 0x30b5ffe9
  .long 0xbdbdf21c, 0xcabac28a, 0x53b39330, 0x24b4a3a6, 0xbad03605, 0xcdd70693, 0x54de5729, 0x23d967bf
  .long 0xb3667a2e, 0xc4614ab8, 0x5d681b02, 0x2a6f2b94, 0xb40bbe37, 0xc30c8ea1, 0x5a05df1b, 0x2d02ef8d

.p2align 4
csg_crc32_ieee_t1:
  .long 0x00000000, 0x191b3141, 0x32366282, 0x2b2d53c3, 0x646cc504, 0x7d77f445, 0x565aa786, 0x4f4196c7
  .long 0xc8d98a08, 0xd1c2bb49, 0xfaefe88a, 0xe3f4d9cb, 0xacb54f0c, 0xb5ae7e4d, 0x9e832d8e, 0x87981ccf
  .long 0x4ac21251, 0x53d92310, 0x78f470d3, 0x61ef4192, 0x2eaed755, 0x37b5e614, 0x1c98b5d7, 0x05838496
  .long 0x821b9859, 0x9b00a918, 0xb02dfadb, 0xa936cb9a, 0xe6775d5d, 0xff6c6c1c, 0xd4413fdf, 0xcd5a0e9e
  .long 0x958424a2, 0x8c9f15e3, 0xa7b24620, 0xbea97761, 0xf1e8e1a6, 0xe8f3d0e7, 0xc3de8324, 0xdac5b265
  .long 0x5d5daeaa, 0x44469feb, 0x6f6bcc28, 0x7670fd69, 0x39316bae, 0x202a5aef, 0x0b07092c, 0x121c386d
  .long 0xdf4636f3, 0xc65d07b2, 0xed705471, 0xf46b6530, 0xbb2af3f7, 0xa231c2b6, 0x891c9175, 0x9007a034
  .long 0x179fbcfb, 0x0e848dba, 0x25a9de79, 0x3cb2ef38, 0x73f379ff, 0x6ae848be, 0x41c51b7d, 0x58de2a3c
  .long 0xf0794f05, 0xe9627e44, 0xc24f2d87, 0xdb541cc6, 0x94158a01, 0x8d0ebb40, 0xa623e883, 0xbf38d9c2
  .long 0x38a0c50d, 0x21bbf44c, 0x0a96a78f, 0x138d96ce, 0x5ccc0009, 0x45d73148, 0x6efa628b, 0x77e153ca
  .long 0xbabb5d54, 0xa3a06c15, 0x888d3fd6, 0x91960e97, 0xded79850, 0xc7cca911, 0xece1fad2, 0xf5facb93
  .long 0x7262d75c, 0x6b79e61d, 0x4054b5de, 0x594f849f, 0x160e1258, 0x0f152319, 0x243870da, 0x3d23419b
  .long 0x65fd6ba7, 0x7ce65ae6, 0x57cb0925, 0x4ed03864, 0x0191aea3, 0x188a9fe2, 0x33a7cc21, 0x2abcfd60
  .long 0xad24e1af, 0xb43fd0ee, 0x9f12832d, 0x8609b26c, 0xc94824ab, 0xd05315ea, 0xfb7e4629, 0xe2657768
  .long 0x2f3f79f6, 0x362448b7, 0x1d091b74, 0x04122a35, 0x4b53bcf2, 0x52488db3, 0x7965de70, 0x607eef31
  .long 0xe7e6f3fe, 0xfefdc2bf, 0xd5d0917c, 0xcccba03d, 0x838a36fa, 0x9a9107bb, 0xb1bc5478, 0xa8a76539
  .long 0x3b83984b, 0x2298a90a, 0x09b5fac9, 0x10aecb88, 0x5fef5d4f, 0x46f46c0e, 0x6dd93fcd, 0x74c20e8c
  .long 0xf35a1243, 0xea412302, 0xc16c70c1, 0xd8774180, 0x9736d747, 0x8e2de606, 0xa500b5c5, 0xbc1b8484
  .long 0x71418a1a, 0x685abb5b, 0x4377e898, 0x5a6cd9d9, 0x152d4f1e, 0x0c367e5f, 0x271b2d9c, 0x3e001cdd
  .long 0xb9980012, 0xa0833153, 0x8bae6290, 0x92b553d1, 0xddf4c516, 0xc4eff457, 0xefc2a794, 0xf6d996d5
  .long 0xae07bce9, 0xb71c8da8, 0x9c31de6b, 0x852aef2a, 0xca6b79ed, 0xd37048ac, 0xf85d1b6f, 0xe1462a2e
  .long 0x66de36e1, 0x7fc507a0, 0x54e85463, 0x4df36522, 0x02b2f3e5, 0x1ba9c2a4, 0x30849167, 0x299fa026
  .long 0xe4c5aeb8, 0xfdde9ff9, 0xd6f3cc3a, 0xcfe8fd7b, 0x80a96bbc, 0x99b25afd, 0xb29f093e, 0xab84387f
  .long 0x2c1c24b0, 0x350715f1, 0x1e2a4632, 0x07317773, 0x4870e1b4, 0x516bd0f5, 0x7a468336, 0x635db277
  .long 0xcbfad74e, 0xd2e1e60f, 0xf9ccb5cc, 0xe0d7848d, 0xaf96124a, 0xb68d230b, 0x9da070c8, 0x84bb4189
  .long 0x03235d46, 0x1a386c07, 0x31153fc4, 0x280e0e85, 0x674f9842, 0x7e54a903, 0x5579fac0, 0x4c62cb81
  .long 0x8138c51f, 0x9823f45e, 0xb30ea79d, 0xaa1596dc, 0xe554001b, 0xfc4f315a, 0xd7626299, 0xce7953d8
  .long 0x49e14f17, 0x50fa7e56, 0x7bd72d95, 0x62cc1cd4, 0x2d8d8a13, 0x3496bb52, 0x1fbbe891, 0x06a0d9d0
  .long 0x5e7ef3ec, 0x4765c2ad, 0x6c48916e, 0x7553a02f, 0x3a1236e8, 0x230907a9, 0x0824546a, 0x113f652b
  .long 0x96a779e4, 0x8fbc48a5, 0xa4911b66, 0xbd8a2a27, 0xf2cbbce0, 0xebd08da1, 0xc0fdde62, 0xd9e6ef23
  .long 0x14bce1bd, 0x0da7d0fc, 0x268a833f, 0x3f91b27e, 0x70d024b9, 0x69cb15f8, 0x42e6463b, 0x5bfd777a
  .long 0xdc656bb5, 0xc57e5af4, 0xee530937, 0xf7483876, 0xb809aeb1, 0xa1129ff0, 0x8a3fcc33, 0x9324fd72

.p2align 4
csg_crc32_ieee_t2:
  .long 0x00000000, 0x01c26a37, 0x0384d46e, 0x0246be59, 0x0709a8dc, 0x06cbc2eb, 0x048d7cb2, 0x054f1685
  .long 0x0e1351b8, 0x0fd13b8f, 0x0d9785d6, 0x0c55efe1, 0x091af964, 0x08d89353, 0x0a9e2d0a, 0x0b5c473d
  .long 0x1c26a370, 0x1de4c947, 0x1fa2771e, 0x1e601d29, 0x1b2f0bac, 0x1aed619b, 0x18abdfc2, 0x1969b5f5
  .long 0x1235f2c8, 0x13f798ff, 0x11b126a6, 0x10734c91, 0x153c5a14, 0x14fe3023, 0x16b88e7a, 0x177ae44d
  .long 0x384d46e0, 0x398f2cd7, 0x3bc9928e, 0x3a0bf8b9, 0x3f44ee3c, 0x3e86840b, 0x3cc03a52, 0x3d025065
  .long 0x365e1758, 0x379c7d6f, 0x35dac336, 0x3418a901, 0x3157bf84, 0x3095d5b3, 0x32d36bea, 0x331101dd
  .long 0x246be590, 0x25a98fa7, 0x27ef31fe, 0x262d5bc9, 0x23624d4c, 0x22a0277b, 0x20e69922, 0x2124f315
  .long 0x2a78b428, 0x2bbade1f, 0x29fc6046, 0x283e0a71, 0x2d711cf4, 0x2cb376c3, 0x2ef5c89a, 0x2f37a2ad
  .long 0x709a8dc0, 0x7158e7f7, 0x731e59ae, 0x72dc3399, 0x7793251c, 0x76514f2b, 0x7417f172, 0x75d59b45
  .long 0x7e89dc78, 0x7f4bb64f, 0x7d0d0816, 0x7ccf6221, 0x798074a4, 0x78421e93, 0x7a04a0ca, 0x7bc6cafd
  .long 0x6cbc2eb0, 0x6d7e4487, 0x6f38fade, 0x6efa90e9, 0x6bb5866c, 0x6a77ec5b, 0x68315202, 0x69f33835
  .long 0x62af7f08, 0x636d153f, 0x612bab66, 0x60e9c151, 0x65a6d7d4, 0x6464bde3, 0x662203ba, 0x67e0698d
  .long 0x48d7cb20, 0x4915a117, 0x4b531f4e, 0x4a917579, 0x4fde63fc, 0x4e1c09cb, 0x4c5ab792, 0x4d98dda5
  .long 0x46c49a98, 0x4706f0af, 0x45404ef6, 0x448224c1, 0x41cd3244, 0x400f5873, 0x4249e62a, 0x438b8c1d
  .long 0x54f16850, 0x55330267, 0x5775bc3e, 0x56b7d609, 0x53f8c08c, 0x523aaabb, 0x507c14e2, 0x51be7ed5
  .long 0x5ae239e8, 0x5b2053df, 0x5966ed86, 0x58a487b1, 0x5deb9134, 0x5c29fb03, 0x5e6f455a, 0x5fad2f6d
  .long 0xe1351b80, 0xe0f771b7, 0xe2b1cfee, 0xe373a5d9, 0xe63cb35c, 0xe7fed96b, 0xe5b86732, 0xe47a0d05
  .long 0xef264a38, 0xeee4200f, 0xeca29e56, 0xed60f461, 0xe82fe2e4, 0xe9ed88d3, 0xebab368a, 0xea695cbd
  .long 0xfd13b8f0, 0xfcd1d2c7, 0xfe976c9e, 0xff5506a9, 0xfa1a102c, 0xfbd87a1b, 0xf99ec442, 0xf85cae75
  .long 0xf300e948, 0xf2c2837f, 0xf0843d26, 0xf1465711, 0xf4094194, 0xf5cb2ba3, 0xf78d95fa, 0xf64fffcd
  .long 0xd9785d60, 0xd8ba3757, 0xdafc890e, 0xdb3ee339, 0xde71f5bc, 0xdfb39f8b, 0xddf521d2, 0xdc374be5
  .long 0xd76b0cd8, 0xd6a966ef, 0xd4efd8b6, 0xd52db281, 0xd062a404, 0xd1a0ce33, 0xd3e6706a, 0xd2241a5d
  .long 0xc55efe10, 0xc49c9427, 0xc6da2a7e, 0xc7184049, 0xc25756cc, 0xc3953cfb, 0xc1d382a2, 0xc011e895
  .long 0xcb4dafa8, 0xca8fc59f, 0xc8c97bc6, 0xc90b11f1, 0xcc440774, 0xcd866d43, 0xcfc0d31a, 0xce02b92d
  .long 0x91af9640, 0x906dfc77, 0x922b422e, 0x93e92819, 0x96a63e9c, 0x976454ab, 0x9522eaf2, 0x94e080c5
  .long 0x9fbcc7f8, 0x9e7eadcf, 0x9c381396, 0x9dfa79a1, 0x98b56f24, 0x99770513, 0x9b31bb4a, 0x9af3d17d
  .long 0x8d893530, 0x8c4b5f07, 0x8e0de15e, 0x8fcf8b69, 0x8a809dec, 0x8b42f7db, 0x89044982, 0x88c623b5
  .long 0x839a6488, 0x82580ebf, 0x801eb0e6, 0x81dcdad1, 0x8493cc54, 0x8551a663, 0x8717183a, 0x86d5720d
  .long 0xa9e2d0a0, 0xa820ba97, 0xaa6604ce, 0xaba46ef9, 0xaeeb787c, 0xaf29124b, 0xad6fac12, 0xacadc625
  .long 0xa7f18118, 0xa633eb2f, 0xa4755576, 0xa5b73f41, 0xa0f829c4, 0xa13a43f3, 0xa37cfdaa, 0xa2be979d
  .long 0xb5c473d0, 0xb40619e7, 0xb640a7be, 0xb782cd89, 0xb2cddb0c, 0xb30fb13b, 0xb1490f62, 0xb08b6555
  .long 0xbbd72268, 0xba15485f, 0xb853f606, 0xb9919c31, 0xbcde8ab4, 0xbd1ce083, 0xbf5a5eda, 0xbe9834ed

.p2align 4
csg_crc32_ieee_t3:
  .long 0x00000000, 0xb8bc6765, 0xaa09c88b, 0x12b5afee, 0x8f629757, 0x37def032, 0x256b5fdc, 0x9dd738b9
  .long 0xc5b428ef, 0x7d084f8a, 0x6fbde064, 0xd7018701, 0x4ad6bfb8, 0xf26ad8dd, 0xe0df7733, 0x58631056
  .long 0x5019579f, 0xe8a530fa, 0xfa109f14, 0x42acf871, 0xdf7bc0c8, 0x67c7a7ad, 0x75720843, 0xcdce6f26
  .long 0x95ad7f70, 0x2d111815, 0x3fa4b7fb, 0x8718d09e, 0x1acfe827, 0xa2738f42, 0xb0c620ac, 0x087a47c9
  .long 0xa032af3e, 0x188ec85b, 0x0a3b67b5, 0xb28700d0, 0x2f503869, 0x97ec5f0c, 0x8559f0e2, 0x3de59787
  .long 0x658687d1, 0xdd3ae0b4, 0xcf8f4f5a, 0x7733283f, 0xeae41086, 0x525877e3, 0x40edd80d, 0xf851bf68
  .long 0xf02bf8a1, 0x48979fc4, 0x5a22302a, 0xe29e574f, 0x7f496ff6, 0xc7f50893, 0xd540a77d, 0x6dfcc018
  .long 0x359fd04e, 0x8d23b72b, 0x9f9618c5, 0x272a7fa0, 0xbafd4719, 0x0241207c, 0x10f48f92, 0xa848e8f7
  .long 0x9b14583d, 0x23a83f58, 0x311d90b6, 0x89a1f7d3, 0x1476cf6a, 0xaccaa80f, 0xbe7f07e1, 0x06c36084
  .long 0x5ea070d2, 0xe61c17b7, 0xf4a9b859, 0x4c15df3c, 0xd1c2e785, 0x697e80e0, 0x7bcb2f0e, 0xc377486b
  .long 0xcb0d0fa2, 0x73b168c7, 0x6104c729, 0xd9b8a04c, 0x446f98f5, 0xfcd3ff90, 0xee66507e, 0x56da371b
  .long 0x0eb9274d, 0xb6054028, 0xa4b0efc6, 0x1c0c88a3, 0x81dbb01a, 0x3967d77f, 0x2bd27891, 0x936e1ff4
  .long 0x3b26f703, 0x839a9066, 0x912f3f88, 0x299358ed, 0xb4446054, 0x0cf80731, 0x1e4da8df, 0xa6f1cfba
  .long 0xfe92dfec, 0x462eb889, 0x549b1767, 0xec277002, 0x71f048bb, 0xc94c2fde, 0xdbf98030, 0x6345e755
  .long 0x6b3fa09c, 0xd383c7f9, 0xc1366817, 0x798a0f72, 0xe45d37cb, 0x5ce150ae, 0x4e54ff40, 0xf6e89825
  .long 0xae8b8873, 0x1637ef16, 0x048240f8, 0xbc3e279d, 0x21e91f24, 0x99557841, 0x8be0d7af, 0x335cb0ca
  .long 0xed59b63b, 0x55e5d15e, 0x47507eb0, 0xffec19d5, 0x623b216c, 0xda874609, 0xc832e9e7, 0x708e8e82
  .long 0x28ed9ed4, 0x9051f9b1, 0x82e4565f, 0x3a58313a, 0xa78f0983, 0x1f336ee6, 0x0d86c108, 0xb53aa66d
  .long 0xbd40e1a4, 0x05fc86c1, 0x1749292f, 0xaff54e4a, 0x322276f3, 0x8a9e1196, 0x982bbe78, 0x2097d91d
  .long 0x78f4c94b, 0xc048ae2e, 0xd2fd01c0, 0x6a4166a5, 0xf7965e1c, 0x4f2a3979, 0x5d9f9697, 0xe523f1f2
  .long 0x4d6b1905, 0xf5d77e60, 0xe762d18e, 0x5fdeb6eb, 0xc2098e52, 0x7ab5e937, 0x680046d9, 0xd0bc21bc
  .long 0x88df31ea, 0x3063568f, 0x22d6f961, 0x9a6a9e04, 0x07bda6bd, 0xbf01c1d8, 0xadb46e36, 0x15080953
  .long 0x1d724e9a, 0xa5ce29ff, 0xb77b8611, 0x0fc7e174, 0x9210d9cd, 0x2aacbea8, 0x38191146, 0x80a57623
  .long 0xd8c66675, 0x607a0110, 0x72cfaefe, 0xca73c99b, 0x57a4f122, 0xef189647, 0xfdad39a9, 0x45115ecc
  .long 0x764dee06, 0xcef18963, 0xdc44268d, 0x64f841e8, 0xf92f7951, 0x41931e34, 0x5326b1da, 0xeb9ad6bf
  .long 0xb3f9c6e9, 0x0b45a18c, 0x19f00e62, 0xa14c6907, 0x3c9b51be, 0x842736db, 0x96929935, 0x2e2efe50
  .long 0x2654b999, 0x9ee8defc, 0x8c5d7112, 0x34e11677, 0xa9362ece, 0x118a49ab, 0x033fe645, 0xbb838120
  .long 0xe3e09176, 0x5b5cf613, 0x49e959fd, 0xf1553e98, 0x6c820621, 0xd43e6144, 0xc68bceaa, 0x7e37a9cf
  .long 0xd67f4138, 0x6ec3265d, 0x7c7689b3, 0xc4caeed6, 0x591dd66f, 0xe1a1b10a, 0xf3141ee4, 0x4ba87981
  .long 0x13cb69d7, 0xab770eb2, 0xb9c2a15c, 0x017ec639, 0x9ca9fe80, 0x241599e5, 0x36a0360b, 0x8e1c516e
  .long 0x866616a7, 0x3eda71c2, 0x2c6fde2c, 0x94d3b949, 0x090481f0, 0xb1b8e695, 0xa30d497b, 0x1bb12e1e
  .long 0x43d23e48, 0xfb6e592d, 0xe9dbf6c3, 0x516791a6, 0xccb0a91f, 0x740cce7a, 0x66b96194, 0xde0506f1

.p2align 4
csg_url_unreserved_lut:
  /* 0x00..0x1f */
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  /* 0x20..0x2f: '-' (0x2d) and '.' (0x2e) are unreserved */
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,0,0,2
  /* 0x30..0x3f: '0'..'9' */
  .byte 0,0,0,0,0,0,0,0,0,0,2,2,2,2,2,2
  /* 0x40..0x4f: 'A'..'O' */
  .byte 2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
  /* 0x50..0x5f: 'P'..'Z' and '_' (0x5f) */
  .byte 0,0,0,0,0,0,0,0,0,0,0,2,2,2,2,0
  /* 0x60..0x6f: 'a'..'o' */
  .byte 2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
  /* 0x70..0x7f: 'p'..'z' and '~' (0x7e) */
  .byte 0,0,0,0,0,0,0,0,0,0,0,2,2,2,0,2
  /* 0x80..0xff */
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2
  .byte 2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2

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

/* --------------------------------------------------------------------------
 * size_t csg_asm_varint_encode(uint8_t *dst, uint64_t val)
 * rdi = dst, rsi = val
 * Protobuf3 unsigned LEB128 varint encoder. Writes 1..10 bytes, returns count.
 * -------------------------------------------------------------------------- */
.globl csg_asm_varint_encode
.type csg_asm_varint_encode, @function
csg_asm_varint_encode:
  movq %rdi, %rcx
.p2align 4
.Lve_loop:
  cmpq $0x80, %rsi
  jb .Lve_last
  movl %esi, %eax
  orl $0x80, %eax
  movb %al, (%rdi)
  incq %rdi
  shrq $7, %rsi
  jmp .Lve_loop
.Lve_last:
  movb %sil, (%rdi)
  subq %rcx, %rdi
  leaq 1(%rdi), %rax
  ret
.size csg_asm_varint_encode, .-csg_asm_varint_encode

/* --------------------------------------------------------------------------
 * ptrdiff_t csg_asm_connect_frame_peek(const uint8_t *buf, size_t len,
 *                                      uint8_t *out_flags,
 *                                      uint32_t *out_payload_len)
 * rdi = buf, rsi = len, rdx = out_flags, rcx = out_payload_len
 * Returns 0 if len < 5, -1 if (flags & 0xfc) != 0 or payload_len > 0x7ffffffa,
 * else 5 + payload_len.
 * -------------------------------------------------------------------------- */
.globl csg_asm_connect_frame_peek
.type csg_asm_connect_frame_peek, @function
csg_asm_connect_frame_peek:
  cmpq $5, %rsi
  jb .Lcfp_need_more
  movzbl 0(%rdi), %r8d
  testb $0xfc, %r8b
  jnz .Lcfp_invalid
  movl 1(%rdi), %eax
  bswapl %eax
  cmpl $0x7ffffffa, %eax
  ja .Lcfp_invalid
  testq %rdx, %rdx
  jz .Lcfp_no_flags
  movb %r8b, (%rdx)
.Lcfp_no_flags:
  testq %rcx, %rcx
  jz .Lcfp_no_len
  movl %eax, (%rcx)
.Lcfp_no_len:
  addq $5, %rax
  ret
.Lcfp_need_more:
  xorl %eax, %eax
  ret
.Lcfp_invalid:
  movq $-1, %rax
  ret
.size csg_asm_connect_frame_peek, .-csg_asm_connect_frame_peek

/* --------------------------------------------------------------------------
 * size_t csg_asm_sse_find_event_end(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32B/iter scan for "\n\n" or "\r\n\r\n", returning byte offset
 * immediately after the delimiter, or SIZE_MAX if not found.
 * -------------------------------------------------------------------------- */
.globl csg_asm_sse_find_event_end
.type csg_asm_sse_find_event_end, @function
csg_asm_sse_find_event_end:
  xorq %rcx, %rcx
  cmpq $2, %rsi
  jb .Lsee_not_found

  cmpq $35, %rsi
  jb .Lsee_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lsee_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  popq %rsi
  popq %rdi
  xorq %rcx, %rcx

.Lsee_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lsee_scalar

  movl $0x0d, %eax
  vmovd %eax, %xmm6
  vpbroadcastb %xmm6, %ymm6         /* all '\r' */
  movl $0x0a, %eax
  vmovd %eax, %xmm7
  vpbroadcastb %xmm7, %ymm7         /* all '\n' */
  leaq -35(%rsi), %r8               /* last valid AVX2 start offset */

.p2align 4
.Lsee_avx2_loop:
  vmovdqu 0(%rdi,%rcx), %ymm0
  vmovdqu 1(%rdi,%rcx), %ymm1
  vpcmpeqb %ymm7, %ymm0, %ymm4      /* b[i] == '\n' */
  vpcmpeqb %ymm7, %ymm1, %ymm5      /* b[i+1] == '\n' */
  vpand %ymm5, %ymm4, %ymm2         /* "\n\n" */
  vpcmpeqb %ymm6, %ymm0, %ymm4      /* b[i] == '\r' */
  vpand %ymm5, %ymm4, %ymm4         /* "\r\n" */
  vmovdqu 2(%rdi,%rcx), %ymm0
  vmovdqu 3(%rdi,%rcx), %ymm1
  vpcmpeqb %ymm6, %ymm0, %ymm0      /* b[i+2] == '\r' */
  vpcmpeqb %ymm7, %ymm1, %ymm1      /* b[i+3] == '\n' */
  vpand %ymm1, %ymm0, %ymm0         /* "\r\n" at +2 */
  vpand %ymm0, %ymm4, %ymm4         /* "\r\n\r\n" */
  vpor %ymm4, %ymm2, %ymm0
  vpmovmskb %ymm0, %eax
  testl %eax, %eax
  jnz .Lsee_avx2_hit
  addq $32, %rcx
  cmpq %r8, %rcx
  jbe .Lsee_avx2_loop
  vzeroupper
  jmp .Lsee_scalar

.Lsee_avx2_hit:
  vpmovmskb %ymm2, %r9d             /* "\n\n" mask */
  vpmovmskb %ymm4, %r10d            /* "\r\n\r\n" mask */
  vzeroupper
  movq $-1, %rax
  testl %r9d, %r9d
  jz .Lsee_check_crlf2
  tzcnt %r9d, %r9d
  leaq 2(%rcx,%r9), %rax
.Lsee_check_crlf2:
  testl %r10d, %r10d
  jz .Lsee_ret
  tzcnt %r10d, %r10d
  leaq 4(%rcx,%r10), %rdx
  cmpq %rax, %rdx
  cmovbq %rdx, %rax
.Lsee_ret:
  ret

.Lsee_scalar:
  leaq -1(%rsi), %r8                /* i + 1 < len */
  cmpq %r8, %rcx
  jae .Lsee_not_found
.p2align 4
.Lsee_scalar_loop:
  movzbl (%rdi,%rcx), %eax
  cmpb $0x0a, %al
  jne .Lsee_sc_cr
  cmpb $0x0a, 1(%rdi,%rcx)
  jne .Lsee_sc_next
  leaq 2(%rcx), %rax
  ret
.Lsee_sc_cr:
  cmpb $0x0d, %al
  jne .Lsee_sc_next
  leaq 3(%rcx), %rdx
  cmpq %rsi, %rdx
  jae .Lsee_sc_next
  cmpb $0x0a, 1(%rdi,%rcx)
  jne .Lsee_sc_next
  cmpb $0x0d, 2(%rdi,%rcx)
  jne .Lsee_sc_next
  cmpb $0x0a, 3(%rdi,%rcx)
  jne .Lsee_sc_next
  leaq 4(%rcx), %rax
  ret
.Lsee_sc_next:
  incq %rcx
  cmpq %r8, %rcx
  jb .Lsee_scalar_loop

.Lsee_not_found:
  movq $-1, %rax
  ret
.size csg_asm_sse_find_event_end, .-csg_asm_sse_find_event_end

/* --------------------------------------------------------------------------
 * int csg_asm_memeq_avx2(const uint8_t *a, const uint8_t *b, size_t len)
 * rdi = a, rsi = b, rdx = len
 * Fast non-secret equality check (early exit on mismatch). Returns 1 or 0.
 * -------------------------------------------------------------------------- */
.globl csg_asm_memeq_avx2
.type csg_asm_memeq_avx2, @function
csg_asm_memeq_avx2:
  testq %rdx, %rdx
  jz .Lmeq_equal

  cmpq $32, %rdx
  jb .Lmeq_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lmeq_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lmeq_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lmeq_scalar

.p2align 4
.Lmeq_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpcmpeqb (%rsi), %ymm0, %ymm0
  vpmovmskb %ymm0, %eax
  cmpl $-1, %eax
  jne .Lmeq_avx2_ne
  addq $32, %rdi
  addq $32, %rsi
  subq $32, %rdx
  cmpq $32, %rdx
  jae .Lmeq_avx2_loop
  vzeroupper
  jmp .Lmeq_scalar

.Lmeq_avx2_ne:
  vzeroupper
  xorl %eax, %eax
  ret

.Lmeq_scalar:
  cmpq $8, %rdx
  jb .Lmeq_tail4
.p2align 4
.Lmeq_qword_loop:
  movq (%rdi), %rax
  cmpq (%rsi), %rax
  jne .Lmeq_ne
  addq $8, %rdi
  addq $8, %rsi
  subq $8, %rdx
  cmpq $8, %rdx
  jae .Lmeq_qword_loop

.Lmeq_tail4:
  cmpq $4, %rdx
  jb .Lmeq_tail1
  movl (%rdi), %eax
  cmpl (%rsi), %eax
  jne .Lmeq_ne
  addq $4, %rdi
  addq $4, %rsi
  subq $4, %rdx

.Lmeq_tail1:
  testq %rdx, %rdx
  jz .Lmeq_equal
.Lmeq_byte_loop:
  movzbl (%rdi), %eax
  cmpb (%rsi), %al
  jne .Lmeq_ne
  incq %rdi
  incq %rsi
  decq %rdx
  jnz .Lmeq_byte_loop

.Lmeq_equal:
  movl $1, %eax
  ret

.Lmeq_ne:
  xorl %eax, %eax
  ret
.size csg_asm_memeq_avx2, .-csg_asm_memeq_avx2

/* --------------------------------------------------------------------------
 * size_t csg_asm_json_escape_len(const uint8_t *src, size_t len)
 * rdi = src, rsi = len
 * AVX2 32B fast path for clean printable ASCII. Exact escaped byte length:
 * '"', '\\', '\b', '\f', '\n', '\r', '\t' -> 2 bytes; other < 0x20 -> 6 bytes.
 * -------------------------------------------------------------------------- */
.globl csg_asm_json_escape_len
.type csg_asm_json_escape_len, @function
csg_asm_json_escape_len:
  movq %rsi, %r8                    /* total = len (add extra bytes per escape) */
  testq %rsi, %rsi
  jz .Ljel_done

  movl $0x3700, %r9d                /* bitmask for \b(8) \t(9) \n(10) \f(12) \r(13) */

  cmpq $32, %rsi
  jb .Ljel_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Ljel_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %r8
  pushq %r9
  call csg_asm_caps
  popq %r9
  popq %r8
  popq %rsi
  popq %rdi

.Ljel_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Ljel_scalar

  movl $0x1f, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* 0x1f threshold */
  movl $0x22, %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* '"' */
  movl $0x5c, %eax
  vmovd %eax, %xmm3
  vpbroadcastb %xmm3, %ymm3         /* '\\' */

.p2align 4
.Ljel_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpminub %ymm1, %ymm0, %ymm4
  vpcmpeqb %ymm0, %ymm4, %ymm4      /* unsigned c <= 0x1f */
  vpcmpeqb %ymm2, %ymm0, %ymm5      /* c == '"' */
  vpor %ymm5, %ymm4, %ymm4
  vpcmpeqb %ymm3, %ymm0, %ymm5      /* c == '\\' */
  vpor %ymm5, %ymm4, %ymm4
  vpmovmskb %ymm4, %eax
  testl %eax, %eax
  jnz .Ljel_avx2_escapes
.Ljel_avx2_next:
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Ljel_avx2_loop
  vzeroupper
  jmp .Ljel_scalar

.Ljel_avx2_escapes:
  tzcnt %eax, %ecx
  movzbl (%rdi,%rcx), %edx
  cmpb $0x20, %dl
  jae .Ljel_avx2_add1
  btl %edx, %r9d
  jc .Ljel_avx2_add1
  addq $5, %r8                      /* \u00xx: 6 - 1 = +5 */
  jmp .Ljel_avx2_clear_bit
.Ljel_avx2_add1:
  incq %r8                          /* 2-byte escape: 2 - 1 = +1 */
.Ljel_avx2_clear_bit:
  leal -1(%rax), %edx
  andl %edx, %eax
  jnz .Ljel_avx2_escapes
  jmp .Ljel_avx2_next

.Ljel_scalar:
  testq %rsi, %rsi
  jz .Ljel_done
.p2align 4
.Ljel_sc_loop:
  movzbl (%rdi), %eax
  cmpb $0x22, %al
  je .Ljel_sc_add1
  cmpb $0x5c, %al
  je .Ljel_sc_add1
  cmpb $0x20, %al
  jae .Ljel_sc_next
  btl %eax, %r9d
  jc .Ljel_sc_add1
  addq $5, %r8
  jmp .Ljel_sc_next
.Ljel_sc_add1:
  incq %r8
.Ljel_sc_next:
  incq %rdi
  decq %rsi
  jnz .Ljel_sc_loop

.Ljel_done:
  movq %r8, %rax
  ret
.size csg_asm_json_escape_len, .-csg_asm_json_escape_len

/* --------------------------------------------------------------------------
 * uint32_t csg_asm_crc32_ieee(uint32_t init, const uint8_t *buf, size_t len)
 * edi = init, rsi = buf, rdx = len
 * IEEE 802.3 CRC-32 (poly 0xEDB88320), slice-by-4 lookup table.
 * Standard init=0 / xorout=~crc so crc32_ieee(0, "123456789", 9) == 0xCBF43926.
 * -------------------------------------------------------------------------- */
.globl csg_asm_crc32_ieee
.type csg_asm_crc32_ieee, @function
csg_asm_crc32_ieee:
  movl %edi, %eax
  notl %eax
  leaq csg_crc32_ieee_t0(%rip), %r8

  cmpq $4, %rdx
  jb .Lci_tail

.p2align 4
.Lci_loop4:
  xorl (%rsi), %eax
  movzbl %al, %ecx
  movl %eax, %r9d
  shrl $8, %r9d
  movzbl %r9b, %r9d
  movl %eax, %r10d
  shrl $16, %r10d
  movzbl %r10b, %r11d
  shrl $24, %eax
  movl 3072(%r8,%rcx,4), %ecx       /* t3[b0] */
  xorl 2048(%r8,%r9,4), %ecx        /* t2[b1] */
  xorl 1024(%r8,%r11,4), %ecx       /* t1[b2] */
  xorl 0(%r8,%rax,4), %ecx          /* t0[b3] */
  movl %ecx, %eax
  addq $4, %rsi
  subq $4, %rdx
  cmpq $4, %rdx
  jae .Lci_loop4

.Lci_tail:
  testq %rdx, %rdx
  jz .Lci_done
.Lci_byte_loop:
  movzbl (%rsi), %ecx
  xorl %eax, %ecx
  movzbl %cl, %ecx
  shrl $8, %eax
  xorl 0(%r8,%rcx,4), %eax
  incq %rsi
  decq %rdx
  jnz .Lci_byte_loop

.Lci_done:
  notl %eax
  ret
.size csg_asm_crc32_ieee, .-csg_asm_crc32_ieee

/* --------------------------------------------------------------------------
 * uint64_t csg_asm_fnv1a64(uint64_t init, const uint8_t *buf, size_t len)
 * rdi = init, rsi = buf, rdx = len
 * FNV-1a 64-bit hash with caller-supplied init (offset basis is
 * 0xcbf29ce484222325ULL) and prime 0x100000001b3ULL.
 * -------------------------------------------------------------------------- */
.globl csg_asm_fnv1a64
.type csg_asm_fnv1a64, @function
csg_asm_fnv1a64:
  movq %rdi, %rax
  testq %rdx, %rdx
  jz .Lfnv64_done
  movabsq $0x100000001b3, %rcx

.p2align 4
.Lfnv64_loop:
  movzbl (%rsi), %r8d
  xorq %r8, %rax
  imulq %rcx, %rax
  incq %rsi
  decq %rdx
  jnz .Lfnv64_loop

.Lfnv64_done:
  ret
.size csg_asm_fnv1a64, .-csg_asm_fnv1a64

/* --------------------------------------------------------------------------
 * void csg_asm_ascii_upper(uint8_t *dst, const uint8_t *src, size_t len)
 * rdi = dst, rsi = src, rdx = len
 * Branchless AVX2 32B/iter ASCII uppercase ('a'..'z' -> 'A'..'Z');
 * supports in-place dst == src.
 * -------------------------------------------------------------------------- */
.globl csg_asm_ascii_upper
.type csg_asm_ascii_upper, @function
csg_asm_ascii_upper:
  testq %rdx, %rdx
  jz .Lupper_done

  cmpq $32, %rdx
  jb .Lupper_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lupper_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi

.Lupper_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lupper_scalar

  movl $0x1f, %eax                  /* 128 - 'a' */
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1
  movl $0x9a, %eax                  /* -102 signed: ('z' + 0x1f + 1) */
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2
  movl $0x20, %eax
  vmovd %eax, %xmm3
  vpbroadcastb %xmm3, %ymm3

.p2align 4
.Lupper_avx2_loop:
  vmovdqu (%rsi), %ymm0
  vpaddb %ymm1, %ymm0, %ymm4        /* maps 'a'..'z' to -128..-103 */
  vpcmpgtb %ymm4, %ymm2, %ymm4      /* 0xff where -102 > shifted */
  vpand %ymm3, %ymm4, %ymm4         /* 0x20 where 'a'..'z' */
  vpxor %ymm4, %ymm0, %ymm0         /* clear bit 5 for 'a'..'z' */
  vmovdqu %ymm0, (%rdi)
  addq $32, %rsi
  addq $32, %rdi
  subq $32, %rdx
  cmpq $32, %rdx
  jae .Lupper_avx2_loop
  vzeroupper

.Lupper_scalar:
  testq %rdx, %rdx
  jz .Lupper_done
.p2align 4
.Lupper_scalar_loop:
  movzbl (%rsi), %eax
  leal -0x61(%rax), %ecx
  cmpb $26, %cl
  sbbl %ecx, %ecx
  andl $0x20, %ecx
  xorl %ecx, %eax
  movb %al, (%rdi)
  incq %rsi
  incq %rdi
  decq %rdx
  jnz .Lupper_scalar_loop

.Lupper_done:
  ret
.size csg_asm_ascii_upper, .-csg_asm_ascii_upper

/* --------------------------------------------------------------------------
 * size_t csg_asm_count_byte(const uint8_t *buf, size_t len, uint8_t byte)
 * rdi = buf, rsi = len, edx = byte
 * AVX2 32B/iter byte frequency count using vpcmpeqb + vpmovmskb + popcntl.
 * -------------------------------------------------------------------------- */
.globl csg_asm_count_byte
.type csg_asm_count_byte, @function
csg_asm_count_byte:
  xorq %r8, %r8                     /* count = 0 */
  testq %rsi, %rsi
  jz .Lcntb_done

  cmpq $32, %rsi
  jb .Lcntb_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lcntb_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi
  xorq %r8, %r8

.Lcntb_check_avx2:
  movl %eax, %ecx
  andl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %ecx
  cmpl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %ecx
  jne .Lcntb_scalar

  movzbl %dl, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1

.p2align 4
.Lcntb_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm0
  vpmovmskb %ymm0, %eax
  popcntl %eax, %eax
  addq %rax, %r8
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lcntb_avx2_loop
  vzeroupper

.Lcntb_scalar:
  testq %rsi, %rsi
  jz .Lcntb_done
  movzbl %dl, %edx
.p2align 4
.Lcntb_sc_loop:
  movzbl (%rdi), %eax
  xorl %ecx, %ecx
  cmpl %edx, %eax
  sete %cl
  addq %rcx, %r8
  incq %rdi
  decq %rsi
  jnz .Lcntb_sc_loop

.Lcntb_done:
  movq %r8, %rax
  ret
.size csg_asm_count_byte, .-csg_asm_count_byte

/* --------------------------------------------------------------------------
 * size_t csg_asm_trim_ascii_ws(const uint8_t *buf, size_t len, size_t *out_start)
 * rdi = buf, rsi = len, rdx = out_start
 * Trims leading and trailing ' ', '\t', '\r', '\n'.
 * Writes start offset to *out_start and returns trimmed length.
 * When empty or all-whitespace, writes *out_start = 0 and returns 0.
 * -------------------------------------------------------------------------- */
.globl csg_asm_trim_ascii_ws
.type csg_asm_trim_ascii_ws, @function
csg_asm_trim_ascii_ws:
  xorq %rcx, %rcx                   /* start = 0 */
  testq %rsi, %rsi
  jz .Ltrim_empty

  movabsq $0x100002600, %r8         /* bits for \t(9), \n(10), \r(13), ' '(32) */

.p2align 4
.Ltrim_lead:
  movzbl (%rdi,%rcx), %eax
  cmpl $0x20, %eax
  ja .Ltrim_lead_done
  btq %rax, %r8
  jnc .Ltrim_lead_done
  incq %rcx
  cmpq %rsi, %rcx
  jb .Ltrim_lead

.Ltrim_empty:
  testq %rdx, %rdx
  jz .Ltrim_empty_ret
  movq $0, (%rdx)
.Ltrim_empty_ret:
  xorl %eax, %eax
  ret

.Ltrim_lead_done:
  movq %rsi, %r9                    /* end = len */
.p2align 4
.Ltrim_trail:
  movzbl -1(%rdi,%r9), %eax
  cmpl $0x20, %eax
  ja .Ltrim_trail_done
  btq %rax, %r8
  jnc .Ltrim_trail_done
  decq %r9
  cmpq %rcx, %r9
  ja .Ltrim_trail

.Ltrim_trail_done:
  testq %rdx, %rdx
  jz .Ltrim_ret
  movq %rcx, (%rdx)
.Ltrim_ret:
  movq %r9, %rax
  subq %rcx, %rax
  ret
.size csg_asm_trim_ascii_ws, .-csg_asm_trim_ascii_ws

/* --------------------------------------------------------------------------
 * size_t csg_asm_common_prefix(const uint8_t *a, size_t alen,
 *                              const uint8_t *b, size_t blen)
 * rdi = a, rsi = alen, rdx = b, rcx = blen
 * AVX2 32B/iter common prefix length using vpcmpeqb + vpmovmskb + tzcntl.
 * -------------------------------------------------------------------------- */
.globl csg_asm_common_prefix
.type csg_asm_common_prefix, @function
csg_asm_common_prefix:
  cmpq %rcx, %rsi
  cmova %rcx, %rsi                  /* n = min(alen, blen) */
  xorq %r8, %r8                     /* i = 0 */
  testq %rsi, %rsi
  jz .Lcp_done

  cmpq $32, %rsi
  jb .Lcp_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lcp_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  call csg_asm_caps
  popq %rdx
  popq %rsi
  popq %rdi
  xorq %r8, %r8

.Lcp_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lcp_scalar

  leaq -32(%rsi), %rcx              /* last full 32B offset */

.p2align 4
.Lcp_avx2_loop:
  vmovdqu (%rdi,%r8), %ymm0
  vpcmpeqb (%rdx,%r8), %ymm0, %ymm0
  vpmovmskb %ymm0, %eax
  notl %eax
  testl %eax, %eax
  jnz .Lcp_avx2_diff
  addq $32, %r8
  cmpq %rcx, %r8
  jbe .Lcp_avx2_loop
  vzeroupper
  jmp .Lcp_scalar

.Lcp_avx2_diff:
  tzcnt %eax, %eax
  addq %r8, %rax
  vzeroupper
  ret

.Lcp_scalar:
  cmpq %rsi, %r8
  jae .Lcp_done
.p2align 4
.Lcp_sc_loop:
  movzbl (%rdi,%r8), %eax
  cmpb (%rdx,%r8), %al
  jne .Lcp_done
  incq %r8
  cmpq %rsi, %r8
  jb .Lcp_sc_loop

.Lcp_done:
  movq %r8, %rax
  ret
.size csg_asm_common_prefix, .-csg_asm_common_prefix

/* --------------------------------------------------------------------------
 * const uint8_t *csg_asm_memmem_avx2(const uint8_t *haystack, size_t hlen,
 *                                    const uint8_t *needle, size_t nlen)
 * rdi = haystack, rsi = hlen, rdx = needle, rcx = nlen
 * AVX2 32B/iter exact substring search using first+last byte filter.
 * Empty needle returns haystack; not found returns NULL.
 * -------------------------------------------------------------------------- */
.globl csg_asm_memmem_avx2
.type csg_asm_memmem_avx2, @function
csg_asm_memmem_avx2:
  testq %rcx, %rcx
  jz .Lmm_match_start
  cmpq %rsi, %rcx
  ja .Lmm_null

  movq %rsi, %r8
  subq %rcx, %r8                    /* r8 = last valid start index (hlen - nlen) */
  xorq %r9, %r9                     /* i = 0 */

  movzbl (%rdx), %r10d              /* needle[0] */

  cmpq $31, %r8
  jb .Lmm_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lmm_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  pushq %r8
  pushq %r9
  pushq %r10
  call csg_asm_caps
  popq %r10
  popq %r9
  popq %r8
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi

.Lmm_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lmm_scalar

  vmovd %r10d, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* broadcast needle[0] */
  leaq -1(%rcx), %r11               /* nlen - 1 */
  movzbl (%rdx,%r11), %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* broadcast needle[nlen - 1] */
  leaq -31(%r8), %rsi               /* last valid AVX2 start offset */

.p2align 4
.Lmm_avx2_loop:
  vmovdqu (%rdi,%r9), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm0
  leaq (%rdi,%r9), %rax
  vmovdqu (%rax,%r11), %ymm3
  vpcmpeqb %ymm2, %ymm3, %ymm3
  vpand %ymm3, %ymm0, %ymm0
  vpmovmskb %ymm0, %eax
  testl %eax, %eax
  jz .Lmm_avx2_next

  pushq %rbx
  pushq %r12
  movl %eax, %ebx
.Lmm_avx2_bit_loop:
  tzcnt %ebx, %eax
  leaq (%r9,%rax), %r12             /* candidate start index */
  movq $1, %rax                     /* j = 1 (byte 0 and nlen-1 already matched) */
  cmpq %r11, %rax
  jae .Lmm_avx2_found
.Lmm_avx2_verify:
  pushq %rsi
  leaq (%r12,%rax), %rsi
  movzbl (%rdi,%rsi), %esi
  cmpb (%rdx,%rax), %sil
  popq %rsi
  jne .Lmm_avx2_bit_next
  incq %rax
  cmpq %r11, %rax
  jb .Lmm_avx2_verify
.Lmm_avx2_found:
  leaq (%rdi,%r12), %rax
  popq %r12
  popq %rbx
  vzeroupper
  ret

.Lmm_avx2_bit_next:
  leal -1(%rbx), %eax
  andl %eax, %ebx
  jnz .Lmm_avx2_bit_loop
  popq %r12
  popq %rbx

.Lmm_avx2_next:
  addq $32, %r9
  cmpq %rsi, %r9
  jbe .Lmm_avx2_loop
  vzeroupper

.Lmm_scalar:
  cmpq %r8, %r9
  ja .Lmm_null
.p2align 4
.Lmm_scalar_loop:
  cmpb %r10b, (%rdi,%r9)
  jne .Lmm_sc_next
  movq $1, %rax
  cmpq %rcx, %rax
  jae .Lmm_sc_found
.Lmm_sc_inner:
  leaq (%r9,%rax), %rsi
  movzbl (%rdi,%rsi), %esi
  cmpb (%rdx,%rax), %sil
  jne .Lmm_sc_next
  incq %rax
  cmpq %rcx, %rax
  jb .Lmm_sc_inner
.Lmm_sc_found:
  leaq (%rdi,%r9), %rax
  ret
.Lmm_sc_next:
  incq %r9
  cmpq %r8, %r9
  jbe .Lmm_scalar_loop

.Lmm_null:
  xorl %eax, %eax
  ret

.Lmm_match_start:
  movq %rdi, %rax
  ret
.size csg_asm_memmem_avx2, .-csg_asm_memmem_avx2

/* --------------------------------------------------------------------------
 * void csg_asm_sha256_oneshot(uint8_t out[32], const uint8_t *msg, size_t msg_len)
 * rdi = out, rsi = msg, rdx = msg_len
 * FIPS 180-4 SHA-256 calling csg_asm_sha256_block internally.
 * -------------------------------------------------------------------------- */
.globl csg_asm_sha256_oneshot
.type csg_asm_sha256_oneshot, @function
csg_asm_sha256_oneshot:
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  subq $160, %rsp                   /* state[8] (32) + tail[128] (128), 16B aligned */

  movq %rdi, %rbx                   /* out */
  movq %rsi, %rbp                   /* msg */
  movq %rdx, %r12                   /* msg_len */

  /* Initialize SHA-256 IVs into state[0..7] at 0(%rsp) */
  movl $0x6a09e667, 0(%rsp)
  movl $0xbb67ae85, 4(%rsp)
  movl $0x3c6ef372, 8(%rsp)
  movl $0xa54ff53a, 12(%rsp)
  movl $0x510e527f, 16(%rsp)
  movl $0x9b05688c, 20(%rsp)
  movl $0x1f83d9ab, 24(%rsp)
  movl $0x5be0cd19, 28(%rsp)

  movq %r12, %r13
  shrq $6, %r13                     /* full_blocks = msg_len / 64 */
  testq %r13, %r13
  jz .Lso_tail

  leaq 0(%rsp), %rdi
  movq %rbp, %rsi
  movq %r13, %rdx
  call csg_asm_sha256_block

.Lso_tail:
  /* Zero tail[128] at 32(%rsp) */
  xorl %eax, %eax
  movq $16, %rcx
  leaq 32(%rsp), %rdi
  rep stosq

  /* Copy rem = msg_len & 63 bytes to tail */
  movq %r12, %r14
  andq $63, %r14                    /* rem */
  testq %r14, %r14
  jz .Lso_pad

  shlq $6, %r13
  leaq (%rbp,%r13), %rsi
  leaq 32(%rsp), %rdi
  movq %r14, %rcx
  rep movsb

.Lso_pad:
  movb $0x80, 32(%rsp,%r14)
  movl $1, %edx                     /* ntail = 1 */
  cmpq $56, %r14
  jb .Lso_set_len
  movl $2, %edx                     /* ntail = 2 */

.Lso_set_len:
  movq %r12, %rax
  shlq $3, %rax                     /* bitlen = msg_len * 8 */
  bswapq %rax
  movq %rdx, %rcx
  shlq $6, %rcx                     /* ntail * 64 */
  movq %rax, 24(%rsp,%rcx)          /* tail[ntail*64 - 8] */

  leaq 0(%rsp), %rdi
  leaq 32(%rsp), %rsi
  call csg_asm_sha256_block

  /* Store state[0..7] big-endian to out[0..31] */
  xorl %ecx, %ecx
.Lso_store:
  movl (%rsp,%rcx,4), %eax
  bswapl %eax
  movl %eax, (%rbx,%rcx,4)
  incq %rcx
  cmpq $8, %rcx
  jb .Lso_store

  addq $160, %rsp
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
  ret
.size csg_asm_sha256_oneshot, .-csg_asm_sha256_oneshot

/* --------------------------------------------------------------------------
 * void csg_asm_hmac_sha256(uint8_t out[32], const uint8_t *key, size_t key_len,
 *                          const uint8_t *msg, size_t msg_len)
 * rdi = out, rsi = key, rdx = key_len, rcx = msg, r8 = msg_len
 * RFC 2104 / RFC 4231 HMAC-SHA256 using csg_asm_sha256_oneshot & sha256_block.
 * -------------------------------------------------------------------------- */
.globl csg_asm_hmac_sha256
.type csg_asm_hmac_sha256, @function
csg_asm_hmac_sha256:
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15
  subq $392, %rsp                   /* kblock(64) state(32) ipad(64) opad(64) inner(32) tail(128) pad(8) */

  movq %rdi, %rbx                   /* out */
  movq %rsi, %rbp                   /* key */
  movq %rdx, %r12                   /* key_len */
  movq %rcx, %r13                   /* msg */
  movq %r8, %r14                    /* msg_len */

  /* Zero kblock[64] at 0(%rsp) */
  xorl %eax, %eax
  movq $8, %rcx
  leaq 0(%rsp), %rdi
  rep stosq

  cmpq $64, %r12
  jbe .Lhmac_copy_key

  /* key_len > 64: kblock = SHA256(key) */
  leaq 0(%rsp), %rdi
  movq %rbp, %rsi
  movq %r12, %rdx
  call csg_asm_sha256_oneshot
  jmp .Lhmac_build_pads

.Lhmac_copy_key:
  testq %r12, %r12
  jz .Lhmac_build_pads
  leaq 0(%rsp), %rdi
  movq %rbp, %rsi
  movq %r12, %rcx
  rep movsb

.Lhmac_build_pads:
  movabsq $0x3636363636363636, %r8
  movabsq $0x5c5c5c5c5c5c5c5c, %r9
  xorl %ecx, %ecx
.Lhmac_pad_loop:
  movq 0(%rsp,%rcx,8), %rax
  movq %rax, %rdx
  xorq %r8, %rax
  xorq %r9, %rdx
  movq %rax, 96(%rsp,%rcx,8)        /* ipad */
  movq %rdx, 160(%rsp,%rcx,8)       /* opad */
  incq %rcx
  cmpq $8, %rcx
  jb .Lhmac_pad_loop

  /* Inner hash: SHA256(ipad || msg) */
  movl $0x6a09e667, 64(%rsp)
  movl $0xbb67ae85, 68(%rsp)
  movl $0x3c6ef372, 72(%rsp)
  movl $0xa54ff53a, 76(%rsp)
  movl $0x510e527f, 80(%rsp)
  movl $0x9b05688c, 84(%rsp)
  movl $0x1f83d9ab, 88(%rsp)
  movl $0x5be0cd19, 92(%rsp)

  leaq 64(%rsp), %rdi
  leaq 96(%rsp), %rsi
  movl $1, %edx
  call csg_asm_sha256_block

  movq %r14, %r15
  shrq $6, %r15                     /* full = msg_len / 64 */
  testq %r15, %r15
  jz .Lhmac_inner_tail

  leaq 64(%rsp), %rdi
  movq %r13, %rsi
  movq %r15, %rdx
  call csg_asm_sha256_block

.Lhmac_inner_tail:
  xorl %eax, %eax
  movq $16, %rcx
  leaq 256(%rsp), %rdi
  rep stosq

  movq %r14, %r12                   /* reuse r12 = rem */
  andq $63, %r12
  testq %r12, %r12
  jz .Lhmac_inner_pad

  shlq $6, %r15
  leaq (%r13,%r15), %rsi
  leaq 256(%rsp), %rdi
  movq %r12, %rcx
  rep movsb

.Lhmac_inner_pad:
  movb $0x80, 256(%rsp,%r12)
  movl $1, %edx
  cmpq $56, %r12
  jb .Lhmac_inner_len
  movl $2, %edx

.Lhmac_inner_len:
  leaq 64(%r14), %rax
  shlq $3, %rax                     /* (64 + msg_len) * 8 */
  bswapq %rax
  movq %rdx, %rcx
  shlq $6, %rcx
  movq %rax, 248(%rsp,%rcx)         /* tail[ntail*64 - 8] */

  leaq 64(%rsp), %rdi
  leaq 256(%rsp), %rsi
  call csg_asm_sha256_block

  /* Store inner_hash[32] big-endian at 224(%rsp) */
  xorl %ecx, %ecx
.Lhmac_inner_store:
  movl 64(%rsp,%rcx,4), %eax
  bswapl %eax
  movl %eax, 224(%rsp,%rcx,4)
  incq %rcx
  cmpq $8, %rcx
  jb .Lhmac_inner_store

  /* Outer hash: SHA256(opad || inner_hash) */
  movl $0x6a09e667, 64(%rsp)
  movl $0xbb67ae85, 68(%rsp)
  movl $0x3c6ef372, 72(%rsp)
  movl $0xa54ff53a, 76(%rsp)
  movl $0x510e527f, 80(%rsp)
  movl $0x9b05688c, 84(%rsp)
  movl $0x1f83d9ab, 88(%rsp)
  movl $0x5be0cd19, 92(%rsp)

  leaq 64(%rsp), %rdi
  leaq 160(%rsp), %rsi
  movl $1, %edx
  call csg_asm_sha256_block

  /* Build 64-byte outer tail: inner_hash(32) || 0x80 || zeros || bitlen(768 = 0x300) */
  xorl %eax, %eax
  movq $8, %rcx
  leaq 256(%rsp), %rdi
  rep stosq

  movq 224(%rsp), %rax
  movq %rax, 256(%rsp)
  movq 232(%rsp), %rax
  movq %rax, 264(%rsp)
  movq 240(%rsp), %rax
  movq %rax, 272(%rsp)
  movq 248(%rsp), %rax
  movq %rax, 280(%rsp)
  movb $0x80, 288(%rsp)
  movw $0x0003, 318(%rsp)           /* big-endian 0x0300 (768 bits) at bytes 62..63 */

  leaq 64(%rsp), %rdi
  leaq 256(%rsp), %rsi
  movl $1, %edx
  call csg_asm_sha256_block

  /* Store final digest big-endian to out[0..31] */
  xorl %ecx, %ecx
.Lhmac_out_store:
  movl 64(%rsp,%rcx,4), %eax
  bswapl %eax
  movl %eax, (%rbx,%rcx,4)
  incq %rcx
  cmpq $8, %rcx
  jb .Lhmac_out_store

  addq $392, %rsp
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
  ret
.size csg_asm_hmac_sha256, .-csg_asm_hmac_sha256

/* --------------------------------------------------------------------------
 * size_t csg_asm_url_encode_len(const uint8_t *src, size_t len)
 * rdi = src, rsi = len
 * RFC 3986 unreserved [A-Za-z0-9-_.~] = 1B, all others = 3B.
 * AVX2 32B/iter fast path returning len + 2 * count(non-unreserved).
 * -------------------------------------------------------------------------- */
.globl csg_asm_url_encode_len
.type csg_asm_url_encode_len, @function
csg_asm_url_encode_len:
  movq %rsi, %r10                   /* save original len */
  xorq %r8, %r8                     /* count of bytes needing encoding */
  testq %rsi, %rsi
  jz .Lue_done

  cmpq $32, %rsi
  jb .Lue_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lue_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %r10
  call csg_asm_caps
  popq %r10
  popq %rsi
  popq %rdi
  xorq %r8, %r8

.Lue_check_avx2:
  movl %eax, %ecx
  andl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %ecx
  cmpl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %ecx
  jne .Lue_scalar

  /* Constants for branchless RFC 3986 unreserved classification:
   * alpha: (c | 0x20) + 0x1f in [-128, -103]  <=>  0x9a > shifted
   * digit: c + 0x50 in [-128, -119]           <=>  0x8a > shifted
   * dash/dot: c + 0x53 in [-128, -127]        <=>  0x82 > shifted
   * underscore: c == 0x5f, tilde: c == 0x7e
   */
  movl $0x20, %eax
  vmovd %eax, %xmm1
  vpbroadcastb %xmm1, %ymm1
  movl $0x1f, %eax
  vmovd %eax, %xmm2
  vpbroadcastb %xmm2, %ymm2
  movl $0x9a, %eax
  vmovd %eax, %xmm3
  vpbroadcastb %xmm3, %ymm3
  movl $0x50, %eax
  vmovd %eax, %xmm4
  vpbroadcastb %xmm4, %ymm4
  movl $0x8a, %eax
  vmovd %eax, %xmm5
  vpbroadcastb %xmm5, %ymm5
  movl $0x53, %eax
  vmovd %eax, %xmm6
  vpbroadcastb %xmm6, %ymm6
  movl $0x82, %eax
  vmovd %eax, %xmm7
  vpbroadcastb %xmm7, %ymm7
  movl $0x5f, %eax
  vmovd %eax, %xmm8
  vpbroadcastb %xmm8, %ymm8
  movl $0x7e, %eax
  vmovd %eax, %xmm9
  vpbroadcastb %xmm9, %ymm9

.p2align 4
.Lue_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpor %ymm1, %ymm0, %ymm10         /* c | 0x20 */
  vpaddb %ymm2, %ymm10, %ymm10
  vpcmpgtb %ymm10, %ymm3, %ymm10    /* alpha mask */

  vpaddb %ymm4, %ymm0, %ymm11
  vpcmpgtb %ymm11, %ymm5, %ymm11    /* digit mask */
  vpor %ymm11, %ymm10, %ymm10

  vpaddb %ymm6, %ymm0, %ymm11
  vpcmpgtb %ymm11, %ymm7, %ymm11    /* '-' or '.' */
  vpor %ymm11, %ymm10, %ymm10

  vpcmpeqb %ymm8, %ymm0, %ymm11     /* '_' */
  vpor %ymm11, %ymm10, %ymm10

  vpcmpeqb %ymm9, %ymm0, %ymm11     /* '~' */
  vpor %ymm11, %ymm10, %ymm10

  vpmovmskb %ymm10, %eax
  notl %eax                         /* 1 for bytes needing %XX encoding */
  popcntl %eax, %eax
  addq %rax, %r8

  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lue_avx2_loop
  vzeroupper

.Lue_scalar:
  testq %rsi, %rsi
  jz .Lue_done
  leaq csg_url_unreserved_lut(%rip), %r9
  leaq (%r10,%r8,2), %rax           /* len + 2 * encoded_count */
.p2align 4
.Lue_sc_loop:
  movzbl (%rdi), %ecx
  movzbl (%r9,%rcx), %ecx
  addq %rcx, %rax
  incq %rdi
  decq %rsi
  jnz .Lue_sc_loop
  ret

.Lue_done:
  leaq (%r10,%r8,2), %rax
  ret
.size csg_asm_url_encode_len, .-csg_asm_url_encode_len

/* --------------------------------------------------------------------------
 * ptrdiff_t csg_asm_url_decode(uint8_t *dst, const uint8_t *src, size_t len)
 * rdi = dst, rsi = src, rdx = len
 * RFC 3986 percent-decoding. Supports in-place dst == src.
 * Returns decoded length or -1 on invalid '%' escape.
 * -------------------------------------------------------------------------- */
.globl csg_asm_url_decode
.type csg_asm_url_decode, @function
csg_asm_url_decode:
  leaq csg_hex_dec_lut(%rip), %r8
  xorq %r9, %r9                     /* src index */
  xorq %r10, %r10                   /* dst index */

.p2align 4
.Lud_loop:
  cmpq %rdx, %r9
  jae .Lud_done
  movzbl (%rsi,%r9), %eax
  cmpb $0x25, %al                   /* '%' */
  je .Lud_pct
  movb %al, (%rdi,%r10)
  incq %r9
  incq %r10
  jmp .Lud_loop

.Lud_pct:
  leaq 2(%r9), %rcx
  cmpq %rdx, %rcx
  jae .Lud_err
  movzbl 1(%rsi,%r9), %eax
  movzbl (%r8,%rax), %eax
  movzbl 2(%rsi,%r9), %ecx
  movzbl (%r8,%rcx), %ecx
  movl %eax, %r11d
  orl %ecx, %r11d
  testl $0xf0, %r11d
  jnz .Lud_err
  shll $4, %eax
  orl %ecx, %eax
  movb %al, (%rdi,%r10)
  addq $3, %r9
  incq %r10
  jmp .Lud_loop

.Lud_done:
  movq %r10, %rax
  ret

.Lud_err:
  movq $-1, %rax
  ret
.size csg_asm_url_decode, .-csg_asm_url_decode

/* --------------------------------------------------------------------------
 * size_t csg_asm_popcnt_u64_array(const uint64_t *buf, size_t count)
 * rdi = buf, rsi = count
 * Hardware popcntq 4x unrolled loop with SSE4.2 runtime check.
 * -------------------------------------------------------------------------- */
.globl csg_asm_popcnt_u64_array
.type csg_asm_popcnt_u64_array, @function
csg_asm_popcnt_u64_array:
  xorq %rax, %rax
  testq %rsi, %rsi
  jz .Lpc_done

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lpc_check
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi
  xorq %rax, %rax

.Lpc_check:
  testl $CSG_ASM_CAP_SSE42, %ecx
  jz .Lpc_scalar

  xorq %rcx, %rcx
  xorq %r8, %r8
  xorq %r9, %r9

  cmpq $4, %rsi
  jb .Lpc_tail

.p2align 4
.Lpc_unroll4:
  popcntq 0(%rdi), %r10
  popcntq 8(%rdi), %r11
  addq %r10, %rax
  addq %r11, %rcx
  popcntq 16(%rdi), %r10
  popcntq 24(%rdi), %r11
  addq %r10, %r8
  addq %r11, %r9
  addq $32, %rdi
  subq $4, %rsi
  cmpq $4, %rsi
  jae .Lpc_unroll4

  addq %rcx, %rax
  addq %r8, %rax
  addq %r9, %rax

.Lpc_tail:
  testq %rsi, %rsi
  jz .Lpc_done
.p2align 4
.Lpc_tail_loop:
  popcntq (%rdi), %r10
  addq %r10, %rax
  addq $8, %rdi
  decq %rsi
  jnz .Lpc_tail_loop

.Lpc_done:
  ret

.Lpc_scalar:
  movabsq $0x5555555555555555, %r8
  movabsq $0x3333333333333333, %r9
  movabsq $0x0f0f0f0f0f0f0f0f, %r10
  movabsq $0x0101010101010101, %r11
.p2align 4
.Lpc_sc_loop:
  movq (%rdi), %rcx
  movq %rcx, %rdx
  shrq $1, %rdx
  andq %r8, %rdx
  subq %rdx, %rcx
  movq %rcx, %rdx
  shrq $2, %rdx
  andq %r9, %rcx
  andq %r9, %rdx
  addq %rdx, %rcx
  movq %rcx, %rdx
  shrq $4, %rdx
  addq %rdx, %rcx
  andq %r10, %rcx
  imulq %r11, %rcx
  shrq $56, %rcx
  addq %rcx, %rax
  addq $8, %rdi
  decq %rsi
  jnz .Lpc_sc_loop
  ret
.size csg_asm_popcnt_u64_array, .-csg_asm_popcnt_u64_array

/* --------------------------------------------------------------------------
 * uint64_t csg_asm_xxhash64(uint64_t seed, const uint8_t *buf, size_t len)
 * rdi = seed, rsi = buf, rdx = len
 * Canonical XXH64 with 4-lane stripe loop for len >= 32.
 * -------------------------------------------------------------------------- */
.globl csg_asm_xxhash64
.type csg_asm_xxhash64, @function
csg_asm_xxhash64:
  pushq %rbx
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15

  movabsq $0x9E3779B185EBCA87, %r12 /* PRIME64_1 */
  movabsq $0xC2B2AE3D27D4EB4F, %r13 /* PRIME64_2 */
  movabsq $0x165667B19E3779F9, %r14 /* PRIME64_3 */
  movabsq $0x85EBCA77C2B2AE63, %r15 /* PRIME64_4 */

  movq %rdx, %rbx                   /* save original len */
  cmpq $32, %rdx
  jb .Lxxh_small

  /* v1 = seed + P1 + P2, v2 = seed + P2, v3 = seed, v4 = seed - P1 */
  leaq (%rdi,%r12), %r8
  addq %r13, %r8                    /* v1 */
  leaq (%rdi,%r13), %r9             /* v2 */
  movq %rdi, %r10                   /* v3 */
  movq %rdi, %r11
  subq %r12, %r11                   /* v4 */

.p2align 4
.Lxxh_stripe:
  movq 0(%rsi), %rax
  imulq %r13, %rax
  addq %rax, %r8
  rolq $31, %r8
  imulq %r12, %r8

  movq 8(%rsi), %rax
  imulq %r13, %rax
  addq %rax, %r9
  rolq $31, %r9
  imulq %r12, %r9

  movq 16(%rsi), %rax
  imulq %r13, %rax
  addq %rax, %r10
  rolq $31, %r10
  imulq %r12, %r10

  movq 24(%rsi), %rax
  imulq %r13, %rax
  addq %rax, %r11
  rolq $31, %r11
  imulq %r12, %r11

  addq $32, %rsi
  subq $32, %rdx
  cmpq $32, %rdx
  jae .Lxxh_stripe

  /* h64 = rotl(v1,1) + rotl(v2,7) + rotl(v3,12) + rotl(v4,18) */
  movq %r8, %rax
  rolq $1, %rax
  movq %r9, %rcx
  rolq $7, %rcx
  addq %rcx, %rax
  movq %r10, %rcx
  rolq $12, %rcx
  addq %rcx, %rax
  movq %r11, %rcx
  rolq $18, %rcx
  addq %rcx, %rax

  /* merge_round(h64, v1..v4) */
  imulq %r13, %r8
  rolq $31, %r8
  imulq %r12, %r8
  xorq %r8, %rax
  imulq %r12, %rax
  addq %r15, %rax

  imulq %r13, %r9
  rolq $31, %r9
  imulq %r12, %r9
  xorq %r9, %rax
  imulq %r12, %rax
  addq %r15, %rax

  imulq %r13, %r10
  rolq $31, %r10
  imulq %r12, %r10
  xorq %r10, %rax
  imulq %r12, %rax
  addq %r15, %rax

  imulq %r13, %r11
  rolq $31, %r11
  imulq %r12, %r11
  xorq %r11, %rax
  imulq %r12, %rax
  addq %r15, %rax
  jmp .Lxxh_add_len

.Lxxh_small:
  movabsq $0x27D4EB2F165667C5, %rax /* PRIME64_5 */
  addq %rdi, %rax

.Lxxh_add_len:
  addq %rbx, %rax                   /* h64 += len */

  cmpq $8, %rdx
  jb .Lxxh_rem4
.p2align 4
.Lxxh_loop8:
  movq (%rsi), %rcx
  imulq %r13, %rcx
  rolq $31, %rcx
  imulq %r12, %rcx
  xorq %rcx, %rax
  rolq $27, %rax
  imulq %r12, %rax
  addq %r15, %rax
  addq $8, %rsi
  subq $8, %rdx
  cmpq $8, %rdx
  jae .Lxxh_loop8

.Lxxh_rem4:
  cmpq $4, %rdx
  jb .Lxxh_rem1
  movl (%rsi), %ecx                 /* zero-extends to 64-bit */
  imulq %r12, %rcx
  xorq %rcx, %rax
  rolq $23, %rax
  imulq %r13, %rax
  addq %r14, %rax
  addq $4, %rsi
  subq $4, %rdx

.Lxxh_rem1:
  testq %rdx, %rdx
  jz .Lxxh_avalanche
  movabsq $0x27D4EB2F165667C5, %r8  /* PRIME64_5 */
.p2align 4
.Lxxh_loop1:
  movzbl (%rsi), %ecx
  imulq %r8, %rcx
  xorq %rcx, %rax
  rolq $11, %rax
  imulq %r12, %rax
  incq %rsi
  decq %rdx
  jnz .Lxxh_loop1

.Lxxh_avalanche:
  movq %rax, %rcx
  shrq $33, %rcx
  xorq %rcx, %rax
  imulq %r13, %rax
  movq %rax, %rcx
  shrq $29, %rcx
  xorq %rcx, %rax
  imulq %r14, %rax
  movq %rax, %rcx
  shrq $32, %rcx
  xorq %rcx, %rax

  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbx
  ret
.size csg_asm_xxhash64, .-csg_asm_xxhash64

/* --------------------------------------------------------------------------
 * SHA-512 round constants (FIPS 180-4 section 4.2.3)
 * -------------------------------------------------------------------------- */
.section .rodata
.p2align 5
csg_sha512_k:
  .quad 0x428a2f98d728ae22, 0x7137449123ef65cd, 0xb5c0fbcfec4d3b2f, 0xe9b5dba58189dbbc
  .quad 0x3956c25bf348b538, 0x59f111f1b605d019, 0x923f82a4af194f9b, 0xab1c5ed5da6d8118
  .quad 0xd807aa98a3030242, 0x12835b0145706fbe, 0x243185be4ee4b28c, 0x550c7dc3d5ffb4e2
  .quad 0x72be5d74f27b896f, 0x80deb1fe3b1696b1, 0x9bdc06a725c71235, 0xc19bf174cf692694
  .quad 0xe49b69c19ef14ad2, 0xefbe4786384f25e3, 0x0fc19dc68b8cd5b5, 0x240ca1cc77ac9c65
  .quad 0x2de92c6f592b0275, 0x4a7484aa6ea6e483, 0x5cb0a9dcbd41fbd4, 0x76f988da831153b5
  .quad 0x983e5152ee66dfab, 0xa831c66d2db43210, 0xb00327c898fb213f, 0xbf597fc7beef0ee4
  .quad 0xc6e00bf33da88fc2, 0xd5a79147930aa725, 0x06ca6351e003826f, 0x142929670a0e6e70
  .quad 0x27b70a8546d22ffc, 0x2e1b21385c26c926, 0x4d2c6dfc5ac42aed, 0x53380d139d95b3df
  .quad 0x650a73548baf63de, 0x766a0abb3c77b2a8, 0x81c2c92e47edaee6, 0x92722c851482353b
  .quad 0xa2bfe8a14cf10364, 0xa81a664bbc423001, 0xc24b8b70d0f89791, 0xc76c51a30654be30
  .quad 0xd192e819d6ef5218, 0xd69906245565a910, 0xf40e35855771202a, 0x106aa07032bbd1b8
  .quad 0x19a4c116b8d2d0c8, 0x1e376c085141ab53, 0x2748774cdf8eeb99, 0x34b0bcb5e19b48a8
  .quad 0x391c0cb3c5c95a63, 0x4ed8aa4ae3418acb, 0x5b9cca4f7763e373, 0x682e6ff3d6b2b8a3
  .quad 0x748f82ee5defb2fc, 0x78a5636f43172f60, 0x84c87814a1f0ab72, 0x8cc702081a6439ec
  .quad 0x90befffa23631e28, 0xa4506cebde82bde9, 0xbef9a3f7b2c67915, 0xc67178f2e372532b
  .quad 0xca273eceea26619c, 0xd186b8c721c0c207, 0xeada7dd6cde0eb1e, 0xf57d4f7fee6ed178
  .quad 0x06f067aa72176fba, 0x0a637dc5a2c898a6, 0x113f9804bef90dae, 0x1b710b35131c471b
  .quad 0x28db77f523047d84, 0x32caab7b40c72493, 0x3c9ebe0a15c9bebc, 0x431d67c49c100d4c
  .quad 0x4cc5d4becb3e42b6, 0x597f299cfc657e2a, 0x5fcb6fab3ad6faec, 0x6c44198c4a475817

.text

/* --------------------------------------------------------------------------
 * Internal helper: SHA-512 single/multi-block compression
 * rdi = uint64_t state[8], rsi = const uint8_t *blocks, rdx = size_t nblocks
 * -------------------------------------------------------------------------- */
.type csg_sha512_compress, @function
csg_sha512_compress:
  testq %rdx, %rdx
  jz .Ls512c_done
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15
  subq $648, %rsp                   /* w[80] (640B) + 8B align */

  movq %rdi, %r14                   /* state ptr */
  movq %rsi, %r15                   /* block ptr */
  movq %rdx, %r13                   /* remaining blocks */
  leaq csg_sha512_k(%rip), %r12

.p2align 4
.Ls512c_block:
  /* Load 16 big-endian 64-bit words into w[0..15] */
  xorq %rcx, %rcx
.Ls512c_load:
  movq (%r15,%rcx,8), %rax
  bswapq %rax
  movq %rax, (%rsp,%rcx,8)
  incq %rcx
  cmpq $16, %rcx
  jl .Ls512c_load

  /* Expand message schedule w[16..79] */
.Ls512c_sched:
  movq -120(%rsp,%rcx,8), %rax      /* w[i-15] */
  movq %rax, %rdx
  movq %rax, %rbx
  rorq $1, %rax
  rorq $8, %rdx
  shrq $7, %rbx
  xorq %rdx, %rax
  xorq %rbx, %rax                   /* s0 */

  movq -16(%rsp,%rcx,8), %rdx       /* w[i-2] */
  movq %rdx, %rbx
  movq %rdx, %rbp
  rorq $19, %rdx
  rorq $61, %rbx
  shrq $6, %rbp
  xorq %rbx, %rdx
  xorq %rbp, %rdx                   /* s1 */

  addq -128(%rsp,%rcx,8), %rax      /* + w[i-16] */
  addq -56(%rsp,%rcx,8), %rax       /* + w[i-7] */
  addq %rdx, %rax                   /* + s1 */
  movq %rax, (%rsp,%rcx,8)
  incq %rcx
  cmpq $80, %rcx
  jl .Ls512c_sched

  /* Save outer loop state across 80 rounds */
  pushq %r14
  pushq %r15
  pushq %r13
  leaq 24(%rsp), %r10               /* w[0] base after 3 pushes */

  movq 0(%r14), %rax                /* a */
  movq 8(%r14), %rbx                /* b */
  movq 16(%r14), %rcx               /* c */
  movq 24(%r14), %rdx               /* d */
  movq 32(%r14), %rsi               /* e */
  movq 40(%r14), %rdi               /* f */
  movq 48(%r14), %rbp               /* g */
  movq 56(%r14), %r8                /* h */
  xorq %r9, %r9

.p2align 4
.Ls512c_round:
  /* S1(e) = rotr(e,14) ^ rotr(e,18) ^ rotr(e,41) */
  movq %rsi, %r11
  rorq $14, %r11
  movq %rsi, %r13
  rorq $18, %r13
  xorq %r13, %r11
  movq %rsi, %r13
  rorq $41, %r13
  xorq %r13, %r11

  /* ch = (e & f) ^ (~e & g) */
  movq %rsi, %r13
  andq %rdi, %r13
  movq %rsi, %r14
  notq %r14
  andq %rbp, %r14
  xorq %r14, %r13

  /* t1 = h + S1 + ch + k[i] + w[i] */
  addq %r8, %r11
  addq %r13, %r11
  addq (%r12,%r9,8), %r11
  addq (%r10,%r9,8), %r11

  /* S0(a) = rotr(a,28) ^ rotr(a,34) ^ rotr(a,39) */
  movq %rax, %r13
  rorq $28, %r13
  movq %rax, %r14
  rorq $34, %r14
  xorq %r14, %r13
  movq %rax, %r14
  rorq $39, %r14
  xorq %r14, %r13

  /* maj = (a & b) ^ (a & c) ^ (b & c) */
  movq %rax, %r14
  andq %rbx, %r14
  movq %rax, %r15
  andq %rcx, %r15
  xorq %r15, %r14
  movq %rbx, %r15
  andq %rcx, %r15
  xorq %r15, %r14

  /* t2 = S0 + maj */
  addq %r14, %r13

  /* Rotate working vars */
  movq %rbp, %r8                    /* h = g */
  movq %rdi, %rbp                   /* g = f */
  movq %rsi, %rdi                   /* f = e */
  addq %r11, %rdx                   /* e = d + t1 */
  movq %rdx, %rsi
  movq %rcx, %rdx                   /* d = c */
  movq %rbx, %rcx                   /* c = b */
  movq %rax, %rbx                   /* b = a */
  addq %r13, %r11                   /* a = t1 + t2 */
  movq %r11, %rax

  incq %r9
  cmpq $80, %r9
  jl .Ls512c_round

  popq %r13
  popq %r15
  popq %r14

  addq %rax, 0(%r14)
  addq %rbx, 8(%r14)
  addq %rcx, 16(%r14)
  addq %rdx, 24(%r14)
  addq %rsi, 32(%r14)
  addq %rdi, 40(%r14)
  addq %rbp, 48(%r14)
  addq %r8, 56(%r14)

  addq $128, %r15
  decq %r13
  jnz .Ls512c_block

  addq $648, %rsp
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
.Ls512c_done:
  ret
.size csg_sha512_compress, .-csg_sha512_compress

/* --------------------------------------------------------------------------
 * void csg_asm_sha512_oneshot(uint8_t out[64], const uint8_t *msg, size_t msg_len)
 * rdi = out, rsi = msg, rdx = msg_len
 * FIPS 180-4 SHA-512 oneshot digest.
 * -------------------------------------------------------------------------- */
.globl csg_asm_sha512_oneshot
.type csg_asm_sha512_oneshot, @function
csg_asm_sha512_oneshot:
  pushq %rbx
  pushq %r12
  pushq %r13
  pushq %r14
  subq $328, %rsp                   /* state[8] (64B) + tail[256] (256B) + 8B align */

  movq %rdi, %r12                   /* out */
  movq %rsi, %r13                   /* msg */
  movq %rdx, %r14                   /* msg_len */

  /* Initialize SHA-512 IV in rsp[0..63] */
  movabsq $0x6a09e667f3bcc908, %rax
  movq %rax, 0(%rsp)
  movabsq $0xbb67ae8584caa73b, %rax
  movq %rax, 8(%rsp)
  movabsq $0x3c6ef372fe94f82b, %rax
  movq %rax, 16(%rsp)
  movabsq $0xa54ff53a5f1d36f1, %rax
  movq %rax, 24(%rsp)
  movabsq $0x510e527fade682d1, %rax
  movq %rax, 32(%rsp)
  movabsq $0x9b05688c2b3e6c1f, %rax
  movq %rax, 40(%rsp)
  movabsq $0x1f83d9abfb41bd6b, %rax
  movq %rax, 48(%rsp)
  movabsq $0x5be0cd19137e2179, %rax
  movq %rax, 56(%rsp)

  /* Compress full 128-byte blocks */
  movq %r14, %rdx
  shrq $7, %rdx                     /* msg_len / 128 */
  movq %rdx, %rbx                   /* save full_blocks */
  testq %rdx, %rdx
  jz .Ls512_tail
  movq %rsp, %rdi
  movq %r13, %rsi
  call csg_sha512_compress

.Ls512_tail:
  /* Zero tail[256] at rsp+64 */
  leaq 64(%rsp), %rdi
  xorl %eax, %eax
  movl $32, %ecx
  rep stosq

  /* Copy remainder bytes (msg_len & 127) */
  movq %r14, %rcx
  andq $127, %rcx                   /* rem */
  movq %rcx, %r8                    /* save rem */
  shlq $7, %rbx                     /* full_blocks * 128 */
  leaq (%r13,%rbx), %rsi
  leaq 64(%rsp), %rdi
  rep movsb

  /* Append 0x80 terminator */
  movb $0x80, 64(%rsp,%r8)

  /* Determine 1 or 2 tail blocks: rem + 17 <= 128 -> rem <= 111 */
  movl $1, %edx
  movl $112, %ecx                   /* bitlen offset in tail (128 - 16) */
  cmpq $111, %r8
  jbe .Ls512_write_len
  movl $2, %edx
  movl $240, %ecx                   /* 256 - 16 */

.Ls512_write_len:
  movq %r14, %rax
  shrq $61, %rax                    /* bitlen_hi */
  bswapq %rax
  movq %rax, 64(%rsp,%rcx)
  movq %r14, %rax
  shlq $3, %rax                     /* bitlen_lo */
  bswapq %rax
  movq %rax, 72(%rsp,%rcx)

  movq %rsp, %rdi
  leaq 64(%rsp), %rsi
  call csg_sha512_compress

  /* Emit 8 big-endian 64-bit words to out[0..63] */
  xorq %rcx, %rcx
.Ls512_emit:
  movq (%rsp,%rcx,8), %rax
  bswapq %rax
  movq %rax, (%r12,%rcx,8)
  incq %rcx
  cmpq $8, %rcx
  jl .Ls512_emit

  addq $328, %rsp
  popq %r14
  popq %r13
  popq %r12
  popq %rbx
  ret
.size csg_asm_sha512_oneshot, .-csg_asm_sha512_oneshot

/* --------------------------------------------------------------------------
 * void csg_asm_poly1305_mac(uint8_t tag[16], const uint8_t *msg, size_t len, const uint8_t key[32])
 * rdi = tag, rsi = msg, rdx = len, rcx = key
 * RFC 8439 Poly1305 using 64-bit radix-2^64 mulq and constant-time reduction.
 * -------------------------------------------------------------------------- */
.globl csg_asm_poly1305_mac
.type csg_asm_poly1305_mac, @function
csg_asm_poly1305_mac:
  pushq %rbx
  pushq %rbp
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15
  subq $40, %rsp                    /* tag (0), s0 (8), s1 (16), tmp[16] (24) */

  movq %rdi, 0(%rsp)                /* save tag */
  movq 16(%rcx), %rax
  movq %rax, 8(%rsp)                /* save s0 */
  movq 24(%rcx), %rax
  movq %rax, 16(%rsp)               /* save s1 */

  /* Clamp r per RFC 8439 section 2.5 */
  movabsq $0x0ffffffc0fffffff, %rax
  andq 0(%rcx), %rax
  movq %rax, %r12                   /* r0 */
  movabsq $0x0ffffffc0ffffffc, %rax
  andq 8(%rcx), %rax
  movq %rax, %r13                   /* r1 */
  /* s1 = (r1 >> 2) * 5 */
  shrq $2, %rax
  leaq (%rax,%rax,4), %r14          /* s1 = r1_5 */

  xorq %r8, %r8                     /* h0 = 0 */
  xorq %r9, %r9                     /* h1 = 0 */
  xorq %r10, %r10                   /* h2 = 0 */
  movq %rsi, %r15                   /* msg ptr */
  movq %rdx, %rbx                   /* remaining len */

  testq %rbx, %rbx
  jz .Lpoly_final

.p2align 4
.Lpoly_loop:
  cmpq $16, %rbx
  jb .Lpoly_partial
  addq 0(%r15), %r8
  adcq 8(%r15), %r9
  adcq $1, %r10
  addq $16, %r15
  subq $16, %rbx
  jmp .Lpoly_mul

.Lpoly_partial:
  /* Zero tmp[16], copy remaining bytes, set sentinel byte 1 */
  movq $0, 24(%rsp)
  movq $0, 32(%rsp)
  movq %rbx, %rcx
  movq %r15, %rsi
  leaq 24(%rsp), %rdi
  rep movsb
  movb $1, 24(%rsp,%rbx)
  addq 24(%rsp), %r8
  adcq 32(%rsp), %r9
  adcq $0, %r10
  xorq %rbx, %rbx

.Lpoly_mul:
  /* d0 = h0*r0 + h1*s1 in rcx:rsi (lo:hi) */
  movq %r12, %rax
  mulq %r8                          /* rdx:rax = h0*r0 */
  movq %rax, %rcx                   /* d0lo */
  movq %rdx, %rsi                   /* d0hi */
  movq %r14, %rax
  mulq %r9                          /* rdx:rax = h1*s1 */
  addq %rax, %rcx
  adcq %rdx, %rsi

  /* d1 = h0*r1 + h1*r0 + h2*s1 in rdi:rbp (lo:hi) */
  movq %r13, %rax
  mulq %r8                          /* rdx:rax = h0*r1 */
  movq %rax, %rdi                   /* d1lo */
  movq %rdx, %rbp                   /* d1hi */
  movq %r12, %rax
  mulq %r9                          /* rdx:rax = h1*r0 */
  addq %rax, %rdi
  adcq %rdx, %rbp
  movq %r14, %rax
  mulq %r10                         /* rdx:rax = h2*s1 (rdx=0) */
  addq %rax, %rdi
  adcq %rdx, %rbp

  /* d2 = h2*r0 */
  movq %r12, %rax
  mulq %r10                         /* rax = h2*r0 (rdx=0) */

  /* Combine: h0 = d0lo, h1 = d0hi + d1lo, h2 = d2 + d1hi + cf */
  movq %rcx, %r8
  addq %rdi, %rsi
  adcq %rbp, %rax
  movq %rsi, %r9
  movq %rax, %r10

  /* Partial reduction mod 2^130 - 5 */
  movq %r10, %rax
  shrq $2, %rax
  leaq (%rax,%rax,4), %rax          /* (h2 >> 2) * 5 */
  andq $3, %r10
  addq %rax, %r8
  adcq $0, %r9
  adcq $0, %r10

  testq %rbx, %rbx
  jnz .Lpoly_loop

.Lpoly_final:
  /* Constant-time final reduction: g = h + 5 - 2^130 */
  movq %r8, %rax
  addq $5, %rax
  movq %r9, %rcx
  adcq $0, %rcx
  movq %r10, %rdx
  adcq $0, %rdx
  subq $4, %rdx                     /* CF=0 iff h >= 2^130 - 5 */
  cmovncq %rax, %r8
  cmovncq %rcx, %r9

  /* Add pad s mod 2^128 */
  addq 8(%rsp), %r8
  adcq 16(%rsp), %r9

  movq 0(%rsp), %rdi
  movq %r8, 0(%rdi)
  movq %r9, 8(%rdi)

  addq $40, %rsp
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbp
  popq %rbx
  ret
.size csg_asm_poly1305_mac, .-csg_asm_poly1305_mac

/* --------------------------------------------------------------------------
 * size_t csg_asm_utf8_to_utf16_len(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32B ASCII fast path + strict UTF-8 validation and surrogate pair count.
 * Returns SIZE_MAX on invalid UTF-8.
 * -------------------------------------------------------------------------- */
.globl csg_asm_utf8_to_utf16_len
.type csg_asm_utf8_to_utf16_len, @function
csg_asm_utf8_to_utf16_len:
  xorq %rax, %rax                   /* utf16_len = 0 */
  testq %rsi, %rsi
  jz .Lu16_done

  cmpq $32, %rsi
  jb .Lu16_scalar

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lu16_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi
  xorq %rax, %rax

.Lu16_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %ecx
  jz .Lu16_scalar

.p2align 4
.Lu16_avx2_loop:
  cmpq $32, %rsi
  jb .Lu16_avx2_exit
  vmovdqu (%rdi), %ymm0
  vpmovmskb %ymm0, %ecx
  testl %ecx, %ecx
  jnz .Lu16_avx2_exit
  addq $32, %rdi
  subq $32, %rsi
  addq $32, %rax
  jmp .Lu16_avx2_loop

.Lu16_avx2_exit:
  vzeroupper
  testq %rsi, %rsi
  jz .Lu16_done

.Lu16_scalar:
  lea (%rdi,%rsi), %r8              /* end ptr */
.p2align 4
.Lu16_sc_loop:
  cmpq %r8, %rdi
  jae .Lu16_done
  movzbl (%rdi), %ecx               /* b0 */
  cmpb $0x80, %cl
  jae .Lu16_multibyte
  incq %rdi
  incq %rax
  jmp .Lu16_sc_loop

.Lu16_multibyte:
  /* 2-byte: 0xc2..0xdf */
  cmpb $0xc2, %cl
  jb .Lu16_invalid
  cmpb $0xdf, %cl
  ja .Lu16_3byte
  lea 2(%rdi), %r9
  cmpq %r8, %r9
  ja .Lu16_invalid
  movzbl 1(%rdi), %edx
  andb $0xc0, %dl
  cmpb $0x80, %dl
  jne .Lu16_invalid
  movq %r9, %rdi
  incq %rax
  jmp .Lu16_sc_loop

.Lu16_3byte:
  /* 3-byte: 0xe0..0xef */
  cmpb $0xef, %cl
  ja .Lu16_4byte
  lea 3(%rdi), %r9
  cmpq %r8, %r9
  ja .Lu16_invalid
  movzbl 1(%rdi), %edx              /* b1 */
  movzbl 2(%rdi), %r10d             /* b2 */
  andb $0xc0, %r10b
  cmpb $0x80, %r10b
  jne .Lu16_invalid
  cmpb $0xe0, %cl
  je .Lu16_e0
  cmpb $0xed, %cl
  je .Lu16_ed
  andb $0xc0, %dl
  cmpb $0x80, %dl
  jne .Lu16_invalid
  movq %r9, %rdi
  incq %rax
  jmp .Lu16_sc_loop
.Lu16_e0:
  cmpb $0xa0, %dl
  jb .Lu16_invalid
  cmpb $0xbf, %dl
  ja .Lu16_invalid
  movq %r9, %rdi
  incq %rax
  jmp .Lu16_sc_loop
.Lu16_ed:
  cmpb $0x80, %dl
  jb .Lu16_invalid
  cmpb $0x9f, %dl
  ja .Lu16_invalid
  movq %r9, %rdi
  incq %rax
  jmp .Lu16_sc_loop

.Lu16_4byte:
  /* 4-byte: 0xf0..0xf4 (adds 2 UTF-16 code units = surrogate pair) */
  cmpb $0xf4, %cl
  ja .Lu16_invalid
  lea 4(%rdi), %r9
  cmpq %r8, %r9
  ja .Lu16_invalid
  movzbl 1(%rdi), %edx              /* b1 */
  movzbl 2(%rdi), %r10d             /* b2 */
  movzbl 3(%rdi), %r11d             /* b3 */
  andb $0xc0, %r10b
  cmpb $0x80, %r10b
  jne .Lu16_invalid
  andb $0xc0, %r11b
  cmpb $0x80, %r11b
  jne .Lu16_invalid
  cmpb $0xf0, %cl
  je .Lu16_f0
  cmpb $0xf4, %cl
  je .Lu16_f4
  andb $0xc0, %dl
  cmpb $0x80, %dl
  jne .Lu16_invalid
  movq %r9, %rdi
  addq $2, %rax
  jmp .Lu16_sc_loop
.Lu16_f0:
  cmpb $0x90, %dl
  jb .Lu16_invalid
  cmpb $0xbf, %dl
  ja .Lu16_invalid
  movq %r9, %rdi
  addq $2, %rax
  jmp .Lu16_sc_loop
.Lu16_f4:
  cmpb $0x80, %dl
  jb .Lu16_invalid
  cmpb $0x8f, %dl
  ja .Lu16_invalid
  movq %r9, %rdi
  addq $2, %rax
  jmp .Lu16_sc_loop

.Lu16_invalid:
  movq $-1, %rax
.Lu16_done:
  ret
.size csg_asm_utf8_to_utf16_len, .-csg_asm_utf8_to_utf16_len

/* --------------------------------------------------------------------------
 * size_t csg_asm_count_codepoints(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32B (b & 0xc0) != 0x80 + popcntl.
 * -------------------------------------------------------------------------- */
.globl csg_asm_count_codepoints
.type csg_asm_count_codepoints, @function
csg_asm_count_codepoints:
  xorq %rax, %rax
  testq %rsi, %rsi
  jz .Lccp_done

  cmpq $32, %rsi
  jb .Lccp_scalar

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lccp_check
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi
  xorq %rax, %rax

.Lccp_check:
  movl %ecx, %r8d
  andl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %r8d
  cmpl $(CSG_ASM_CAP_AVX2 | CSG_ASM_CAP_SSE42), %r8d
  jne .Lccp_scalar

  movl $0xc0, %ecx
  vmovd %ecx, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* 0xc0 */
  movl $0x80, %ecx
  vmovd %ecx, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* 0x80 */

.p2align 4
.Lccp_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpand %ymm1, %ymm0, %ymm0
  vpcmpeqb %ymm2, %ymm0, %ymm0
  vpmovmskb %ymm0, %ecx
  notl %ecx
  popcntl %ecx, %ecx
  addq %rcx, %rax
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lccp_avx2_loop

  vzeroupper
  testq %rsi, %rsi
  jz .Lccp_done

.Lccp_scalar:
.p2align 4
.Lccp_sc_loop:
  movzbl (%rdi), %ecx
  andl $0xc0, %ecx
  cmpl $0x80, %ecx
  setne %dl
  movzbl %dl, %edx
  addq %rdx, %rax
  incq %rdi
  decq %rsi
  jnz .Lccp_sc_loop

.Lccp_done:
  ret
.size csg_asm_count_codepoints, .-csg_asm_count_codepoints

/* --------------------------------------------------------------------------
 * size_t csg_asm_find_char_any4(const uint8_t *buf, size_t len,
 *                               uint8_t c0, uint8_t c1, uint8_t c2, uint8_t c3)
 * rdi = buf, rsi = len, edx = c0, ecx = c1, r8d = c2, r9d = c3
 * AVX2 32B 4-way vpcmpeqb + vpor + vpmovmskb + tzcntl.
 * Returns byte offset or len if not found.
 * -------------------------------------------------------------------------- */
.globl csg_asm_find_char_any4
.type csg_asm_find_char_any4, @function
csg_asm_find_char_any4:
  testq %rsi, %rsi
  jz .Lf4_not_found

  xorq %rax, %rax                   /* i = 0 */
  cmpq $32, %rsi
  jb .Lf4_scalar

  movl csg_asm_caps_cached(%rip), %r10d
  testl $CSG_CAPS_INIT_BIT, %r10d
  jnz .Lf4_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  pushq %r8
  pushq %r9
  call csg_asm_caps
  movl %eax, %r10d
  popq %r9
  popq %r8
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi
  xorq %rax, %rax

.Lf4_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %r10d
  jz .Lf4_scalar

  vmovd %edx, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* c0 */
  vmovd %ecx, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* c1 */
  vmovd %r8d, %xmm3
  vpbroadcastb %xmm3, %ymm3         /* c2 */
  vmovd %r9d, %xmm4
  vpbroadcastb %xmm4, %ymm4         /* c3 */

  movq %rsi, %r10
  subq $32, %r10                    /* last valid 32B start */

.p2align 4
.Lf4_avx2_loop:
  vmovdqu (%rdi,%rax), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm5
  vpcmpeqb %ymm2, %ymm0, %ymm6
  vpor %ymm6, %ymm5, %ymm5
  vpcmpeqb %ymm3, %ymm0, %ymm6
  vpcmpeqb %ymm4, %ymm0, %ymm7
  vpor %ymm7, %ymm6, %ymm6
  vpor %ymm6, %ymm5, %ymm5
  vpmovmskb %ymm5, %r11d
  testl %r11d, %r11d
  jnz .Lf4_avx2_hit
  addq $32, %rax
  cmpq %r10, %rax
  jbe .Lf4_avx2_loop

  vzeroupper
  cmpq %rsi, %rax
  jae .Lf4_not_found
  jmp .Lf4_scalar

.Lf4_avx2_hit:
  tzcntl %r11d, %r11d
  addq %r11, %rax
  vzeroupper
  ret

.Lf4_scalar:
.p2align 4
.Lf4_sc_loop:
  movzbl (%rdi,%rax), %r10d
  cmpb %dl, %r10b
  je .Lf4_ret
  cmpb %cl, %r10b
  je .Lf4_ret
  cmpb %r8b, %r10b
  je .Lf4_ret
  cmpb %r9b, %r10b
  je .Lf4_ret
  incq %rax
  cmpq %rsi, %rax
  jb .Lf4_sc_loop

.Lf4_not_found:
  movq %rsi, %rax
.Lf4_ret:
  ret
.size csg_asm_find_char_any4, .-csg_asm_find_char_any4

/* --------------------------------------------------------------------------
 * ptrdiff_t csg_asm_lz4_decompress(const uint8_t *src, size_t src_len,
 *                                  uint8_t *dst, size_t dst_cap)
 * rdi = src, rsi = src_len, rdx = dst, rcx = dst_cap
 * Standard LZ4 block decompressor. Returns decompressed length or -1.
 * -------------------------------------------------------------------------- */
.globl csg_asm_lz4_decompress
.type csg_asm_lz4_decompress, @function
csg_asm_lz4_decompress:
  testq %rsi, %rsi
  jz .Llz4_empty

  pushq %rbx
  pushq %r12
  pushq %r13
  pushq %r14
  pushq %r15

  movq %rdi, %r12                   /* src start */
  leaq (%rdi,%rsi), %r13            /* src end */
  movq %rdx, %r14                   /* dst start */
  leaq (%rdx,%rcx), %r15            /* dst end */
  movq %rdi, %rsi                   /* ip = src */
  movq %rdx, %rdi                   /* op = dst */

.p2align 4
.Llz4_seq:
  cmpq %r13, %rsi
  jae .Llz4_err

  movzbl (%rsi), %ebx               /* token */
  incq %rsi

  /* Literal length */
  movq %rbx, %rcx
  shrq $4, %rcx
  cmpq $15, %rcx
  jne .Llz4_lit_copy

.Llz4_lit_ext:
  cmpq %r13, %rsi
  jae .Llz4_err
  movzbl (%rsi), %eax
  incq %rsi
  addq %rax, %rcx
  jc .Llz4_err
  cmpq $255, %rax
  je .Llz4_lit_ext

.Llz4_lit_copy:
  /* Check src_end - ip >= lit_len and dst_end - op >= lit_len */
  movq %r13, %rax
  subq %rsi, %rax
  cmpq %rcx, %rax
  jb .Llz4_err
  movq %r15, %rax
  subq %rdi, %rax
  cmpq %rcx, %rax
  jb .Llz4_err

  /* Copy lit_len bytes */
  rep movsb

  /* End of block after literals? */
  cmpq %r13, %rsi
  je .Llz4_ok

  /* Need 2-byte little-endian offset */
  movq %r13, %rax
  subq %rsi, %rax
  cmpq $2, %rax
  jb .Llz4_err
  movzwl (%rsi), %r8d               /* offset */
  addq $2, %rsi
  testq %r8, %r8
  jz .Llz4_err
  movq %rdi, %rax
  subq %r14, %rax                   /* current out len */
  cmpq %r8, %rax
  jb .Llz4_err

  /* Match length = (token & 15) + 4 */
  movq %rbx, %rcx
  andq $15, %rcx
  cmpq $15, %rcx
  jne .Llz4_ml_done

.Llz4_ml_ext:
  cmpq %r13, %rsi
  jae .Llz4_err
  movzbl (%rsi), %eax
  incq %rsi
  addq %rax, %rcx
  jc .Llz4_err
  cmpq $255, %rax
  je .Llz4_ml_ext

.Llz4_ml_done:
  addq $4, %rcx
  jc .Llz4_err

  /* Check dst_end - op >= match_len */
  movq %r15, %rax
  subq %rdi, %rax
  cmpq %rcx, %rax
  jb .Llz4_err

  /* Match source = op - offset */
  movq %rdi, %r9
  subq %r8, %r9

  /* Non-overlapping 8-byte fast path when offset >= 8 */
  cmpq $8, %r8
  jb .Llz4_match_overlap
.p2align 4
.Llz4_match_qword:
  cmpq $8, %rcx
  jb .Llz4_match_byte
  movq (%r9), %rax
  movq %rax, (%rdi)
  addq $8, %r9
  addq $8, %rdi
  subq $8, %rcx
  jmp .Llz4_match_qword

.Llz4_match_overlap:
  /* Special RLE fast path when offset == 1 */
  cmpq $1, %r8
  jne .Llz4_match_byte
  movzbl (%r9), %eax
  rep stosb
  cmpq %r13, %rsi
  je .Llz4_ok
  jmp .Llz4_seq

.p2align 4
.Llz4_match_byte:
  testq %rcx, %rcx
  jz .Llz4_after_match
  movzbl (%r9), %eax
  movb %al, (%rdi)
  incq %r9
  incq %rdi
  decq %rcx
  jnz .Llz4_match_byte
.Llz4_after_match:
  cmpq %r13, %rsi
  je .Llz4_ok
  jmp .Llz4_seq

.Llz4_ok:
  movq %rdi, %rax
  subq %r14, %rax
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbx
  ret

.Llz4_err:
  movq $-1, %rax
  popq %r15
  popq %r14
  popq %r13
  popq %r12
  popq %rbx
  ret

.Llz4_empty:
  xorq %rax, %rax
  ret
.size csg_asm_lz4_decompress, .-csg_asm_lz4_decompress

/* --------------------------------------------------------------------------
 * int csg_asm_is_binary_buf(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32B/iter scan for NUL byte 0x00. Returns 1 if binary else 0.
 * -------------------------------------------------------------------------- */
.globl csg_asm_is_binary_buf
.type csg_asm_is_binary_buf, @function
csg_asm_is_binary_buf:
  testq %rsi, %rsi
  jz .Lib_no

  cmpq $32, %rsi
  jb .Lib_scalar

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lib_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi

.Lib_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %ecx
  jz .Lib_scalar

  vpxor %ymm1, %ymm1, %ymm1         /* zero vector */
.p2align 4
.Lib_avx2_loop:
  vmovdqu (%rdi), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm0
  vpmovmskb %ymm0, %ecx
  testl %ecx, %ecx
  jnz .Lib_yes_avx2
  addq $32, %rdi
  subq $32, %rsi
  cmpq $32, %rsi
  jae .Lib_avx2_loop

  vzeroupper
  testq %rsi, %rsi
  jz .Lib_no

.Lib_scalar:
.p2align 4
.Lib_sc_loop:
  cmpb $0, (%rdi)
  je .Lib_yes
  incq %rdi
  decq %rsi
  jnz .Lib_sc_loop

.Lib_no:
  xorl %eax, %eax
  ret

.Lib_yes_avx2:
  vzeroupper
.Lib_yes:
  movl $1, %eax
  ret
.size csg_asm_is_binary_buf, .-csg_asm_is_binary_buf

/* --------------------------------------------------------------------------
 * size_t csg_asm_find_line_end(const uint8_t *buf, size_t len)
 * rdi = buf, rsi = len
 * AVX2 32B/iter scan for '\n' (0x0a) or '\r' (0x0d).
 * Returns byte offset or len if not found.
 * -------------------------------------------------------------------------- */
.globl csg_asm_find_line_end
.type csg_asm_find_line_end, @function
csg_asm_find_line_end:
  xorq %rax, %rax
  testq %rsi, %rsi
  jz .Lfle_done

  cmpq $32, %rsi
  jb .Lfle_scalar

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lfle_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi
  xorq %rax, %rax

.Lfle_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %ecx
  jz .Lfle_scalar

  movl $0x0a, %ecx
  vmovd %ecx, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* '\n' */
  movl $0x0d, %ecx
  vmovd %ecx, %xmm2
  vpbroadcastb %xmm2, %ymm2         /* '\r' */

  movq %rsi, %r8
  subq $32, %r8                     /* last valid 32B start */

.p2align 4
.Lfle_avx2_loop:
  vmovdqu (%rdi,%rax), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm3
  vpcmpeqb %ymm2, %ymm0, %ymm4
  vpor %ymm4, %ymm3, %ymm3
  vpmovmskb %ymm3, %ecx
  testl %ecx, %ecx
  jnz .Lfle_avx2_hit
  addq $32, %rax
  cmpq %r8, %rax
  jbe .Lfle_avx2_loop

  vzeroupper
  cmpq %rsi, %rax
  jae .Lfle_not_found
  jmp .Lfle_scalar

.Lfle_avx2_hit:
  tzcntl %ecx, %ecx
  addq %rcx, %rax
  vzeroupper
  ret

.Lfle_scalar:
.p2align 4
.Lfle_sc_loop:
  movzbl (%rdi,%rax), %ecx
  cmpb $0x0a, %cl
  je .Lfle_done
  cmpb $0x0d, %cl
  je .Lfle_done
  incq %rax
  cmpq %rsi, %rax
  jb .Lfle_sc_loop

.Lfle_not_found:
  movq %rsi, %rax
.Lfle_done:
  ret
.size csg_asm_find_line_end, .-csg_asm_find_line_end

/* --------------------------------------------------------------------------
 * size_t csg_asm_find_line_start(const uint8_t *buf, size_t pos)
 * rdi = buf, rsi = pos
 * Reverse scan backward from pos to byte immediately after '\n' or 0.
 * -------------------------------------------------------------------------- */
.globl csg_asm_find_line_start
.type csg_asm_find_line_start, @function
csg_asm_find_line_start:
  movq %rsi, %rax                   /* i = pos */
  testq %rax, %rax
  jz .Lfls_done

  cmpq $32, %rax
  jb .Lfls_scalar

  movl csg_asm_caps_cached(%rip), %ecx
  testl $CSG_CAPS_INIT_BIT, %ecx
  jnz .Lfls_check_avx2
  pushq %rdi
  pushq %rsi
  call csg_asm_caps
  movl %eax, %ecx
  popq %rsi
  popq %rdi
  movq %rsi, %rax

.Lfls_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %ecx
  jz .Lfls_scalar

  movl $0x0a, %ecx
  vmovd %ecx, %xmm1
  vpbroadcastb %xmm1, %ymm1         /* '\n' */

.p2align 4
.Lfls_avx2_loop:
  vmovdqu -32(%rdi,%rax), %ymm0
  vpcmpeqb %ymm1, %ymm0, %ymm0
  vpmovmskb %ymm0, %ecx
  testl %ecx, %ecx
  jnz .Lfls_avx2_hit
  subq $32, %rax
  cmpq $32, %rax
  jae .Lfls_avx2_loop

  vzeroupper
  testq %rax, %rax
  jz .Lfls_done
  jmp .Lfls_scalar

.Lfls_avx2_hit:
  bsrl %ecx, %ecx                   /* highest index in [0..31] */
  subq $31, %rax
  addq %rcx, %rax                   /* (rax - 32) + idx + 1 */
  vzeroupper
  ret

.Lfls_scalar:
.p2align 4
.Lfls_sc_loop:
  cmpb $0x0a, -1(%rdi,%rax)
  je .Lfls_done
  decq %rax
  jnz .Lfls_sc_loop

.Lfls_done:
  ret
.size csg_asm_find_line_start, .-csg_asm_find_line_start

/* --------------------------------------------------------------------------
 * uint32_t csg_asm_adler32(uint32_t init, const uint8_t *buf, size_t len)
 * edi = init, rsi = buf, rdx = len
 * RFC 1950 Adler-32 mod 65521 with chunked delay-mod (NMAX = 5552).
 * -------------------------------------------------------------------------- */
.globl csg_asm_adler32
.type csg_asm_adler32, @function
csg_asm_adler32:
  movl %edi, %r8d
  andl $0xffff, %r8d                /* a = init & 0xffff */
  movl %edi, %r9d
  shrl $16, %r9d                    /* b = (init >> 16) & 0xffff */
  testq %rdx, %rdx
  jz .La32_done

  movl $65521, %r10d

.p2align 4
.La32_chunk:
  movq %rdx, %rcx
  cmpq $5552, %rcx
  jbe .La32_chunk_ok
  movq $5552, %rcx
.La32_chunk_ok:
  subq %rcx, %rdx

  /* Unroll 4 bytes per iteration */
  movq %rcx, %r11
  shrq $2, %r11
  jz .La32_rem
.p2align 4
.La32_loop4:
  movzbl 0(%rsi), %eax
  addl %eax, %r8d
  addl %r8d, %r9d
  movzbl 1(%rsi), %eax
  addl %eax, %r8d
  addl %r8d, %r9d
  movzbl 2(%rsi), %eax
  addl %eax, %r8d
  addl %r8d, %r9d
  movzbl 3(%rsi), %eax
  addl %eax, %r8d
  addl %r8d, %r9d
  addq $4, %rsi
  decq %r11
  jnz .La32_loop4

.La32_rem:
  andq $3, %rcx
  jz .La32_mod
.p2align 4
.La32_loop1:
  movzbl (%rsi), %eax
  addl %eax, %r8d
  addl %r8d, %r9d
  incq %rsi
  decq %rcx
  jnz .La32_loop1

.La32_mod:
  /* Save remaining len (%rdx) across divl */
  movq %rdx, %r11
  movl %r8d, %eax
  xorl %edx, %edx
  divl %r10d
  movl %edx, %r8d

  movl %r9d, %eax
  xorl %edx, %edx
  divl %r10d
  movl %edx, %r9d

  movq %r11, %rdx
  testq %rdx, %rdx
  jnz .La32_chunk

.La32_done:
  movl %r9d, %eax
  shll $16, %eax
  orl %r8d, %eax
  ret
.size csg_asm_adler32, .-csg_asm_adler32

/* --------------------------------------------------------------------------
 * void csg_asm_xor_bytes(uint8_t *dst, const uint8_t *a, const uint8_t *b, size_t len)
 * rdi = dst, rsi = a, rdx = b, rcx = len
 * AVX2 32B/iter XOR, in-place safe (dst == a, dst == b, or dst == a == b).
 * -------------------------------------------------------------------------- */
.globl csg_asm_xor_bytes
.type csg_asm_xor_bytes, @function
csg_asm_xor_bytes:
  testq %rcx, %rcx
  jz .Lxb_done

  cmpq $32, %rcx
  jb .Lxb_scalar

  movl csg_asm_caps_cached(%rip), %eax
  testl $CSG_CAPS_INIT_BIT, %eax
  jnz .Lxb_check_avx2
  pushq %rdi
  pushq %rsi
  pushq %rdx
  pushq %rcx
  call csg_asm_caps
  popq %rcx
  popq %rdx
  popq %rsi
  popq %rdi

.Lxb_check_avx2:
  testl $CSG_ASM_CAP_AVX2, %eax
  jz .Lxb_scalar

  xorq %rax, %rax
.p2align 4
.Lxb_avx2_loop:
  vmovdqu (%rsi,%rax), %ymm0
  vmovdqu (%rdx,%rax), %ymm1
  vpxor %ymm1, %ymm0, %ymm0
  vmovdqu %ymm0, (%rdi,%rax)
  addq $32, %rax
  subq $32, %rcx
  cmpq $32, %rcx
  jae .Lxb_avx2_loop

  vzeroupper
  addq %rax, %rdi
  addq %rax, %rsi
  addq %rax, %rdx
  testq %rcx, %rcx
  jz .Lxb_done

.Lxb_scalar:
.p2align 4
.Lxb_sc_loop:
  movzbl (%rsi), %eax
  xorb (%rdx), %al
  movb %al, (%rdi)
  incq %rdi
  incq %rsi
  incq %rdx
  decq %rcx
  jnz .Lxb_sc_loop

.Lxb_done:
  ret
.size csg_asm_xor_bytes, .-csg_asm_xor_bytes

/* --------------------------------------------------------------------------
 * uint64_t csg_asm_siphash24(const uint8_t key[16], const uint8_t *msg, size_t len)
 * rdi = key, rsi = msg, rdx = len
 * Canonical SipHash-2-4.
 * -------------------------------------------------------------------------- */
.macro CSG_SIPROUND
  addq %r9, %r8                     /* v0 += v1 */
  rolq $13, %r9                     /* v1 = rotl(v1, 13) */
  xorq %r8, %r9                     /* v1 ^= v0 */
  rolq $32, %r8                     /* v0 = rotl(v0, 32) */
  addq %r11, %r10                   /* v2 += v3 */
  rolq $16, %r11                    /* v3 = rotl(v3, 16) */
  xorq %r10, %r11                   /* v3 ^= v2 */
  addq %r11, %r8                    /* v0 += v3 */
  rolq $21, %r11                    /* v3 = rotl(v3, 21) */
  xorq %r8, %r11                    /* v3 ^= v0 */
  addq %r9, %r10                    /* v2 += v1 */
  rolq $17, %r9                     /* v1 = rotl(v1, 17) */
  xorq %r10, %r9                    /* v1 ^= v2 */
  rolq $32, %r10                    /* v2 = rotl(v2, 32) */
.endm

.globl csg_asm_siphash24
.type csg_asm_siphash24, @function
csg_asm_siphash24:
  movq 0(%rdi), %rax                /* k0 */
  movq 8(%rdi), %rcx                /* k1 */

  movabsq $0x736f6d6570736575, %r8
  xorq %rax, %r8                    /* v0 */
  movabsq $0x646f72616e646f6d, %r9
  xorq %rcx, %r9                    /* v1 */
  movabsq $0x6c7967656e657261, %r10
  xorq %rax, %r10                   /* v2 */
  movabsq $0x7465646279746573, %r11
  xorq %rcx, %r11                   /* v3 */

  movq %rdx, %rdi                   /* save original len for tail byte */
  shlq $56, %rdi                    /* b = len << 56 */

  movq %rdx, %rcx
  shrq $3, %rcx                     /* full 8B blocks */
  jz .Lsip_tail

.p2align 4
.Lsip_block_loop:
  movq (%rsi), %rax
  xorq %rax, %r11
  CSG_SIPROUND
  CSG_SIPROUND
  xorq %rax, %r8
  addq $8, %rsi
  decq %rcx
  jnz .Lsip_block_loop

.Lsip_tail:
  andq $7, %rdx
  jz .Lsip_final_block

  cmpq $7, %rdx
  je .Lsip_t7
  cmpq $6, %rdx
  je .Lsip_t6
  cmpq $5, %rdx
  je .Lsip_t5
  cmpq $4, %rdx
  je .Lsip_t4
  cmpq $3, %rdx
  je .Lsip_t3
  cmpq $2, %rdx
  je .Lsip_t2
  jmp .Lsip_t1

.Lsip_t7:
  movzbl 6(%rsi), %eax
  shlq $48, %rax
  orq %rax, %rdi
.Lsip_t6:
  movzbl 5(%rsi), %eax
  shlq $40, %rax
  orq %rax, %rdi
.Lsip_t5:
  movzbl 4(%rsi), %eax
  shlq $32, %rax
  orq %rax, %rdi
.Lsip_t4:
  movl 0(%rsi), %eax
  orq %rax, %rdi
  jmp .Lsip_final_block
.Lsip_t3:
  movzbl 2(%rsi), %eax
  shlq $16, %rax
  orq %rax, %rdi
.Lsip_t2:
  movzwl 0(%rsi), %eax
  orq %rax, %rdi
  jmp .Lsip_final_block
.Lsip_t1:
  movzbl 0(%rsi), %eax
  orq %rax, %rdi

.Lsip_final_block:
  xorq %rdi, %r11
  CSG_SIPROUND
  CSG_SIPROUND
  xorq %rdi, %r8

  xorq $0xff, %r10
  CSG_SIPROUND
  CSG_SIPROUND
  CSG_SIPROUND
  CSG_SIPROUND

  movq %r8, %rax
  xorq %r9, %rax
  xorq %r10, %rax
  xorq %r11, %rax
  ret
.size csg_asm_siphash24, .-csg_asm_siphash24

.section .note.GNU-stack,"",@progbits

#endif /* defined(__x86_64__) */
