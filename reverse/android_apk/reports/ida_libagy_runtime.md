# IDA Pro Hex-Rays decompilation: libagy_runtime.so

## Host string xrefs

- `__host_rpc_cancel` (`0x33f6`): xrefs 
- `__host_webrtc_signal` (`0x36a6`): xrefs 
- `__host_stream_open` (`0x38b1`): xrefs 
- `__host_emit` (`0x38c4`): xrefs 
- `__host_stream_close` (`0x4314`): xrefs 
- `__host_webrtc_open` (`0x4328`): xrefs 
- `JetskiCore` (`0x433c`): xrefs 0x32bdc
- `__host_clear_timeout` (`0x49e0`): xrefs 
- `__host_bidi_open` (`0x4beb`): xrefs 
- `__host_mesh_key` (`0x5020`): xrefs 
- `__host_dictation` (`0x540f`): xrefs 
- `__host_webrtc_close` (`0x585b`): xrefs 
- `__host_rpc` (`0x5c05`): xrefs 
- `__host_set_timeout` (`0x6a9f`): xrefs 
- `__host_bidi_close` (`0x6cb3`): xrefs 
- `__host_log` (`0x6ffa`): xrefs 
- `__host_bidi_send` (`0x7005`): xrefs 
- `__host_bidi_half_close` (`0x740c`): xrefs 
- `__host_webrtc_send` (`0x7423`): xrefs 

