# antigravity-android.apkm teardown and analysis summary

## Tooling inventory

- Available on devbox: `unzip`, `python3`, `java`, `objdump`, `readelf`, `nm`, `strings`, `r2` (radare2 6.2.6 with `r2ghidra`), `llvm-objdump-19`, `retdec-decompiler`, `gcc`, `cmake`, `ninja`, `zig` (0.16.0).
- Not present on devbox prior to staging: `aapt2`, `apkanalyzer`, `jadx`, `apktool`, `gradle`, `adb`, Android SDK, Android NDK, `androguard`, `ida-pro-mcp`, `idalib-mcp`.
- Parser used: `/home/dev/src/cantseegravity/reverse/android_apk/analyze_apk.py` (deterministic binary AXML, `resources.arsc`, DEX, QuickJS v5 bytecode, and ELF analyzer).

## Bundle metadata and split layout

Source artifact: `antigravity-android.apkm` (13,651,891 bytes, APKM v5 archive, 33 entries).

- Package name: `com.google.android.apps.antigravity` (`base/AndroidManifest.xml`, `apkm/info.json`)
- App name: `Google Antigravity`
- `versionCode`: `1000000145`
- `versionName`: `2026.12.18.1048586977`
- `minSdkVersion`: `34` (Android 14)
- `targetSdkVersion`: `37` (`compileSdkVersion="37"`, `compileSdkVersionCodename="DEV"`)
- `accent_color`: `#408cfc` (`apkm/info.json`)
- Split APKs (26 total):
  - `base.apk` (21,227,927 bytes): 4 DEX files, `resources.arsc`, `AndroidManifest.xml`, `assets/jetski_core_bundle.qbc` (3,664,352 bytes), `assets/XITSMath-Regular.otf` (548,096 bytes), 14 phenotype `.binarypb` files, 1,133 total entries.
  - `split_config.x86_64.apk` (2,093,625 bytes): 5 native ELF64 x86-64 `.so` libraries.
  - `split_config.xxhdpi.apk` (85,536 bytes): 480dpi density drawables.
  - 23 locale splits (`ar`, `de`, `en`, `es`, `et`, `fi`, `fr`, `hi`, `hu`, `in`, `it`, `ja`, `ko`, `ms`, `nl`, `pl`, `pt`, `ru`, `sv`, `th`, `tr`, `uk`, `vi`, `zh`).

## Manifest surface

Full decoded XML: `reverse/android_apk/reports/AndroidManifest.decoded.xml`. Structured JSON: `reverse/android_apk/reports/manifest.json`.

- Permissions (13): `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `CAMERA`, `USE_BIOMETRIC`, `READ_GSERVICES`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `c2dm.permission.RECEIVE`, `com.android.vending.BILLING`, `com.google.android.apps.antigravity.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
- Core activities (16 total): `MobileMainActivity`, `ConversationBubbleActivity`, `GoogleOneHostActivity`, `ProcessTextActivity`, `ConsentTrampolineActivity`, `InternalTrampolineActivity`, `PushClickActivity`, plus Google/AndroidX host activities.
- Core services (16 total): `NewRunTileService`, `VoiceRunTileService`, `CallKeepAliveJobService`, `InteractionActionsJobService`, plus Phenotype, MLKit, Notifications, CameraX, PDF, Room, WorkManager services.
- Receivers (15): `InteractionActionReceiver` plus Notifications, Primes, Phenotype, WorkManager receivers.
- Providers (6): `WorkspaceFileProvider`, `SharedImageProvider`, `FileProvider`, `MlKitInitProvider`, `GnpFileProvider`, `InitializationProvider`.

## DEX and navigation destinations

Full report: `reverse/android_apk/reports/dex_summary.json`.

- `classes.dex`: 2,843 classes, 21,481 methods
- `classes2.dex`: 10,151 classes, 60,221 methods (33 Antigravity classes, 201 methods)
- `classes3.dex`: 7,769 classes, 39,784 methods (2 Antigravity classes: `AntigravityMobileApp`, `GoogleOneHostActivity`)
- `classes4.dex`: 524 classes, 4,495 methods
- Navigation destinations (`classes2.dex`, `com.google.android.apps.antigravity.mobile.navigation.SavedDestination$*`):
  1. `Home`
  2. `NewRun`
  3. `Conversation`
  4. `ConversationFiles`
  5. `Subagent`
  6. `TurnDiff`
  7. `WorkspaceFile`
  8. `SandboxPreview`

## QuickJS core bundle (assets/jetski_core_bundle.qbc)

Full report: `reverse/android_apk/reports/jetski_qbc.json`, atom table: `reverse/android_apk/reports/jetski_qbc_atoms.txt`.

