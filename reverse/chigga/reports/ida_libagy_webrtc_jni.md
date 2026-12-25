# IDA Pro Hex-Rays decompilation: libagy_webrtc_jni.so

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeAddIceCandidate (`0x1451ea`)

```c
unsigned __int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeAddIceCandidate(
        __int64 a1,
        __int64 a2,
        _QWORD *a3,
        __int64 a4,
        __int64 a5,
        unsigned int a6)
{
  char *v10; // rsi
  char *v11; // rdx
  char v13; // [rsp+0h] [rbp-268h] BYREF
  char v14; // [rsp+1h] [rbp-267h] BYREF
  char *v15; // [rsp+10h] [rbp-258h]
  char v16; // [rsp+18h] [rbp-250h] BYREF
  char v17; // [rsp+19h] [rbp-24Fh] BYREF
  char *v18; // [rsp+28h] [rbp-240h]
  _BYTE v19[516]; // [rsp+34h] [rbp-234h] BYREF
  unsigned __int64 v20; // [rsp+238h] [rbp-30h]

  v20 = __readfsqword(0x28u);
  sub_14516E(&v16, a1, a4);
  sub_14516E(&v13, a1, a5);
  memset(v19, 0, sizeof(v19));
  if ( (v16 & 1) != 0 )
    v10 = v18;
  else
    v10 = &v17;
  if ( (v13 & 1) != 0 )
    v11 = v15;
  else
    v11 = &v14;
  if ( (unsigned int)sub_14791C(*a3, v10, v11, a6) != 0 )
    sub_1448B0(a1, v19);
  sub_38336A(&v13);
  sub_38336A(&v16);
  return __readfsqword(0x28u);
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreatePeer (`0x1448cd`)

```c
__int64 *__fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreatePeer(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        __int64 a4,
        __int64 a5,
        __int64 a6,
        __int64 a7,
        char a8,
        __int64 a9,
        __int64 a10)
{
  int v14; // ebp
  __int64 *v15; // r15
  int v16; // eax
  int v17; // r12d
  unsigned int v18; // r13d
  unsigned int v19; // r15d
  __int64 i; // r12
  __int64 v21; // r13
  __int64 v22; // rax
  __int64 v23; // r13
  __int64 v24; // rbp
  __int64 v25; // r12
  __int64 v26; // r15
  unsigned __int64 v27; // r14
  __int64 v28; // rax
  __int64 v29; // rax
  __int128 v30; // kr10_16
  __int64 v31; // r15
  __int64 v32; // r14
  __int64 v33; // rax
  __int64 v34; // r12
  int v35; // r8d
  int v36; // r9d
  __int64 v37; // rax
  __int64 v40; // [rsp+70h] [rbp-328h]
  __int128 v41; // [rsp+80h] [rbp-318h] BYREF
  __int64 v42; // [rsp+90h] [rbp-308h]
  __int64 v43; // [rsp+98h] [rbp-300h]
  __int128 v44; // [rsp+A0h] [rbp-2F8h] BYREF
  __int64 v45; // [rsp+B0h] [rbp-2E8h]
  __int128 v46; // [rsp+C0h] [rbp-2D8h] BYREF
  __int64 v47; // [rsp+D0h] [rbp-2C8h]
  __int128 v48; // [rsp+E0h] [rbp-2B8h] BYREF
  __int64 v49; // [rsp+F0h] [rbp-2A8h]
  __int64 v50; // [rsp+F8h] [rbp-2A0h]
  __int64 v51; // [rsp+100h] [rbp-298h]
  _BOOL4 v52; // [rsp+108h] [rbp-290h]
  __int64 v53; // [rsp+10Ch] [rbp-28Ch]
  int v54; // [rsp+114h] [rbp-284h]
  __int64 v55; // [rsp+118h] [rbp-280h]
  __int128 v56; // [rsp+120h] [rbp-278h] BYREF
  __int64 v57; // [rsp+130h] [rbp-268h]
  _QWORD v58[3]; // [rsp+140h] [rbp-258h] BYREF
  _QWORD v59[72]; // [rsp+158h] [rbp-240h] BYREF

  v59[65] = __readfsqword(0x28u);
  v14 = (*(__int64 (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 1368LL))(a1, a5);
  sub_144E2A(v58, v14);
  if ( v14 > 0 )
    (*(void (__fastcall **)(__int64, __int64, _QWORD, _QWORD, _QWORD))(*(_QWORD *)a1 + 1624LL))(
      a1,
      a5,
      0,
      (unsigned int)v14,
      v58[0]);
  if ( (*(int (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 1368LL))(a1, a6) >= v14
    && (*(int (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 1368LL))(a1, a7) >= v14 )
  {
    v43 = a3;
    v16 = (*(__int64 (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 1368LL))(a1, a4);
    v41 = 0;
    v42 = 0;
    v48 = 0;
    v49 = 0;
    v46 = 0;
    v47 = 0;
    v17 = v16;
    sub_144F06(&v41, v16);
    v18 = 0;
    if ( v17 <= 0 )
      v17 = 0;
    while ( v17 != v18 )
    {
      sub_144F75(v59, a1, a4, v18);
      sub_145854(&v41, v59);
      sub_38336A(v59);
      ++v18;
    }
    v19 = 0;
    if ( v14 <= 0 )
      v14 = 0;
    while ( v14 != v19 )
    {
      sub_144F75(v59, a1, a6, v19);
      sub_145854(&v48, v59);
      sub_38336A(v59);
      sub_144F75(v59, a1, a7, v19);
      sub_145854(&v46, v59);
      sub_38336A(v59);
      ++v19;
    }
    v56 = 0;
    v57 = 0;
    sub_144FBA(&v56, (*((_QWORD *)&v41 + 1) - (_QWORD)v41) / 24LL, (*((_QWORD *)&v41 + 1) - (_QWORD)v41) % 24LL);
    v21 = *((_QWORD *)&v41 + 1);
    for ( i = v41; i != v21; i += 24 )
    {
      if ( (*(_BYTE *)i & 1) != 0 )
        v22 = *(_QWORD *)(i + 16);
      else
        v22 = i + 1;
      v59[0] = v22;
      sub_145A3C(&v56, v59);
    }
    v45 = 0;
    v44 = 0;
    v40 = (unsigned int)v14;
    v23 = 1;
    v24 = 4;
    v25 = 0;
    v26 = 0;
    while ( v40 != v25 )
    {
      v27 = *(int *)(v58[0] + 4 * v25);
      if ( ((__int64)(*((_QWORD *)&v56 + 1) - v56) >> 3) - v26 < v27 )
      {
        sub_144E5C(a1, 1, "ICE server URL counts overrun the URL list.");
        goto LABEL_35;
      }
      v59[0] = v56 + 8 * v26;
      v59[1] = v27;
      if ( (*(_BYTE *)(v48 + 4 * v24 - 16) & 1) != 0 )
        v28 = *(_QWORD *)(v48 + 4 * v24);
      else
        v28 = v23 + v48;
      v59[2] = v28;
      if ( (*(_BYTE *)(v46 + 4 * v24 - 16) & 1) != 0 )
        v29 = *(_QWORD *)(v46 + 4 * v24);
      else
        v29 = v23 + v46;
      v59[3] = v29;
      sub_145B3E(&v44, v59);
      v26 += v27;
      ++v25;
      v23 += 24;
      v24 += 6;
    }
    v30 = v44;
    v31 = (*(__int64 (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 248LL))(a1, a10);
    v32 = (*(__int64 (__fastcall **)(__int64, __int64, const char *, const char *))(*(_QWORD *)a1 + 264LL))(
            a1,
            v31,
            "onNative",
            "(IJ[B[B)V");
    (*(void (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 184LL))(a1, v31);
    if ( v32 != 0 )
    {
      v33 = (*(__int64 (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 168LL))(a1, a10);
      if ( v33 != 0 )
      {
        v34 = v33;
        v15 = (__int64 *)_stop_google_malloc(24);
        *v15 = 0;
        v15[1] = v34;
        v15[2] = v32;
        memset(v59, 0, 0x204u);
        v50 = v30;
        v51 = (__int64)(*((_QWORD *)&v30 + 1) - v30) >> 5;
        v52 = a8 == 1;
        v53 = 0;
        v54 = 0;
        v55 = a9;
        v37 = sub_146C67(
                v43,
                (_DWORD)v15,
                (unsigned int)v59,
                0,
                v35,
                v36,
                v30,
                v51,
                v52,
                0,
                a9,
                sub_145CE4,
                sub_145DDC,
                sub_145EAA,
                sub_145F98,
                sub_145FA2,
                sub_145FAC,
                sub_146094,
                sub_1460A0);
        *v15 = v37;
        if ( v37 != 0 )
          goto LABEL_36;
        (*(void (__fastcall **)(__int64, __int64))(*(_QWORD *)a1 + 176LL))(a1, v15[1]);
        j_j__free_0(v15);
        sub_1448B0(a1, v59);
      }
    }
LABEL_35:
    v15 = nullptr;
LABEL_36:
    sub_145036(&v44);
    sub_145036(&v56);
    sub_145048(&v46);
    sub_145048(&v48);
    sub_145048(&v41);
  }
  else
  {
    sub_144E5C(a1, 1, "ICE server usernames or credentials are missing.");
    v15 = nullptr;
  }
  sub_145036(v58);
  return v15;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSetRemoteAnswer (`0x1450c0`)

```c
unsigned __int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSetRemoteAnswer(
        __int64 a1,
        __int64 a2,
        _QWORD *a3,
        __int64 a4)
{
  __int64 v6; // rdx
  _BYTE *v7; // rsi
  unsigned __int8 v9; // [rsp+8h] [rbp-240h] BYREF
  _BYTE v10[27]; // [rsp+9h] [rbp-23Fh] BYREF
  _BYTE v11[516]; // [rsp+24h] [rbp-224h] BYREF
  unsigned __int64 v12; // [rsp+228h] [rbp-20h]

  v12 = __readfsqword(0x28u);
  sub_14516E(&v9, a1, a4);
  memset(v11, 0, sizeof(v11));
  v6 = v9 >> 1;
  v7 = *(_BYTE **)&v10[15];
  if ( (v9 & 1) != 0 )
    v6 = *(_QWORD *)&v10[7];
  else
    v7 = v10;
  if ( (unsigned int)sub_14767B(*a3, v7, v6, v11) != 0 )
    sub_1448B0(a1, v11);
  sub_38336A(&v9);
  return __readfsqword(0x28u);
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeRequestPathType (`0x145574`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeRequestPathType(
        __int64 a1,
        __int64 a2,
        _QWORD *a3)
{
  return sub_1480D6(*a3);
}

```

### JNI_OnLoad (`0x14476c`)

```c
__int64 __fastcall JNI_OnLoad(__int64 a1)
{
  _DWORD v3[129]; // [rsp+4h] [rbp-214h] BYREF
  unsigned __int64 v4; // [rsp+208h] [rbp-10h]

  v4 = __readfsqword(0x28u);
  qword_3C5E40 = a1;
  if ( pthread_key_create(&key, destr_function) != 0 )
    return -1;
  memset(v3, 0, sizeof(v3));
  if ( (unsigned int)sub_14631A(a1) != 0 )
    __android_log_print(6, "AgyWebrtcJni", "agy_webrtc_android_init failed with status %d", v3[0]);
  return 65542;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyFactory (`0x1448c5`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyFactory(
        __int64 a1,
        __int64 a2,
        void *a3)
{
  return sub_1469ED(a3);
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSend (`0x1454b0`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSend(
        __int64 a1,
        __int64 a2,
        _QWORD *a3,
        __int64 a4,
        char a5)
{
  _QWORD v9[3]; // [rsp+10h] [rbp-248h] BYREF
  _BYTE v10[516]; // [rsp+2Ch] [rbp-22Ch] BYREF
  unsigned __int64 v11; // [rsp+230h] [rbp-28h]

  v11 = __readfsqword(0x28u);
  sub_1453B9(v9, a1, a4);
  memset(v10, 0, sizeof(v10));
  if ( (unsigned int)sub_147DC6(*a3, v9[0], v9[1] - v9[0], a5 == 1) != 0 )
    sub_1448B0(a1, v10);
  sub_145036(v9);
  return 0;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateFactory (`0x14481d`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateFactory(
        __int64 a1,
        __int64 a2,
        __int64 a3,
        char a4)
{
  __int64 v6; // rax
  __int64 result; // rax
  _BYTE v8[516]; // [rsp+Ch] [rbp-21Ch] BYREF
  unsigned __int64 v9; // [rsp+210h] [rbp-18h]

  v9 = __readfsqword(0x28u);
  memset(v8, 0, sizeof(v8));
  v6 = sub_14641A(a1, a3, v8);
  if ( v6 == 0 || (result = sub_14657C(v6, (unsigned __int8)(a4 == 1) << 8, v8)) == 0 )
  {
    sub_1448B0(a1, v8);
    return 0;
  }
  return result;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeBuildChannelBinding (`0x1452c2`)

```c
__int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeBuildChannelBinding(
        __int64 a1,
        __int64 a2,
        _QWORD *a3,
        __int64 a4)
{
  __int64 v6; // rbx
  __int64 v8; // [rsp+10h] [rbp-268h] BYREF
  _QWORD v9[3]; // [rsp+18h] [rbp-260h] BYREF
  _QWORD v10[3]; // [rsp+30h] [rbp-248h] BYREF
  _BYTE v11[516]; // [rsp+4Ch] [rbp-22Ch] BYREF
  unsigned __int64 v12; // [rsp+250h] [rbp-28h]

  v12 = __readfsqword(0x28u);
  sub_1453B9(v10, a1, a4);
  sub_14541C(v9, v10[1] - v10[0] + 288LL);
  v8 = 0;
  memset(v11, 0, sizeof(v11));
  if ( (unsigned int)sub_147C07(
                       *a3,
                       v10[0],
                       LODWORD(v10[1]) - LODWORD(v10[0]),
                       v9[0],
                       LODWORD(v9[1]) - LODWORD(v9[0]),
                       (unsigned int)&v8,
                       (__int64)v11) != 0 )
  {
    sub_1448B0(a1, v11);
    v6 = 0;
  }
  else
  {
    v6 = sub_14544E(a1, v9[0], v8);
  }
  sub_145036(v9);
  sub_145036(v10);
  return v6;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateOffer (`0x145059`)

```c
unsigned __int64 __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateOffer(
        __int64 a1,
        __int64 a2,
        _QWORD *a3)
{
  _BYTE v5[516]; // [rsp+4h] [rbp-214h] BYREF
  unsigned __int64 v6; // [rsp+208h] [rbp-10h]

  v6 = __readfsqword(0x28u);
  memset(v5, 0, sizeof(v5));
  if ( (unsigned int)sub_147600(*a3) != 0 )
    sub_1448B0(a1, v5);
  return __readfsqword(0x28u);
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeMaxMessageSize (`0x14556c`)

```c
void *__fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeMaxMessageSize(
        __int64 a1,
        __int64 a2,
        __int64 a3)
{
  if ( *(_QWORD *)a3 != 0 )
    return *(void **)(**(_QWORD **)a3 + 288LL);
  else
    return &unk_40000;
}

```

### Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyPeer (`0x14557c`)

```c
void __fastcall Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyPeer(
        __int64 a1,
        __int64 a2,
        _QWORD *a3)
{
  sub_1480F6(*a3);
  sub_148100((void *)*a3);
  (*(void (__fastcall **)(__int64, _QWORD))(*(_QWORD *)a1 + 176LL))(a1, a3[1]);
  j_j__free_0(a3);
}

```

### channel_binding_impl (`0x147c07`)

```c
__int64 __fastcall sub_147C07(__int64 *a1, __int64 a2, __int64 a3, __int64 a4, __int64 a5, _QWORD *a6, __int64 a7)
{
  unsigned int v11; // r13d
  __int64 v12; // r14
  __int64 v13; // rsi
  unsigned int v14; // eax
  __int64 v15; // rax
  unsigned int v17; // eax
  __int64 v18; // rax
  char v19; // r15
  char *v20; // rdx
  char *v21; // rcx
  unsigned int v22; // eax
  unsigned int v23; // ebp
  __int64 v24; // rax
  __int64 v25; // [rsp+8h] [rbp-80h]
  __int128 v26; // [rsp+10h] [rbp-78h] BYREF
  char *v27; // [rsp+20h] [rbp-68h]
  __int128 v28; // [rsp+30h] [rbp-58h] BYREF
  char *v29; // [rsp+40h] [rbp-48h]
  __int64 v30; // [rsp+48h] [rbp-40h]
  __int64 v31; // [rsp+50h] [rbp-38h]

  if ( a6 == nullptr )
    return sub_1463F0(a7, 1, "out_len is null");
  v30 = a3;
  v31 = a4;
  *a6 = 0;
  v11 = sub_147644(a1, a7);
  if ( v11 == 0 )
  {
    v25 = a5;
    v29 = nullptr;
    v27 = nullptr;
    v28 = 0;
    v26 = 0;
    v12 = *a1 + 120;
    sub_379DF4(v12);
    v13 = *a1;
    if ( *(_BYTE *)(*a1 + 241) == 1
      && (((v14 = *(unsigned __int8 *)(v13 + 168)) & 1) == 0 ? (v15 = v14 >> 1) : (v15 = *(_QWORD *)(v13 + 176)),
          v15 != 0
       && (((v17 = *(unsigned __int8 *)(v13 + 216)) & 1) == 0 ? (v18 = v17 >> 1) : (v18 = *(_QWORD *)(v13 + 224)),
           v18 != 0)) )
    {
      sub_383D78(&v28, v13 + 168);
      sub_383D78(&v26, *a1 + 216);
      v11 = 0;
      v19 = 1;
    }
    else
    {
      v11 = sub_1463F0(a7, 2, "DTLS not yet verified");
      v19 = 0;
    }
    sub_37ADAC(v12);
    if ( v19 != 0 )
    {
      if ( (v28 & 1) != 0 )
        v20 = v29;
      else
        v20 = (char *)&v28 + 1;
      if ( (v26 & 1) != 0 )
        v21 = v27;
      else
        v21 = (char *)&v26 + 1;
      v22 = sub_14C53D(a2, v30, v20, v21, v31, v25, a6);
      if ( v22 != 0 )
      {
        v23 = 5 * (v22 == 6) + 1;
        v24 = sub_149BCA(v22);
        v11 = sub_1463F0(a7, v23, v24);
      }
      else
      {
        v11 = 0;
      }
    }
    sub_38336A(&v26);
    sub_38336A(&v28);
  }
  return v11;
}

```

