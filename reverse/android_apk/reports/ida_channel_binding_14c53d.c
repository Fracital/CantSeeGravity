__int64 __fastcall sub_14C53D(
        __int64 a1,
        unsigned __int64 a2,
        const char *a3,
        const char *a4,
        __int64 a5,
        unsigned __int64 a6,
        unsigned __int64 *a7)
{
  __int64 result; // rax
  const char *v9; // r14
  const char *v12; // r13
  size_t v13; // r15
  size_t v14; // r14
  unsigned __int64 v15; // r8
  _DWORD *v16; // rax
  __int64 v17; // rax
  const char *v19; // [rsp+10h] [rbp-38h]

  result = 1;
  if ( a7 != nullptr )
  {
    *a7 = 0;
    if ( (a1 != 0 || a2 == 0) && a3 != nullptr && a4 != nullptr && (a6 == 0 || a5 != 0) )
    {
      v9 = a4;
      v12 = a3;
      if ( strcmp(a3, a4) > 0 )
      {
        v12 = v9;
        v9 = a3;
      }
      v13 = strlen(v12);
      v19 = v9;
      v14 = strlen(v9);
      result = 1;
      if ( HIDWORD(a2) == 0 && v13 <= 0xFFFFFFF7 && v14 <= 4294967287u - v13 )
      {
        v15 = a2 + v13 + v14 + 8 + 8;
        *a7 = v15;
        result = 6;
        if ( a5 != 0 && a6 >= v15 )
        {
          v16 = (_DWORD *)sub_14C68B(a5, a1, a2);
          *v16 = _mm_cvtsi128_si32(_mm_shuffle_epi8((__m128i)(v13 + v14 + 8), (__m128i)xmmword_34370));
          v17 = sub_14C68B(v16 + 1, v12, v13);
          sub_14C68B(v17, v19, v14);
          return 0;
        }
      }
    }
  }
  return result;
}