- Size: 3,664,352 bytes, SHA-256 `bba9dd90066f96ee9fd16229d18e96beaad5b6595144cf66b980f9fc7a5ad145` (matches `assets/jetski_core_bundle.sha256`).
- Format: QuickJS bytecode version 5 (`0x05` at offset `0x0`), 18,962 atoms (`jetski_core_bundle.js` at offset `0x5`).
- Contains 1,301 `google3` module exports across `devtools/jetski/mobile/runtime/quickjs/*` (`ace_setup`, `activity`, `artifacts`, `background_tasks`, `browser_stream`, `client_conversation_ids`, `composer`, `connect`, `conversation`, `dictation`, `entry`, `envelope`, `file`, `grpc`, `host`, `interaction`, `listing`, `mesh`, `pending`, `rap`, `remote`, `resume`, `sandbox`, `shims`, `staged`, `step`) and `devtools/jetski/externalweb/remote_control/*` (`mesh_signaling_protocol`, `webrtc_proxy_codec`).
- Endpoints extracted from QBC atoms:
  - `https://cloudcode-pa.googleapis.com`
  - `https://daily-cloudcode-pa.googleapis.com`
  - `https://staging-cloudcode-pa.sandbox.googleapis.com`
  - `https://autopush-cloudcode-pa.sandbox.googleapis.com`
  - `https://aicode.googleapis.com/`
  - `https://antigravity.google.com`
  - `https://accounts.google.com`
  - RPC prefix: `/v1internal:`

## Native shared libraries (split_config.x86_64/lib/x86_64/)

Full report: `reverse/android_apk/reports/native_so.json`.

1. `libagy_runtime.so` (647,184 bytes, NDK r29, stripped):
   - 16 JNI exports on `com.google.android.apps.antigravity.mobile.runtime.engine.EngineNatives`:
     - `nativeCreate` (`0x2f63c`), `nativeDestroy` (`0x2f775`), `nativeHeapBytes` (`0x2f79c`), `nativeLoadBytecode` (`0x2f7a4`), `nativeInvoke` (`0x2fa01`), `nativeInvokeBytes` (`0x2fcd4`), `nativeOnRpcResult` (`0x2ff29`), `nativeOnStreamFrame` (`0x3041f`), `nativeOnStreamEnd` (`0x30617`), `nativeOnBidiMessage` (`0x30951`), `nativeOnBidiEnd` (`0x30b49`), `nativeOnTimer` (`0x30e83`), `nativeOnWebrtcMessage` (`0x31032`), `nativeOnWebrtcBufferedLow` (`0x31234`), `nativeOnWebrtcEvent` (`0x313e9`), `nativeOnMeshKeyResult` (`0x315e1`).
   - Host globals registered into QuickJS: `__host_rpc` (`0x5c05`), `__host_rpc_cancel` (`0x33f6`), `__host_stream_open` (`0x38b1`), `__host_stream_close` (`0x4314`), `__host_bidi_open` (`0x4beb`), `__host_bidi_send` (`0x7005`), `__host_bidi_half_close` (`0x740c`), `__host_bidi_close` (`0x6cb3`), `__host_webrtc_open` (`0x4328`), `__host_webrtc_signal` (`0x36a6`), `__host_webrtc_send` (`0x7423`), `__host_webrtc_close` (`0x585b`), `__host_mesh_key` (`0x5020`), `__host_set_timeout` (`0x6a9f`), `__host_clear_timeout` (`0x49e0`), `__host_dictation` (`0x540f`), `__host_emit` (`0x38c4`), `__host_log` (`0x6ffa`).
   - Callbacks dispatched to `globalThis.JetskiCore`: `onRpcResult` (`0x7190`), `onStreamFrame` (`0x719c`), `onStreamEnd` (`0x5261`), `onBidiMessage` (`0x3b1d`), `onBidiEnd` (`0x526d`), `onTimer` (`0x6a97`), `onWebrtcMessage` (`0x4bdb`), `onWebrtcBufferedLow` (`0x78d0`), `onWebrtcEvent` (`0x4306`), `onMeshKeyResult` (`0x674a`).