## Decompiled EngineNatives JNI functions

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeLoadBytecode (`0x2f7a4`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeLoadBytecode(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        __int64 a4)
{
  __int64 v6; // rsi
  __int64 v7; // rbp
  __int64 v8; // rsi
  size_t v9; // rax
  __int64 v10; // r12
  unsigned int v11; // r13d
  unsigned int v12; // ebp
  __int64 v13; // rax
  __int64 v14; // rcx
  __int128 *v16; // [rsp+8h] [rbp-880h] BYREF
  __int128 v17; // [rsp+10h] [rbp-878h] BYREF
  __int64 v18; // [rsp+20h] [rbp-868h]
  _QWORD v19[4]; // [rsp+28h] [rbp-860h] BYREF
  char v20[2056]; // [rsp+48h] [rbp-840h] BYREF
  unsigned __int64 v21; // [rsp+850h] [rbp-38h]

  v21 = __readfsqword(0x28u);
  sub_2F99C(v19, a1, a4);
  v6 = v19[2];
  if ( v19[1] == 0 || v19[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(v20, 0, sizeof(v20));
    v7 = (unsigned int)sub_3256D(*(_QWORD *)a3, v6, v19[3], v20);
    *(_BYTE *)(a3 + 36) = 0;
    v18 = 0;
    v17 = 0;
    v16 = &v17;
    sub_319E0(&v16, v7);
    v8 = (unsigned int)v7;
    if ( (_DWORD)v7 != 0 )
      v8 = *(unsigned int *)&v20[2052];
    sub_319E0(&v16, v8);
    if ( (_DWORD)v7 != 0 )
    {
      v9 = strnlen(&v20[4], 0x800u);
      sub_317DA(&v16, &v20[4], v9);
    }
    else
    {
      sub_319E0(&v16, 0);
    }
    sub_319E0(&v16, 0);
    sub_319E0(&v16, 0);
    sub_319E0(&v16, *(unsigned int *)(a3 + 32));
    v11 = DWORD2(v17) - v17;
    v12 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v10 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v12 + DWORD2(v17) - (_DWORD)v17);
    if ( v10 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v10, 0, v11, v17);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v10,
        v11,
        v12,
        *(_QWORD *)(a3 + 8));
    }
    v13 = *(_QWORD *)(a3 + 8);
    v14 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v13;
    if ( (unsigned __int64)(v14 - v13) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v17);
  }
  else
  {
    v10 = 0;
  }
  sub_2F9E0(v19);
  return v10;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvokeBytes (`0x2fcd4`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvokeBytes(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        __int64 a4,
        __int64 a5)
{
  __int64 v8; // r15
  char *v9; // rsi
  __int64 v10; // r15
  unsigned int v11; // ebp
  __int64 v12; // rsi
  size_t v13; // rax
  unsigned int v14; // r13d
  unsigned int v15; // ebp
  __int64 v16; // rax
  __int64 v17; // rcx
  __int128 *v19; // [rsp+8h] [rbp-8C0h] BYREF
  __int128 v20; // [rsp+10h] [rbp-8B8h] BYREF
  __int64 v21; // [rsp+20h] [rbp-8A8h]
  char v22; // [rsp+30h] [rbp-898h] BYREF
  char v23; // [rsp+31h] [rbp-897h] BYREF
  char *v24; // [rsp+40h] [rbp-888h]
  _BYTE v25[8]; // [rsp+48h] [rbp-880h] BYREF
  __int64 v26; // [rsp+50h] [rbp-878h]
  __int64 v27; // [rsp+58h] [rbp-870h]
  __int64 v28; // [rsp+60h] [rbp-868h]
  _QWORD v29[261]; // [rsp+68h] [rbp-860h] BYREF
  unsigned __int64 v30; // [rsp+890h] [rbp-38h]

  v30 = __readfsqword(0x28u);
  sub_2F99C(v29, a1, a4);
  sub_2F99C(v25, a1, a5);
  if ( (v29[1] == 0 || v29[2] != 0) && (v8 = v27, v26 == 0 || v27 != 0) )
  {
    sub_2FCA3(&v22, v29);
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v29[4], 0, 0x808u);
    if ( (v22 & 1) != 0 )
      v9 = v24;
    else
      v9 = &v23;
    v11 = sub_32CE0(*(_QWORD *)a3, v9, v8, v28);
    *(_BYTE *)(a3 + 36) = 0;
    v21 = 0;
    v20 = 0;
    v19 = &v20;
    sub_319E0(&v19, v11);
    v12 = v11;
    if ( v11 != 0 )
      v12 = HIDWORD(v29[260]);
    sub_319E0(&v19, v12);
    if ( v11 != 0 )
    {
      v13 = strnlen((const char *)&v29[4] + 4, 0x800u);
      sub_317DA(&v19, (char *)&v29[4] + 4, v13);
    }
    else
    {
      sub_319E0(&v19, 0);
    }
    sub_319E0(&v19, 0);
    sub_319E0(&v19, 0);
    sub_319E0(&v19, *(unsigned int *)(a3 + 32));
    v14 = DWORD2(v20) - v20;
    v15 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v10 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v15 + DWORD2(v20) - (_DWORD)v20);
    if ( v10 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v10, 0, v14, v20);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v10,
        v14,
        v15,
        *(_QWORD *)(a3 + 8));
    }
    v16 = *(_QWORD *)(a3 + 8);
    v17 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v16;
    if ( (unsigned __int64)(v17 - v16) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v20);
    sub_9128E(&v22);
  }
  else
  {
    v10 = 0;
  }
  sub_2F9E0(v25);
  sub_2F9E0(v29);
  return v10;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeCreate (`0x2f63c`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeCreate(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        __int64 a4,
        __int64 a5)
{
  __int64 v8; // rbx
  int v9; // edx
  int v10; // ecx
  int v11; // r8d
  int v12; // r9d
  __int64 v13; // rax

  v8 = sub_95B91(40);
  *(_OWORD *)v8 = 0;
  *(_QWORD *)(v8 + 32) = 0;
  *(_OWORD *)(v8 + 16) = 0;
  v13 = sub_31DDD((unsigned int)sub_2F6C6, v8, v9, v10, v11, v12, a3, a4, a5);
  *(_QWORD *)v8 = v13;
  if ( v13 == 0 )
  {
    sub_31C64(v8 + 8);
    sub_91ECD(v8, 40);
    return 0;
  }
  return v8;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvoke (`0x2fa01`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvoke(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        __int64 a4,
        __int64 a5)
{
  __int64 v8; // r15
  char *v9; // rsi
  char *v10; // rdx
  unsigned int v11; // ebp
  __int64 v12; // rsi
  size_t v13; // rax
  char *v14; // r15
  size_t v15; // rdx
  unsigned int v16; // r13d
  unsigned int v17; // ebp
  __int64 v18; // rax
  __int64 v19; // rcx
  __int128 *v21; // [rsp+0h] [rbp-8D8h] BYREF
  char *s; // [rsp+8h] [rbp-8D0h] BYREF
  __int128 v23; // [rsp+10h] [rbp-8C8h] BYREF
  __int64 v24; // [rsp+20h] [rbp-8B8h]
  char v25; // [rsp+28h] [rbp-8B0h] BYREF
  char v26; // [rsp+29h] [rbp-8AFh] BYREF
  char *v27; // [rsp+38h] [rbp-8A0h]
  char v28; // [rsp+40h] [rbp-898h] BYREF
  char v29; // [rsp+41h] [rbp-897h] BYREF
  char *v30; // [rsp+50h] [rbp-888h]
  _BYTE v31[8]; // [rsp+58h] [rbp-880h] BYREF
  __int64 v32; // [rsp+60h] [rbp-878h]
  __int64 v33; // [rsp+68h] [rbp-870h]
  _QWORD v34[261]; // [rsp+78h] [rbp-860h] BYREF
  unsigned __int64 v35; // [rsp+8A0h] [rbp-38h]

  v35 = __readfsqword(0x28u);
  sub_2F99C(v34, a1, a4);
  sub_2F99C(v31, a1, a5);
  if ( (v34[1] == 0 || v34[2] != 0) && (v32 == 0 || v33 != 0) )
  {
    sub_2FCA3(&v28, v34);
    sub_2FCA3(&v25, v31);
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v34[4], 0, 0x808u);
    s = nullptr;
    if ( (v28 & 1) != 0 )
      v9 = v30;
    else
      v9 = &v29;
    if ( (v25 & 1) != 0 )
      v10 = v27;
    else
      v10 = &v26;
    v11 = sub_329BD(*(_QWORD *)a3, v9, v10, &s);
    *(_BYTE *)(a3 + 36) = 0;
    v24 = 0;
    v23 = 0;
    v21 = &v23;
    sub_319E0(&v21, v11);
    v12 = v11;
    if ( v11 != 0 )
      v12 = HIDWORD(v34[260]);
    sub_319E0(&v21, v12);
    if ( v11 != 0 )
    {
      v13 = strnlen((const char *)&v34[4] + 4, 0x800u);
      sub_317DA(&v21, (char *)&v34[4] + 4, v13);
    }
    else
    {
      sub_319E0(&v21, 0);
    }
    sub_319E0(&v21, s != nullptr);
    v14 = s;
    if ( s != nullptr )
      v15 = strlen(s);
    else
      v15 = 0;
    sub_317DA(&v21, v14, v15);
    free(s);
    sub_319E0(&v21, *(unsigned int *)(a3 + 32));
    v16 = DWORD2(v23) - v23;
    v17 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v8 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v17 + DWORD2(v23) - (_DWORD)v23);
    if ( v8 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v8, 0, v16, v23);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v8,
        v16,
        v17,
        *(_QWORD *)(a3 + 8));
    }
    v18 = *(_QWORD *)(a3 + 8);
    v19 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v18;
    if ( (unsigned __int64)(v19 - v18) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v23);
    sub_9128E(&v25);
    sub_9128E(&v28);
  }
  else
  {
    v8 = 0;
  }
  sub_2F9E0(v31);
  sub_2F9E0(v34);
  return v8;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamFrame (`0x3041f`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamFrame(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5)
{
  __int64 v8; // rdx
  unsigned int v9; // ebp
  __int64 v10; // rsi
  size_t v11; // rax
  __int64 v12; // r12
  unsigned int v13; // r13d
  unsigned int v14; // ebp
  __int64 v15; // rax
  __int64 v16; // rcx
  __int128 *v18; // [rsp+8h] [rbp-880h] BYREF
  __int128 v19; // [rsp+10h] [rbp-878h] BYREF
  __int64 v20; // [rsp+20h] [rbp-868h]
  _QWORD v21[261]; // [rsp+28h] [rbp-860h] BYREF
  unsigned __int64 v22; // [rsp+850h] [rbp-38h]

  v22 = __readfsqword(0x28u);
  sub_2F99C(v21, a1, a5);
  v8 = v21[2];
  if ( v21[1] == 0 || v21[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v21[4], 0, 0x808u);
    v9 = sub_32FE6(*(_QWORD *)a3, a4, v8, v21[3]);
    *(_BYTE *)(a3 + 36) = 0;
    v20 = 0;
    v19 = 0;
    v18 = &v19;
    sub_319E0(&v18, v9);
    v10 = v9;
    if ( v9 != 0 )
      v10 = HIDWORD(v21[260]);
    sub_319E0(&v18, v10);
    if ( v9 != 0 )
    {
      v11 = strnlen((const char *)&v21[4] + 4, 0x800u);
      sub_317DA(&v18, (char *)&v21[4] + 4, v11);
    }
    else
    {
      sub_319E0(&v18, 0);
    }
    sub_319E0(&v18, 0);
    sub_319E0(&v18, 0);
    sub_319E0(&v18, *(unsigned int *)(a3 + 32));
    v13 = DWORD2(v19) - v19;
    v14 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v12 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v14 + DWORD2(v19) - (_DWORD)v19);
    if ( v12 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v12, 0, v13, v19);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v12,
        v13,
        v14,
        *(_QWORD *)(a3 + 8));
    }
    v15 = *(_QWORD *)(a3 + 8);
    v16 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v15;
    if ( (unsigned __int64)(v16 - v15) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v19);
  }
  else
  {
    v12 = 0;
  }
  sub_2F9E0(v21);
  return v12;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamEnd (`0x30617`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamEnd(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        int a4,
        int a5,
        int a6,
        int a7,
        __int64 a8,
        __int64 a9,
        __int64 a10)
{
  __int64 v13; // rbp
  __int64 v14; // r13
  __int64 v15; // r15
  __int64 v16; // r15
  char *v18; // r9
  char *v19; // rax
  char *v20; // r11
  unsigned int v21; // ebp
  __int64 v22; // rsi
  size_t v23; // rax
  unsigned int v24; // r13d
  unsigned int v25; // ebp
  __int64 v26; // rax
  __int64 v27; // rcx
  __int128 v28; // [rsp-20h] [rbp-938h]
  __int128 *v29; // [rsp+0h] [rbp-918h] BYREF
  int v30; // [rsp+8h] [rbp-910h]
  int v31; // [rsp+Ch] [rbp-90Ch]
  __int128 v32; // [rsp+10h] [rbp-908h] BYREF
  __int64 v33; // [rsp+20h] [rbp-8F8h]
  char v34; // [rsp+30h] [rbp-8E8h] BYREF
  char v35; // [rsp+31h] [rbp-8E7h] BYREF
  char *v36; // [rsp+40h] [rbp-8D8h]
  char v37; // [rsp+48h] [rbp-8D0h] BYREF
  char v38; // [rsp+49h] [rbp-8CFh] BYREF
  char *v39; // [rsp+58h] [rbp-8C0h]
  char v40; // [rsp+60h] [rbp-8B8h] BYREF
  char v41; // [rsp+61h] [rbp-8B7h] BYREF
  __int64 v42; // [rsp+70h] [rbp-8A8h]
  _BYTE v43[8]; // [rsp+78h] [rbp-8A0h] BYREF
  __int64 v44; // [rsp+80h] [rbp-898h]
  __int64 v45; // [rsp+88h] [rbp-890h]
  _BYTE v46[8]; // [rsp+98h] [rbp-880h] BYREF
  __int64 v47; // [rsp+A0h] [rbp-878h]
  __int64 v48; // [rsp+A8h] [rbp-870h]
  _QWORD v49[4]; // [rsp+B8h] [rbp-860h] BYREF
  char v50[2056]; // [rsp+D8h] [rbp-840h] BYREF
  unsigned __int64 v51; // [rsp+8E0h] [rbp-38h]

  v31 = a6;
  v30 = a5;
  v51 = __readfsqword(0x28u);
  sub_2F99C(v49, a1, a8);
  sub_2F99C(v46, a1, a9);
  sub_2F99C(v43, a1, a10);
  v13 = v49[1];
  if ( (v49[1] == 0 || v49[2] != 0) && ((v14 = v47, v47 == 0) || v48 != 0) && ((v15 = v44, v44 == 0) || v45 != 0) )
  {
    sub_2FCA3(&v40, v49);
    sub_2FCA3(&v37, v46);
    sub_2FCA3(&v34, v43);
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(v50, 0, sizeof(v50));
    if ( (v40 & 1) != 0 )
      LODWORD(v18) = v42;
    else
      v18 = &v41;
    if ( v13 == 0 )
      LODWORD(v18) = 0;
    if ( (v37 & 1) != 0 )
      v19 = v39;
    else
      v19 = &v38;
    if ( v14 == 0 )
      v19 = nullptr;
    if ( (v34 & 1) != 0 )
      v20 = v36;
    else
      v20 = &v35;
    if ( v15 == 0 )
      v20 = nullptr;
    *((_QWORD *)&v28 + 1) = v20;
    *(_QWORD *)&v28 = v19;
    v21 = sub_330A6(*(_QWORD *)a3, a4, v30, v31, a7, (_DWORD)v18, v28, (__int64)v50);
    *(_BYTE *)(a3 + 36) = 0;
    v33 = 0;
    v32 = 0;
    v29 = &v32;
    sub_319E0(&v29, v21);
    v22 = v21;
    if ( v21 != 0 )
      v22 = *(unsigned int *)&v50[2052];
    sub_319E0(&v29, v22);
    if ( v21 != 0 )
    {
      v23 = strnlen(&v50[4], 0x800u);
      sub_317DA(&v29, &v50[4], v23);
    }
    else
    {
      sub_319E0(&v29, 0);
    }
    sub_319E0(&v29, 0);
    sub_319E0(&v29, 0);
    sub_319E0(&v29, *(unsigned int *)(a3 + 32));
    v24 = DWORD2(v32) - v32;
    v25 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v16 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v25 + DWORD2(v32) - (_DWORD)v32);
    if ( v16 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v16, 0, v24, v32);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v16,
        v24,
        v25,
        *(_QWORD *)(a3 + 8));
    }
    v26 = *(_QWORD *)(a3 + 8);
    v27 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v26;
    if ( (unsigned __int64)(v27 - v26) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v32);
    sub_9128E(&v34);
    sub_9128E(&v37);
    sub_9128E(&v40);
  }
  else
  {
    v16 = 0;
  }
  sub_2F9E0(v43);
  sub_2F9E0(v46);
  sub_2F9E0(v49);
  return v16;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiEnd (`0x30b49`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiEnd(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        int a4,
        int a5,
        int a6,
        int a7,
        __int64 a8,
        __int64 a9,
        __int64 a10)
{
  __int64 v13; // rbp
  __int64 v14; // r13
  __int64 v15; // r15
  __int64 v16; // r15
  char *v18; // r9
  char *v19; // rax
  char *v20; // r11
  unsigned int v21; // ebp
  __int64 v22; // rsi
  size_t v23; // rax
  unsigned int v24; // r13d
  unsigned int v25; // ebp
  __int64 v26; // rax
  __int64 v27; // rcx
  __int128 v28; // [rsp-20h] [rbp-938h]
  __int128 *v29; // [rsp+0h] [rbp-918h] BYREF
  int v30; // [rsp+8h] [rbp-910h]
  int v31; // [rsp+Ch] [rbp-90Ch]
  __int128 v32; // [rsp+10h] [rbp-908h] BYREF
  __int64 v33; // [rsp+20h] [rbp-8F8h]
  char v34; // [rsp+30h] [rbp-8E8h] BYREF
  char v35; // [rsp+31h] [rbp-8E7h] BYREF
  char *v36; // [rsp+40h] [rbp-8D8h]
  char v37; // [rsp+48h] [rbp-8D0h] BYREF
  char v38; // [rsp+49h] [rbp-8CFh] BYREF
  char *v39; // [rsp+58h] [rbp-8C0h]
  char v40; // [rsp+60h] [rbp-8B8h] BYREF
  char v41; // [rsp+61h] [rbp-8B7h] BYREF
  __int64 v42; // [rsp+70h] [rbp-8A8h]
  _BYTE v43[8]; // [rsp+78h] [rbp-8A0h] BYREF
  __int64 v44; // [rsp+80h] [rbp-898h]
  __int64 v45; // [rsp+88h] [rbp-890h]
  _BYTE v46[8]; // [rsp+98h] [rbp-880h] BYREF
  __int64 v47; // [rsp+A0h] [rbp-878h]
  __int64 v48; // [rsp+A8h] [rbp-870h]
  _QWORD v49[4]; // [rsp+B8h] [rbp-860h] BYREF
  char v50[2056]; // [rsp+D8h] [rbp-840h] BYREF
  unsigned __int64 v51; // [rsp+8E0h] [rbp-38h]

  v31 = a6;
  v30 = a5;
  v51 = __readfsqword(0x28u);
  sub_2F99C(v49, a1, a8);
  sub_2F99C(v46, a1, a9);
  sub_2F99C(v43, a1, a10);
  v13 = v49[1];
  if ( (v49[1] == 0 || v49[2] != 0) && ((v14 = v47, v47 == 0) || v48 != 0) && ((v15 = v44, v44 == 0) || v45 != 0) )
  {
    sub_2FCA3(&v40, v49);
    sub_2FCA3(&v37, v46);
    sub_2FCA3(&v34, v43);
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(v50, 0, sizeof(v50));
    if ( (v40 & 1) != 0 )
      LODWORD(v18) = v42;
    else
      v18 = &v41;
    if ( v13 == 0 )
      LODWORD(v18) = 0;
    if ( (v37 & 1) != 0 )
      v19 = v39;
    else
      v19 = &v38;
    if ( v14 == 0 )
      v19 = nullptr;
    if ( (v34 & 1) != 0 )
      v20 = v36;
    else
      v20 = &v35;
    if ( v15 == 0 )
      v20 = nullptr;
    *((_QWORD *)&v28 + 1) = v20;
    *(_QWORD *)&v28 = v19;
    v21 = sub_33202(*(_QWORD *)a3, a4, v30, v31, a7, (_DWORD)v18, v28, (__int64)v50);
    *(_BYTE *)(a3 + 36) = 0;
    v33 = 0;
    v32 = 0;
    v29 = &v32;
    sub_319E0(&v29, v21);
    v22 = v21;
    if ( v21 != 0 )
      v22 = *(unsigned int *)&v50[2052];
    sub_319E0(&v29, v22);
    if ( v21 != 0 )
    {
      v23 = strnlen(&v50[4], 0x800u);
      sub_317DA(&v29, &v50[4], v23);
    }
    else
    {
      sub_319E0(&v29, 0);
    }
    sub_319E0(&v29, 0);
    sub_319E0(&v29, 0);
    sub_319E0(&v29, *(unsigned int *)(a3 + 32));
    v24 = DWORD2(v32) - v32;
    v25 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v16 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v25 + DWORD2(v32) - (_DWORD)v32);
    if ( v16 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v16, 0, v24, v32);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v16,
        v24,
        v25,
        *(_QWORD *)(a3 + 8));
    }
    v26 = *(_QWORD *)(a3 + 8);
    v27 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v26;
    if ( (unsigned __int64)(v27 - v26) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v32);
    sub_9128E(&v34);
    sub_9128E(&v37);
    sub_9128E(&v40);
  }
  else
  {
    v16 = 0;
  }
  sub_2F9E0(v43);
  sub_2F9E0(v46);
  sub_2F9E0(v49);
  return v16;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeHeapBytes (`0x2f79c`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeHeapBytes(
        __int64 a1,
        __int64 a2,
        __int64 a3)
{
  if ( *(_QWORD *)a3 != 0 )
    return *(_QWORD *)(*(_QWORD *)a3 + 104LL);
  else
    return 0;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnRpcResult (`0x2ff29`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnRpcResult(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        int a4,
        __int64 a5,
        int a6,
        int a7,
        int a8,
        __int64 a9,
        __int64 a10,
        __int64 a11,
        __int64 a12)
{
  __int64 v13; // r15
  __int64 v14; // rbp
  __int64 v15; // rbx
  __int64 v16; // r12
  char *v17; // rbx
  __int64 v18; // r15
  char *v20; // rax
  char *v21; // r11
  char *v22; // r12
  unsigned int v23; // ebp
  __int64 v24; // rsi
  size_t v25; // rax
  _QWORD *v26; // r12
  unsigned int v27; // r13d
  unsigned int v28; // ebp
  __int64 v29; // rdx
  __int64 v30; // rax
  __int64 v31; // rcx
  __int128 *v35; // [rsp+10h] [rbp-978h] BYREF
  int v36[2]; // [rsp+18h] [rbp-970h]
  __int128 v37; // [rsp+20h] [rbp-968h] BYREF
  char *v38; // [rsp+30h] [rbp-958h]
  __int64 v39; // [rsp+38h] [rbp-950h]
  __int128 v40; // [rsp+40h] [rbp-948h] BYREF
  __int64 v41; // [rsp+50h] [rbp-938h]
  char v42; // [rsp+60h] [rbp-928h] BYREF
  char v43; // [rsp+61h] [rbp-927h] BYREF
  char *v44; // [rsp+70h] [rbp-918h]
  char v45; // [rsp+78h] [rbp-910h] BYREF
  char v46; // [rsp+79h] [rbp-90Fh] BYREF
  char *v47; // [rsp+88h] [rbp-900h]
  char v48; // [rsp+90h] [rbp-8F8h] BYREF
  char v49; // [rsp+91h] [rbp-8F7h] BYREF
  char *v50; // [rsp+A0h] [rbp-8E8h]
  _BYTE v51[8]; // [rsp+A8h] [rbp-8E0h] BYREF
  __int64 v52; // [rsp+B0h] [rbp-8D8h]
  __int64 v53; // [rsp+B8h] [rbp-8D0h]
  __int64 v54; // [rsp+C0h] [rbp-8C8h]
  _BYTE v55[8]; // [rsp+C8h] [rbp-8C0h] BYREF
  __int64 v56; // [rsp+D0h] [rbp-8B8h]
  __int64 v57; // [rsp+D8h] [rbp-8B0h]
  _BYTE v58[8]; // [rsp+E8h] [rbp-8A0h] BYREF
  __int64 v59; // [rsp+F0h] [rbp-898h]
  __int64 v60; // [rsp+F8h] [rbp-890h]
  _BYTE v61[8]; // [rsp+108h] [rbp-880h] BYREF
  __int64 v62; // [rsp+110h] [rbp-878h]
  __int64 v63; // [rsp+118h] [rbp-870h]
  _QWORD v64[3]; // [rsp+128h] [rbp-860h] BYREF
  int v65[2]; // [rsp+140h] [rbp-848h]
  __int64 v66[264]; // [rsp+148h] [rbp-840h] BYREF

  v66[257] = __readfsqword(0x28u);
  sub_2F99C(v64, a1, a5);
  sub_2F99C(v61, a1, a9);
  sub_2F99C(v58, a1, a10);
  sub_2F99C(v55, a1, a11);
  sub_2F99C(v51, a1, a12);
  if ( (v64[1] == 0 || v64[2] != 0)
    && ((v13 = v62, v62 == 0) || v63 != 0)
    && ((v14 = v59, v59 == 0) || v60 != 0)
    && (v56 == 0 || v57 != 0)
    && (v15 = v52, v16 = v53, v52 == 0 || v53 != 0) )
  {
    v39 = v56;
    *(_QWORD *)v36 = v64[2];
    sub_2FCA3(&v48, v61);
    sub_2FCA3(&v45, v58);
    sub_2FCA3(&v42, v55);
    v38 = nullptr;
    v37 = 0;
    if ( v15 != 0 && (unsigned __int64)(v54 - 1) <= 0x1FFF )
    {
      v17 = nullptr;
      if ( (unsigned __int8)sub_303F6(v16, v54, 0) == 0 )
      {
        sub_2FCA3(v66, v51);
        sub_31D12(&v37, v66);
        sub_9128E(v66);
        if ( (v37 & 1) != 0 )
          v17 = v38;
        else
          v17 = (char *)&v37 + 1;
      }
    }
    else
    {
      v17 = nullptr;
    }
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(v66, 0, 0x808u);
    if ( (v48 & 1) != 0 )
      v20 = v50;
    else
      v20 = &v49;
    if ( v13 == 0 )
      v20 = nullptr;
    if ( (v45 & 1) != 0 )
      v21 = v47;
    else
      v21 = &v46;
    if ( v14 == 0 )
      v21 = nullptr;
    if ( (v42 & 1) != 0 )
      v22 = v44;
    else
      v22 = &v43;
    if ( v39 == 0 )
      v22 = nullptr;
    v23 = sub_32E05(
            *(_QWORD *)a3,
            a4,
            v36[0],
            v65[0],
            a6,
            a7,
            a8,
            (__int64)v20,
            (__int64)v21,
            (__int64)v22,
            v17,
            (__int64)v66);
    *(_BYTE *)(a3 + 36) = 0;
    v41 = 0;
    v40 = 0;
    v35 = &v40;
    sub_319E0(&v35, v23);
    v24 = v23;
    if ( v23 != 0 )
      v24 = HIDWORD(v66[256]);
    sub_319E0(&v35, v24);
    if ( v23 != 0 )
    {
      v25 = strnlen((const char *)v66 + 4, 0x800u);
      sub_317DA(&v35, (char *)v66 + 4, v25);
    }
    else
    {
      sub_319E0(&v35, 0);
    }
    v26 = (_QWORD *)(a3 + 8);
    sub_319E0(&v35, 0);
    sub_319E0(&v35, 0);
    sub_319E0(&v35, *(unsigned int *)(a3 + 32));
    v27 = DWORD2(v40) - v40;
    v28 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v18 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v28 + DWORD2(v40) - (_DWORD)v40);
    if ( v18 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v18, 0, v27, v40);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v18,
        v27,
        v28,
        *v26);
    }
    v29 = a3;
    v30 = *(_QWORD *)(a3 + 8);
    v31 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v30;
    if ( (unsigned __int64)(v31 - v30) >= 0x100001 )
    {
      sub_31D4C(v26);
      v29 = a3;
    }
    *(_DWORD *)(v29 + 32) = 0;
    sub_31C64(&v40);
    sub_9128E(&v37);
    sub_9128E(&v42);
    sub_9128E(&v45);
    sub_9128E(&v48);
  }
  else
  {
    v18 = 0;
  }
  sub_2F9E0(v51);
  sub_2F9E0(v55);
  sub_2F9E0(v58);
  sub_2F9E0(v61);
  sub_2F9E0(v64);
  return v18;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcMessage (`0x31032`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcMessage(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5,
        unsigned int a6)
{
  __int64 v10; // rdx
  unsigned int v11; // ebp
  __int64 v12; // rsi
  size_t v13; // rax
  __int64 v14; // r12
  unsigned int v15; // r13d
  unsigned int v16; // ebp
  __int64 v17; // rax
  __int64 v18; // rcx
  __int128 *v20; // [rsp+8h] [rbp-880h] BYREF
  __int128 v21; // [rsp+10h] [rbp-878h] BYREF
  __int64 v22; // [rsp+20h] [rbp-868h]
  _QWORD v23[261]; // [rsp+28h] [rbp-860h] BYREF
  unsigned __int64 v24; // [rsp+850h] [rbp-38h]

  v24 = __readfsqword(0x28u);
  sub_2F99C(v23, a1, a5);
  v10 = v23[2];
  if ( v23[1] == 0 || v23[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v23[4], 0, 0x808u);
    v11 = sub_332B1(*(_QWORD *)a3, a4, v10, v23[3], a6);
    *(_BYTE *)(a3 + 36) = 0;
    v22 = 0;
    v21 = 0;
    v20 = &v21;
    sub_319E0(&v20, v11);
    v12 = v11;
    if ( v11 != 0 )
      v12 = HIDWORD(v23[260]);
    sub_319E0(&v20, v12);
    if ( v11 != 0 )
    {
      v13 = strnlen((const char *)&v23[4] + 4, 0x800u);
      sub_317DA(&v20, (char *)&v23[4] + 4, v13);
    }
    else
    {
      sub_319E0(&v20, 0);
    }
    sub_319E0(&v20, 0);
    sub_319E0(&v20, 0);
    sub_319E0(&v20, *(unsigned int *)(a3 + 32));
    v15 = DWORD2(v21) - v21;
    v16 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v14 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v16 + DWORD2(v21) - (_DWORD)v21);
    if ( v14 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v14, 0, v15, v21);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v14,
        v15,
        v16,
        *(_QWORD *)(a3 + 8));
    }
    v17 = *(_QWORD *)(a3 + 8);
    v18 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v17;
    if ( (unsigned __int64)(v18 - v17) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v21);
  }
  else
  {
    v14 = 0;
  }
  sub_2F9E0(v23);
  return v14;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcBufferedLow (`0x31234`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcBufferedLow(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5)
{
  unsigned int v7; // ebp
  __int64 v8; // rsi
  size_t v9; // rax
  unsigned int v10; // r13d
  unsigned int v11; // ebp
  __int64 v12; // r12
  __int64 v13; // rax
  __int64 v14; // rcx
  __int128 *v16; // [rsp+8h] [rbp-860h] BYREF
  __int128 v17; // [rsp+10h] [rbp-858h] BYREF
  __int64 v18; // [rsp+20h] [rbp-848h]
  char v19[2056]; // [rsp+28h] [rbp-840h] BYREF
  unsigned __int64 v20; // [rsp+830h] [rbp-38h]

  v20 = __readfsqword(0x28u);
  if ( *(_BYTE *)(a3 + 36) == 1 )
    abort();
  *(_BYTE *)(a3 + 36) = 1;
  *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
  *(_DWORD *)(a3 + 32) = 0;
  memset(v19, 0, sizeof(v19));
  v7 = sub_33372(*(_QWORD *)a3, a4, a5, v19);
  *(_BYTE *)(a3 + 36) = 0;
  v18 = 0;
  v17 = 0;
  v16 = &v17;
  sub_319E0(&v16, v7);
  v8 = v7;
  if ( v7 != 0 )
    v8 = *(unsigned int *)&v19[2052];
  sub_319E0(&v16, v8);
  if ( v7 != 0 )
  {
    v9 = strnlen(&v19[4], 0x800u);
    sub_317DA(&v16, &v19[4], v9);
  }
  else
  {
    sub_319E0(&v16, 0);
  }
  sub_319E0(&v16, 0);
  sub_319E0(&v16, 0);
  sub_319E0(&v16, *(unsigned int *)(a3 + 32));
  v10 = DWORD2(v17) - v17;
  v11 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
  v12 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v11 + DWORD2(v17) - (_DWORD)v17);
  if ( v12 != 0 )
  {
    (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v12, 0, v10, v17);
    (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
      a1,
      v12,
      v10,
      v11,
      *(_QWORD *)(a3 + 8));
  }
  v13 = *(_QWORD *)(a3 + 8);
  v14 = *(_QWORD *)(a3 + 24);
  *(_QWORD *)(a3 + 16) = v13;
  if ( (unsigned __int64)(v14 - v13) >= 0x100001 )
    sub_31D4C(a3 + 8);
  *(_DWORD *)(a3 + 32) = 0;
  sub_31C64(&v17);
  return v12;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeDestroy (`0x2f775`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeDestroy(
        __int64 a1,
        __int64 a2,
        void **a3)
{
  __int64 result; // rax

  if ( a3 != nullptr )
  {
    sub_3217B(*a3);
    sub_31C64(a3 + 1);
    return sub_91ECD(a3, 40);
  }
  return result;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiMessage (`0x30951`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiMessage(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5)
{
  __int64 v8; // rdx
  unsigned int v9; // ebp
  __int64 v10; // rsi
  size_t v11; // rax
  __int64 v12; // r12
  unsigned int v13; // r13d
  unsigned int v14; // ebp
  __int64 v15; // rax
  __int64 v16; // rcx
  __int128 *v18; // [rsp+8h] [rbp-880h] BYREF
  __int128 v19; // [rsp+10h] [rbp-878h] BYREF
  __int64 v20; // [rsp+20h] [rbp-868h]
  _QWORD v21[261]; // [rsp+28h] [rbp-860h] BYREF
  unsigned __int64 v22; // [rsp+850h] [rbp-38h]

  v22 = __readfsqword(0x28u);
  sub_2F99C(v21, a1, a5);
  v8 = v21[2];
  if ( v21[1] == 0 || v21[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v21[4], 0, 0x808u);
    v9 = sub_331EB(*(_QWORD *)a3, a4, v8, v21[3]);
    *(_BYTE *)(a3 + 36) = 0;
    v20 = 0;
    v19 = 0;
    v18 = &v19;
    sub_319E0(&v18, v9);
    v10 = v9;
    if ( v9 != 0 )
      v10 = HIDWORD(v21[260]);
    sub_319E0(&v18, v10);
    if ( v9 != 0 )
    {
      v11 = strnlen((const char *)&v21[4] + 4, 0x800u);
      sub_317DA(&v18, (char *)&v21[4] + 4, v11);
    }
    else
    {
      sub_319E0(&v18, 0);
    }
    sub_319E0(&v18, 0);
    sub_319E0(&v18, 0);
    sub_319E0(&v18, *(unsigned int *)(a3 + 32));
    v13 = DWORD2(v19) - v19;
    v14 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v12 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v14 + DWORD2(v19) - (_DWORD)v19);
    if ( v12 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v12, 0, v13, v19);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v12,
        v13,
        v14,
        *(_QWORD *)(a3 + 8));
    }
    v15 = *(_QWORD *)(a3 + 8);
    v16 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v15;
    if ( (unsigned __int64)(v16 - v15) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v19);
  }
  else
  {
    v12 = 0;
  }
  sub_2F9E0(v21);
  return v12;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnTimer (`0x30e83`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnTimer(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4)
{
  unsigned int v6; // ebp
  __int64 v7; // rsi
  size_t v8; // rax
  unsigned int v9; // r13d
  unsigned int v10; // ebp
  __int64 v11; // r12
  __int64 v12; // rax
  __int64 v13; // rcx
  __int128 *v15; // [rsp+8h] [rbp-860h] BYREF
  __int128 v16; // [rsp+10h] [rbp-858h] BYREF
  __int64 v17; // [rsp+20h] [rbp-848h]
  char v18[2056]; // [rsp+28h] [rbp-840h] BYREF
  unsigned __int64 v19; // [rsp+830h] [rbp-38h]

  v19 = __readfsqword(0x28u);
  if ( *(_BYTE *)(a3 + 36) == 1 )
    abort();
  *(_BYTE *)(a3 + 36) = 1;
  *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
  *(_DWORD *)(a3 + 32) = 0;
  memset(v18, 0, sizeof(v18));
  v6 = sub_3323C(*(_QWORD *)a3, a4);
  *(_BYTE *)(a3 + 36) = 0;
  v17 = 0;
  v16 = 0;
  v15 = &v16;
  sub_319E0(&v15, v6);
  v7 = v6;
  if ( v6 != 0 )
    v7 = *(unsigned int *)&v18[2052];
  sub_319E0(&v15, v7);
  if ( v6 != 0 )
  {
    v8 = strnlen(&v18[4], 0x800u);
    sub_317DA(&v15, &v18[4], v8);
  }
  else
  {
    sub_319E0(&v15, 0);
  }
  sub_319E0(&v15, 0);
  sub_319E0(&v15, 0);
  sub_319E0(&v15, *(unsigned int *)(a3 + 32));
  v9 = DWORD2(v16) - v16;
  v10 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
  v11 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v10 + DWORD2(v16) - (_DWORD)v16);
  if ( v11 != 0 )
  {
    (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v11, 0, v9, v16);
    (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
      a1,
      v11,
      v9,
      v10,
      *(_QWORD *)(a3 + 8));
  }
  v12 = *(_QWORD *)(a3 + 8);
  v13 = *(_QWORD *)(a3 + 24);
  *(_QWORD *)(a3 + 16) = v12;
  if ( (unsigned __int64)(v13 - v12) >= 0x100001 )
    sub_31D4C(a3 + 8);
  *(_DWORD *)(a3 + 32) = 0;
  sub_31C64(&v16);
  return v11;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcEvent (`0x313e9`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcEvent(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5)
{
  __int64 v8; // rdx
  unsigned int v9; // ebp
  __int64 v10; // rsi
  size_t v11; // rax
  __int64 v12; // r12
  unsigned int v13; // r13d
  unsigned int v14; // ebp
  __int64 v15; // rax
  __int64 v16; // rcx
  __int128 *v18; // [rsp+8h] [rbp-880h] BYREF
  __int128 v19; // [rsp+10h] [rbp-878h] BYREF
  __int64 v20; // [rsp+20h] [rbp-868h]
  _QWORD v21[261]; // [rsp+28h] [rbp-860h] BYREF
  unsigned __int64 v22; // [rsp+850h] [rbp-38h]

  v22 = __readfsqword(0x28u);
  sub_2F99C(v21, a1, a5);
  v8 = v21[2];
  if ( v21[1] == 0 || v21[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v21[4], 0, 0x808u);
    v9 = sub_33413(*(_QWORD *)a3, a4, v8, v21[3]);
    *(_BYTE *)(a3 + 36) = 0;
    v20 = 0;
    v19 = 0;
    v18 = &v19;
    sub_319E0(&v18, v9);
    v10 = v9;
    if ( v9 != 0 )
      v10 = HIDWORD(v21[260]);
    sub_319E0(&v18, v10);
    if ( v9 != 0 )
    {
      v11 = strnlen((const char *)&v21[4] + 4, 0x800u);
      sub_317DA(&v18, (char *)&v21[4] + 4, v11);
    }
    else
    {
      sub_319E0(&v18, 0);
    }
    sub_319E0(&v18, 0);
    sub_319E0(&v18, 0);
    sub_319E0(&v18, *(unsigned int *)(a3 + 32));
    v13 = DWORD2(v19) - v19;
    v14 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v12 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v14 + DWORD2(v19) - (_DWORD)v19);
    if ( v12 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v12, 0, v13, v19);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v12,
        v13,
        v14,
        *(_QWORD *)(a3 + 8));
    }
    v15 = *(_QWORD *)(a3 + 8);
    v16 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v15;
    if ( (unsigned __int64)(v16 - v15) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v19);
  }
  else
  {
    v12 = 0;
  }
  sub_2F9E0(v21);
  return v12;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnMeshKeyResult (`0x315e1`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnMeshKeyResult(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        unsigned int a4,
        __int64 a5)
{
  __int64 v8; // rdx
  unsigned int v9; // ebp
  __int64 v10; // rsi
  size_t v11; // rax
  __int64 v12; // r12
  unsigned int v13; // r13d
  unsigned int v14; // ebp
  __int64 v15; // rax
  __int64 v16; // rcx
  __int128 *v18; // [rsp+8h] [rbp-880h] BYREF
  __int128 v19; // [rsp+10h] [rbp-878h] BYREF
  __int64 v20; // [rsp+20h] [rbp-868h]
  _QWORD v21[261]; // [rsp+28h] [rbp-860h] BYREF
  unsigned __int64 v22; // [rsp+850h] [rbp-38h]

  v22 = __readfsqword(0x28u);
  sub_2F99C(v21, a1, a5);
  v8 = v21[2];
  if ( v21[1] == 0 || v21[2] != 0 )
  {
    if ( *(_BYTE *)(a3 + 36) == 1 )
      abort();
    *(_BYTE *)(a3 + 36) = 1;
    *(_QWORD *)(a3 + 16) = *(_QWORD *)(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    memset(&v21[4], 0, 0x808u);
    v9 = sub_3342A(*(_QWORD *)a3, a4, v8, v21[3]);
    *(_BYTE *)(a3 + 36) = 0;
    v20 = 0;
    v19 = 0;
    v18 = &v19;
    sub_319E0(&v18, v9);
    v10 = v9;
    if ( v9 != 0 )
      v10 = HIDWORD(v21[260]);
    sub_319E0(&v18, v10);
    if ( v9 != 0 )
    {
      v11 = strnlen((const char *)&v21[4] + 4, 0x800u);
      sub_317DA(&v18, (char *)&v21[4] + 4, v11);
    }
    else
    {
      sub_319E0(&v18, 0);
    }
    sub_319E0(&v18, 0);
    sub_319E0(&v18, 0);
    sub_319E0(&v18, *(unsigned int *)(a3 + 32));
    v13 = DWORD2(v19) - v19;
    v14 = *(_DWORD *)(a3 + 16) - *(_DWORD *)(a3 + 8);
    v12 = (*(__int64 (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 1408LL))(a1, v14 + DWORD2(v19) - (_DWORD)v19);
    if ( v12 != 0 )
    {
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(a1, v12, 0, v13, v19);
      (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1664LL))(
        a1,
        v12,
        v13,
        v14,
        *(_QWORD *)(a3 + 8));
    }
    v15 = *(_QWORD *)(a3 + 8);
    v16 = *(_QWORD *)(a3 + 24);
    *(_QWORD *)(a3 + 16) = v15;
    if ( (unsigned __int64)(v16 - v15) >= 0x100001 )
      sub_31D4C(a3 + 8);
    *(_DWORD *)(a3 + 32) = 0;
    sub_31C64(&v19);
  }
  else
  {
    v12 = 0;
  }
  sub_2F9E0(v21);
  return v12;
}

```