2. `libagy_webrtc_jni.so` (3,942,920 bytes, NDK r29, stripped):
   - 34 defined dynamic symbols including `JNI_OnLoad` (`0x14476c`) and 11 JNI exports on `com.google.android.apps.antigravity.mobile.runtime.mesh.jni.WebrtcNatives`:
     - `nativeCreateFactory` (`0x14481d`), `nativeDestroyFactory` (`0x1448c5`), `nativeCreatePeer` (`0x1448cd`), `nativeCreateOffer` (`0x145059`), `nativeSetRemoteAnswer` (`0x1450c0`), `nativeAddIceCandidate` (`0x1451ea`), `nativeBuildChannelBinding` (`0x1452c2`), `nativeSend` (`0x1454b0`), `nativeMaxMessageSize` (`0x14556c`), `nativeRequestPathType` (`0x145574`), `nativeDestroyPeer` (`0x14557c`).
   - DataChannel label: `mesh-dc` (`0x101aa`), signaling thread: `agy-webrtc-sig` (`0x128c7`), BoringSSL DTLS 1.3 (`TLS_CHACHA20_POLY1305_SHA256` at `0xfade`), ECDSA identity fingerprint (`0x10e4c`).

3. `libandroidx.graphics.path.so` (10,024 bytes): `JNI_OnLoad` (`0xdb0`).
4. `libcamerax_image_processing_util_jni.so` (48,368 bytes): 8 CameraX YUV/JPEG JNI helpers.
5. `libnative_crash_handler_jni.so` (53,432 bytes): 5 Primes signal handler JNI helpers.

## IDA Pro Hex-Rays decompilation recovery

Full decompilations: `reverse/android_apk/reports/ida_libagy_runtime.md` (16 functions), `reverse/android_apk/reports/ida_libagy_runtime.json`, `reverse/android_apk/reports/ida_libagy_webrtc_jni.md` (13 functions), `reverse/android_apk/reports/ida_libagy_webrtc_jni.json`, and `reverse/android_apk/reports/ida_channel_binding_14c53d.c`.

- `libagy_runtime.so` (`EngineNatives`):
  - `nativeLoadBytecode` (`0x2f7a4`) and `nativeInvokeBytes` (`0x2fcd4`) enforce a single-entry reentrancy guard (`*(_BYTE *)(ctx + 36) == 1 -> abort()`), evaluate QuickJS into a per-call outbound command buffer (`ctx + 8 .. ctx + 16`) that shrinks back if capacity exceeds `0x100000` (1 MiB), and return `[header | host_commands]` as a `byte[]` to Kotlin.
  - `JetskiCore` (`0x433c`) is referenced at `0x32bdc` where host callbacks are dispatched.
- `libagy_webrtc_jni.so` (`WebrtcNatives`):
  - `nativeCreatePeer` (`0x1448cd`) resolves Java callback `onNative(IJ[B[B)V` on `WebrtcCallbackSink`, parses ICE server URL counts/credentials, and registers 8 native event callbacks (`sub_145CE4..sub_1460A0`).
  - `nativeMaxMessageSize` (`0x14556c`) returns `*(peer + 288)` or default `0x40000` (262,144 bytes).
  - `nativeBuildChannelBinding` (`0x1452c2` -> `sub_147C07` -> `sub_14C53D`) checks DTLS verified flag `*(peer + 241) == 1` (else error `"DTLS not yet verified"`), extracts local (`peer + 168`) and remote (`peer + 216`) DTLS fingerprints, lexicographically sorts them with `strcmp()`, and encodes the canonical big-endian length-prefixed transcript:
    `[u32_be(len(input)) | input][u32_be(len(fp_lo) + len(fp_hi) + 8)][u32_be(len(fp_lo)) | fp_lo][u32_be(len(fp_hi)) | fp_hi]`.
  - Ported verbatim in `src/mobile/csg_mesh.c` (`csg_mesh_encode_channel_binding_transcript`) and verified in `src/mobile/test_mobile.c`.

## Resources and UI tables

Reports: `reverse/android_apk/reports/resources_base.json`, `reverse/android_apk/reports/colors_and_styles.json`, `reverse/android_apk/reports/assets_inventory.json`, decoded XMLs in `reverse/android_apk/decoded_res/`.

- `resources.arsc`: 9,041 resource keys across 21 types, including 1,950 strings (1,014 Antigravity UI strings), 1,252 colors, 1,615 styles (GoogleMaterial3 Dark/Light base themes), 1,126 dimens, 450 drawables, 166 layouts.
- Zero bundled WebView HTML, JS, or CSS files exist in `antigravity-android.apkm`: the Android UI is Jetpack Compose backed by GoogleMaterial3 themes and `jetski_core_bundle.qbc` via `EngineNatives`.
- Accordingly, `web/mobile/` (`index.html`, `mobile.css`, `mobile.js`) is a faithful port of the recovered Jetpack Compose surface (8 `SavedDestination` screens, `#408cfc` accent, Material 3 dark surface tokens, and `resources.arsc` strings) into HTML and CSS bound to the C11 mobile core, rather than a copy of a pre-existing bundled web app.
