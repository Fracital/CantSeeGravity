# Parity Inventory 16: Mobile Native Core (`src/mobile/`)

Audit date: 2026-12-26
Slice: Slice 16 (`mobile-ios-android-core`)
Scope: All tracked files under `src/mobile/` (C11 core, WebRTC mesh crypto/codec, QR encoder, Android JNI/Java/Gradle/CMake/Manifest, iOS SwiftPM/SwiftUI/WKWebView, unit tests, and toolchain report).
Reference targets: Antigravity 2.43.1 (`parity/reverse/bundles/main.js`, `parity/reverse/asar/dist/qrEncoder.js`, `parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `docs/parity/interactive-wiring-inventory.md`) and mobile WebView bundle (`web/mobile/{index.html,mobile.css,mobile.js}`).

---

## 1. Files & Line Counts

21 tracked source files, 3,007 total lines (excluding gitignored Gradle/NDK build outputs under `src/mobile/android/.gradle/`, `src/mobile/android/app/.cxx/`, and `src/mobile/android/app/build/`).

| File | Lines | Language / Role |
|---|---:|---|
| `src/mobile/TOOLCHAIN.md` | 27 | Docs: staged Android NDK/SDK/Gradle toolchain and iOS SDK blocker |
| `src/mobile/csg_mobile.h` | 222 | C11 header: `csg_mobile_app_t`, 8 `SavedDestination` enums, mesh/RPC/domain APIs |
| `src/mobile/csg_mobile.c` | 461 | C11 impl: mobile core lifecycle, nav stack, DTLS/mesh state, RPC/card/comment/JSON bridge |
| `src/mobile/csg_mobile_jni.c` | 423 | C11 JNI: `MobileBridge` (7 exports), `EngineNatives` (16 exports), `WebrtcNatives` (11 exports) |
| `src/mobile/csg_mesh.h` | 116 | C11 header: SHA-256, HMAC-SHA256, HKDF-SHA256, channel binding transcript, `mesh-dc` frame codec |
| `src/mobile/csg_mesh.c` | 431 | C11 impl: pure ISO C11 FIPS 180-4 SHA-256, RFC 5869 HKDF, IDA-matched `sub_14C53D` transcript, header stripper |
| `src/mobile/csg_qr.h` | 61 | C11 header: QR matrix generator (V1..V10) and Chromium passkey SVG renderer |
| `src/mobile/csg_qr.c` | 642 | C11 impl: GF(256)/RS QR encoder with `FIDO:/<digits>` multi-segment mode and SVG output |
| `src/mobile/test_mobile.c` | 251 | C11 tests (CTest `csg_test_mobile`): HKDF RFC 5869, channel binding, frame codec, nav, QR, RSS budget |
| `src/mobile/android/.gitignore` | 5 | Build config: ignores `.gradle/`, `build/`, `app/build/`, `app/.cxx/`, `local.properties` |
| `src/mobile/android/build.gradle` | 3 | Gradle root: AGP `8.7.3` |
| `src/mobile/android/settings.gradle` | 16 | Gradle settings: `CantSeeGravityMobile`, `:app` |
| `src/mobile/android/app/build.gradle` | 50 | Gradle app: `compileSdk 35`, `minSdk 34`, NDK `27.2.12479018`, 3 ABIs, `assets.srcDirs = ['../../../../web/mobile']` |
| `src/mobile/android/app/src/main/AndroidManifest.xml` | 28 | Android manifest: 9 permissions, `MobileMainActivity` launcher |
| `src/mobile/android/app/src/main/cpp/CMakeLists.txt` | 25 | Android NDK CMake: builds `libcsg_mobile.so` (10 C11 translation units, `-Werror -Wpedantic`) |
| `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileBridge.java` | 31 | Java: `System.loadLibrary("csg_mobile")`, 7 native methods, 2 `@JavascriptInterface` methods |
| `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileMainActivity.java` | 69 | Java: `Activity` hosting `WebView`, `CsgMobileBridge`, `WindowInsets` listener, lifecycle hooks |
| `src/mobile/ios/Package.swift` | 40 | SwiftPM: iOS 17+, `CCsgMobile` C11 static library + `CsgMobileApp` Swift library |
| `src/mobile/ios/Sources/CCsgMobile/include/csg_mobile_umbrella.h` | 6 | C umbrella header: includes `csg_mobile.h` only |
| `src/mobile/ios/Sources/CCsgMobile/include/module.modulemap` | 4 | Clang modulemap exporting `CCsgMobile` |
| `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift` | 96 | SwiftUI/WebKit: `MobileCoreController` (`WKScriptMessageHandler`) + `MobileWebView` (`UIViewRepresentable`) |
| **Total** | **3,007** | **21 tracked files (0 Kotlin files)** |

Build integration note:
- Root `CMakeLists.txt:182-201` builds `csg_mobile` static library (`csg_mesh.c`, `csg_mobile.c`, `csg_qr.c`) and CTest target `csg_test_mobile` (`src/mobile/test_mobile.c`).
- Android Gradle (`src/mobile/android/app/build.gradle`) builds `libcsg_mobile.so` for `arm64-v8a`, `armeabi-v7a`, and `x86_64` and packages `web/mobile/` as APK assets (`TOOLCHAIN.md:11-20`).
- iOS SwiftPM (`src/mobile/ios/Package.swift`) cannot be compiled on Linux due to missing Apple `iPhoneOS.sdk` (`TOOLCHAIN.md:22-27`).

---

## 2. Implemented & Verified 1:1

1. **Pure ISO C11 SHA-256 / HMAC-SHA256 / HKDF-SHA256 (`src/mobile/csg_mesh.c:7-247`)**:
   - Zero heap allocations, zero external crypto dependencies.
   - Verified against RFC 5869 Test Case 1 in `test_mobile.c:48-70`.
   - `csg_mesh_build_channel_binding()` (`csg_mesh.c:285-298`) derives 32-byte proof with info `"agy-mesh-channel-binding-v1"`.
2. **Canonical WebRTC DTLS channel binding transcript (`src/mobile/csg_mesh.c:259-283`, `src/mobile/csg_mobile.c:186-214`)**:
   - Exact big-endian wire layout matching `libagy_webrtc_jni.so` (`sub_147C07` -> `sub_14C53D`): `[u32_be(input_len)|input][u32_be(len(fp_lo)+len(fp_hi)+8)][u32_be(len(fp_lo))|fp_lo][u32_be(len(fp_hi))|fp_hi]` with `strcmp`-sorted fingerprints and exact 32-bit overflow guards (`0xFFFFFFF7`).
   - Enforces `dtls_verified == true` and non-empty local/remote fingerprints before transitioning `mesh_state` to `CSG_MESH_CONNECTED`.
3. **Mesh proxy codec header and auth header stripping (`src/mobile/csg_mesh.c:302-431`)**:
   - 16-byte big-endian `MESH` frame header (`0x4D455348`) encode/decode with `CSG_MESH_MAX_CHUNK_LEN` (16384) bounds check.
   - Case-insensitive `Authorization:` and `Proxy-Authorization:` stripping (`csg_mesh_strip_auth_headers()`).
4. **QR encoder & Chromium passkey SVG renderer (`src/mobile/csg_qr.c:1-642`)**:
   - Exact `QrErrorCorrectionLevel` enum mapping (`M=0, L=1, H=2, Q=3`) matching `parity/reverse/asar/dist/qrEncoder.js:79-85`.
   - Exact `[Byte, Numeric]` multi-segment split (`^([^\d]+)(\d{12,})$`) for `FIDO:/<digits>` URIs so they fit in Version 5-M (37x37).
   - Verbatim Chromium SVG output: circular modules (`r="0.4"`), rounded 7x7/5x5/3x3 locators (`rx="1" ry="1"`), 11x11 white center cutout, `scale(0.416667)` passkey icon path, `role="img" aria-label="Passkey QR code"`, and security rejection of `CSG_QR_EC_L` when `center_passkey_icon == true` (matching `qrEncoder.js:841`).
5. **8 `SavedDestination` enum values and navigation stack (`src/mobile/csg_mobile.h:35-45`, `src/mobile/csg_mobile.c:18-29,104-140`)**:
   - Maps all 8 Android `SavedDestination$*` screens: `Home`, `NewRun`, `Conversation`, `ConversationFiles`, `Subagent`, `TurnDiff`, `WorkspaceFile`, `SandboxPreview`.
6. **Zero-allocation mobile arena & idle tick suppression (`src/mobile/csg_mobile.c:42-73,155-167`, `src/mobile/test_mobile.c:205-221`)**:
   - Static 256 KiB arena embedded in `csg_mobile_app_t`; background lifecycle skips ticks with 0 frame emissions and 0 arena growth; unit test verifies idle `VmRSS < 8192 KiB`.
7. **Android JNI symbol signatures (`src/mobile/csg_mobile_jni.c:148-416`)**:
   - Exports all 16 `EngineNatives` JNI symbol names and all 11 `WebrtcNatives` JNI symbol names matching `libagy_runtime.so` and `libagy_webrtc_jni.so`, plus 7 `MobileBridge` JNI methods.

---

## 3. Exact Visual / Layout / CSS / DOM / Native Discrepancies (P0 / P1 / P2)

Summary counts: **P0=8, P1=9, P2=6** (23 total findings).

### P0 (Critical / Blocking / Security / Broken Core)

- **P0-1: `EngineNatives` (16 exports) and `WebrtcNatives` (11 exports) are mostly no-op stubs with zero WebRTC/SCTP/DTLS/ICE transport**
  - Location: `src/mobile/csg_mobile_jni.c:150-416`
  - Details: `nativeLoadBytecode`, `nativeInvokeBytes`, `nativeOnStreamFrame`, `nativeOnStreamEnd`, `nativeOnBidiMessage`, `nativeOnBidiEnd`, `nativeOnWebrtcBufferedLow`, `nativeOnWebrtcEvent`, and `nativeOnMeshKeyResult` all enter/leave the reentrancy guard and return an empty 0-byte `jbyteArray` without processing input. `WebrtcNatives` returns singleton `&g_mobile_app` for both factory and peer handles; `nativeCreateOffer`, `nativeSetRemoteAnswer`, `nativeAddIceCandidate`, and `nativeRequestPathType` do not run SDP/ICE/DTLS; `nativeSend` calls `g_mobile_app.ide.net.send_packet`, which is `NULL` on Android, so `nativeSend` always returns `JNI_FALSE`.

- **P0-2: Unescaped JSON interpolation in `csg_mobile_snapshot_json()` + JS injection vector on iOS**
  - Location: `src/mobile/csg_mobile.c:383-420`, `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:56-63`
  - Details: `target` (populated from JS via `dispatchAction("nav.conversation", arg)`) is formatted with raw `"%s"` into JSON without escaping `"`, `\`, or newlines. On iOS, `pushSnapshot()` interpolates that string directly into `evaluateJavaScript("window.__csgApplySnapshot && window.__csgApplySnapshot(\(json));")`, allowing malformed JSON or JS injection.

- **P0-3: Snapshot JSON omits all domain arrays (conversations, approval cards, comments, messages)**
  - Location: `src/mobile/csg_mobile.c:383-420`
  - Details: `csg_mobile_snapshot_json()` only outputs scalar counts (`conversations`, `pendingCards`, `comments`). No conversation metadata, approval card details, comments, or chat turn payloads are serialized to the WebView. `web/mobile/mobile.js:116-140` therefore renders hardcoded placeholder cards instead of C11 state.

- **P0-4: Zero platform, storage, network, or sync vtable binding on Android and iOS**
  - Location: `src/mobile/csg_mobile_jni.c:38-47`, `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileMainActivity.java:20`, `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:12`
  - Details: Neither platform host calls `csg_mobile_bind_platform()` or `csg_mobile_bind_sync()`. `app->ide.platform`, `app->ide.storage`, `app->ide.net`, and `app->sync` remain zero-initialized (`NULL`), leaving networking, offline persistence, clipboard/IME hooks, and state sync completely inert.

- **P0-5: `csg_mobile_host_rpc_begin()` silently drops payloads > 1024 bytes; `csg_mobile_on_webrtc_message()` discards response payloads**
  - Location: `src/mobile/csg_mobile.c:232-298`
  - Details: `csg_mobile_host_rpc_begin()` validates `payload_len <= CSG_MESH_MAX_CHUNK_LEN` (16384), allocates an `in_flight` slot, and returns a valid `rpc_id`, yet skips `send_packet` whenever `payload_len > 1024u` (no chunking, no error). `csg_mobile_on_webrtc_message()` decodes the frame header, completes the RPC on `RESP_CHUNK | FINAL`, and discards `payload` completely; `REQ_CHUNK`, `CANCEL`, `HEARTBEAT`, and multi-chunk reassembly are unimplemented.

- **P0-6: iOS target has no `@main` App entry point, no `Info.plist`, no `ScenePhase` lifecycle wiring, and cannot build on Linux**
  - Location: `src/mobile/ios/Package.swift:1-40`, `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:1-96`, `src/mobile/TOOLCHAIN.md:22-27`
  - Details: `Package.swift` only defines library products (`CCsgMobile`, `CsgMobileApp`), with no executable app target, no `@main struct ...: App`, and no `Info.plist` (missing camera/mic/biometric usage descriptions). `MobileCoreController.setLifecycle(_:)` is never called from any `ScenePhase` observer.

- **P0-7: Safe-area insets are never propagated to the WebView and Android ignores `displayCutout` + `ime` insets**
  - Location: `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileMainActivity.java:30-38`, `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:84-93`, `web/mobile/mobile.css:20-21,41-42`
  - Details: Android `setOnApplyWindowInsetsListener` queries only `WindowInsets.Type.systemBars()` (omitting `displayCutout()` and `ime()` keyboard insets), does not opt into edge-to-edge (`setDecorFitsSystemWindows(false)`), and never pushes updated insets to the WebView. iOS `updateUIView` updates `controller.setSafeArea(...)` without pushing CSS variables or a snapshot to `WKWebView`. `web/mobile/mobile.css` relies on `env(safe-area-inset-top/bottom)` which is `0px` in non-edge-to-edge Android WebView, causing overlap with status/nav bars and soft keyboard.

- **P0-8: Zero touch/gesture handling, zero Android back-button handling, and zero orientation/resize handling**
  - Location: `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileMainActivity.java:15-69`, `src/mobile/android/app/src/main/AndroidManifest.xml:20`, `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:66-95`
  - Details: Android does not override `onBackPressed()` / `OnBackPressedDispatcher`, so system back exits the Activity instead of dispatching `nav.pop`. `AndroidManifest.xml` declares `android:configChanges="orientation|screenSize|keyboardHidden"` without implementing `onConfigurationChanged()`, so `csg_ide_resize()` is never called on rotation or keyboard show/hide. Neither Android nor iOS forwards touch/gesture events (`CSG_INPUT_TOUCH_*`) to `csg_mobile_on_input()`.

### P1 (High / Functional Gaps / Missing Systems)

- **P1-1: QR pairing (`csg_qr.c`) is completely unwired from Android JNI, iOS umbrella header, and UI actions**
  - Location: `src/mobile/csg_qr.h`, `src/mobile/csg_mobile_jni.c`, `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileBridge.java`, `src/mobile/ios/Sources/CCsgMobile/include/csg_mobile_umbrella.h:1-6`
  - Details: `csg_qr.c` is compiled into both `libcsg_mobile.so` and `CCsgMobile`, but `csg_mobile_umbrella.h` does not include `csg_qr.h`, `MobileBridge.java` has no QR JNI method, `csg_mobile_dispatch_ui_action()` has no QR action, and no camera QR scanner exists despite `CAMERA` permission in `AndroidManifest.xml`. Matches desktop gap #1 in `docs/parity/interactive-wiring-inventory.md` where `qr_sync_modal.js` is also unwired.

- **P1-2: `csg_qr.c` caps at QR Version 10 (57x57) vs Antigravity `qrEncoder.js` Versions 1..40, and duplicates `src/qr/csg_qr_core.c`**
  - Location: `src/mobile/csg_qr.h:16`, `src/mobile/csg_qr.c:42-53`, `parity/reverse/asar/dist/qrEncoder.js:800,836`
  - Details: `CSG_QR_MAX_VERSION` is 10 (max 213 data bytes at EC-M), whereas `qrEncoder.js` supports V1..V40. Furthermore, `src/mobile/csg_qr.c` (642 lines) duplicates `src/qr/csg_qr_core.c` (833 lines, used by WASM/desktop).

- **P1-3: 7 declared Android permissions have zero backing code**
  - Location: `src/mobile/android/app/src/main/AndroidManifest.xml:3-11`
  - Details: `POST_NOTIFICATIONS` (no FCM/push handler or notification channel), `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` (no voice dictation), `CAMERA` (no QR scanner or media capture), `USE_BIOMETRIC` (no `BiometricPrompt`), `WAKE_LOCK` and `RECEIVE_BOOT_COMPLETED` (no background service or `BroadcastReceiver`).

- **P1-4: Zero haptics API in `csg_platform_ops_t`, `csg_mobile.c`, Android, or iOS**
  - Location: `src/ide/csg_platform.h:61-68`, `src/mobile/csg_mobile.c`, `MobileMainActivity.java`, `CsgMobileApp.swift`
  - Details: `csg_platform.h:61` comment states "(clipboard, IME, haptics, wake)", but `csg_platform_ops_t` omits haptics and wake callbacks. Neither Android (`HapticFeedbackConstants` / `VibrationEffect`) nor iOS (`UIImpactFeedbackGenerator`) triggers tactile feedback on approvals, navigation, or errors.

- **P1-5: `csg_mobile_dispatch_ui_action()` supports only 12 actions; Antigravity mobile shell controls are unwired**
  - Location: `src/mobile/csg_mobile.c:422-461`, `parity/reverse/bundles/main.js` (`mobile-*` testids)
  - Details: Only handles `nav.pop`, `nav.home`, `nav.new_run`, `nav.conversation`, `nav.files`, `nav.subagent`, `nav.turn_diff`, `nav.workspace_file`, `nav.sandbox`, `card.approve`, `card.deny`, `comment.add`. Missing handlers for: chat send (`#btn-send`), start run (`#btn-start-run`), wake cloud workspace (`#btn-wake`), `mobile-environment-switcher`, `mobile-search-conversations`, `mobile-toggle-aux-sidebar`, `mobile-open-settings`, `mobile-reload-app`, `mobile-home-concierge`, and `mobile-layer-jump-item-*` / `mobile-layer-jump-quick-*`.

- **P1-6: `csg_sync` is embedded in `csg_mobile_app_t` but never called anywhere in `csg_mobile.c`, and Android disables WebView DOM storage**
  - Location: `src/mobile/csg_mobile.h:113`, `src/mobile/csg_mobile.c:93-102`, `src/mobile/android/.../MobileMainActivity.java:25`
  - Details: `csg_mobile_bind_sync()` initializes `app->sync`, but zero mutations (`upsert_conversation`, `answer_card`, `add_comment`) append to `app->sync`. Offline queue and boot snapshot persistence are absent; `MobileMainActivity.java:25` sets `settings.setDomStorageEnabled(false)`.

- **P1-7: `csg_mobile_tick()` is never invoked on Android or iOS, and `csg_mobile_pop_dest()` leaves `app->ide.active_panel` stale**
  - Location: `src/mobile/csg_mobile.c:129-134,155-167`
  - Details: Neither Android nor iOS drives `csg_mobile_tick()` on `Choreographer` / `CADisplayLink` or on dirty events. `csg_mobile_push_dest()` syncs `app->ide.active_panel` (`csg_ide_select_panel`), but `csg_mobile_pop_dest()` only decrements `nav_depth` without re-selecting the panel for the new top destination.

- **P1-8: iOS `WKUserContentController` strong retain cycle leaks `MobileCoreController`**
  - Location: `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:74`
  - Details: `cfg.userContentController.add(controller, name: "csgMobile")` creates a strong reference cycle (`WKWebView` -> `WKUserContentController` -> `MobileCoreController`), with no `dismantleUIView` removal or weak proxy wrapper.

- **P1-9: Package ID mismatch and hardcoded unused `api_origin`**
  - Location: `src/mobile/android/app/build.gradle:11`, `src/mobile/csg_mobile.h:22`, `src/mobile/csg_mobile.c:58`
  - Details: `build.gradle` uses `applicationId 'com.cantseegravity.mobile'`, whereas `CSG_MOBILE_PACKAGE_NAME` is `"com.google.android.apps.antigravity"` and `csg_mobile_jni.c` exports `com.google.android.apps.antigravity.mobile.runtime.*`. `app->api_origin` is hardcoded to `"https://cloudcode-pa.googleapis.com"` with no setter and zero references in `src/mobile/`.

### P2 (Medium / Visual / Limits / Thread-Safety)

- **P2-1: iOS `WKWebView.backgroundColor` color mismatch (`#111114` vs `#131314`)**
  - Location: `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:77`, `web/mobile/mobile.css:8`
  - Details: `UIColor(red: 0.067, green: 0.067, blue: 0.078, alpha: 1.0)` renders `#111114` instead of `#131314` (`--bg-app` and `<meta name="theme-color">`), producing a subtle flash on boot/overscroll.

- **P2-2: Hardcoded initial viewport dimensions on iOS and `EngineNatives_nativeCreate`**
  - Location: `src/mobile/ios/Sources/CsgMobileApp/CsgMobileApp.swift:12`, `src/mobile/csg_mobile_jni.c:156`
  - Details: iOS hardcodes `393.0 x 852.0` and `EngineNatives_nativeCreate` hardcodes `412.0 x 915.0` regardless of actual device screen size or orientation.

- **P2-3: `csg_mobile_conversation_t.unread_cards` is never incremented or decremented**
  - Location: `src/mobile/csg_mobile.h:83`, `src/mobile/csg_mobile.c:331-357`
  - Details: `csg_mobile_add_card()` and `csg_mobile_answer_card()` never update `unread_cards` on the associated conversation entry.

- **P2-4: Fixed small static capacities without eviction or deletion**
  - Location: `src/mobile/csg_mobile.h:27-31`, `src/mobile/csg_mobile.c:331-381`
  - Details: Hard limits of 32 conversations, 16 approval cards, 32 comments, 16 pending RPCs, 16 nav entries. Cards and comments use monotonic `id = ++count` with no removal/compaction, so after 16 cards or 32 comments all new additions permanently fail.

- **P2-5: Data race on global `g_mobile_app` across Android UI thread and WebView JavaBridge thread + `abort()` reentrancy trap**
  - Location: `src/mobile/csg_mobile_jni.c:16-33,93-111`
  - Details: `@JavascriptInterface` (`dispatchAction`, `snapshotJson`) executes on WebView's background JavaBridge thread while `onResume`, `onPause`, `onTrimMemory`, `onApplyWindowInsets`, and `onDestroy` execute on the main UI thread. `g_mobile_app` has zero mutex locking; overlapping calls race on `g_mobile_app` and can trigger `engine_enter()` `abort()`.

- **P2-6: Android release build lacks minification, uses `setAllowFileAccess(true)`, and has zero Kotlin code**
  - Location: `src/mobile/android/app/build.gradle:35-38`, `src/mobile/android/app/src/main/java/com/cantseegravity/mobile/MobileMainActivity.java:26`
  - Details: `minifyEnabled false` in `release` buildType; WebView uses `file:///android_asset/index.html` with `setAllowFileAccess(true)` instead of `WebViewAssetLoader` (needed for secure origin, service workers, and `SameSite=Strict` cookies).

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

| Subsystem | Status | Evidence in `src/mobile/` |
|---|---|---|
| Navigation (`SavedDestination` 8 screens) | Partial | 8 enums + stack exist in `csg_mobile.c`; `nav.pop` does not resync `ide.active_panel`; Android system back not wired; layer-jump items not wired |
| WebRTC Mesh (`mesh-dc`, DTLS, ICE, SDP) | Partial / Stubbed | Pure C11 crypto/transcript/frame codec verified (`csg_mesh.c`), but `WebrtcNatives` JNI has zero real libwebrtc/SDP/ICE/DTLS stack and `nativeSend` always fails (`net.send_packet == NULL`) |
| JetskiCore `EngineNatives` runtime | Stubbed | 16 JNI exports exist in `csg_mobile_jni.c`, but 9 are pure no-ops and bytecode loading (`jetski_core_bundle.qbc`) is unimplemented |
| QR Pairing / FIDO Passkey QR | Orphaned | `csg_qr.c` works in `test_mobile.c` (V1..V10), but zero JNI/Swift/UI wiring and zero camera scanner |
| Cross-device Sync (`csg_sync`) & Offline Queue | Unwired | `app->sync` struct present, never called in `csg_mobile.c`; no offline persistence or boot snapshot (`setDomStorageEnabled(false)`) |
| Push Notifications (FCM / APNs) | Missing | `POST_NOTIFICATIONS` / `WAKE_LOCK` / `RECEIVE_BOOT_COMPLETED` declared in manifest; 0 lines of notification code |
| Voice / Audio Input | Missing | `RECORD_AUDIO` / `MODIFY_AUDIO_SETTINGS` declared in manifest; 0 lines of audio/STT code |
| Biometric Auth / Passkey Lock | Missing | `USE_BIOMETRIC` declared in manifest; 0 lines of `BiometricPrompt` or `LocalAuthentication` code |
| Touch Gestures & Haptics | Missing | No swipe-back, pull-to-refresh, long-press, or touch forwarding to `csg_mobile_on_input()`; no haptics API |
| Safe Area & Soft Keyboard (IME) | Broken | Android reads `systemBars()` only (no `displayCutout`/`ime`), no edge-to-edge; neither Android nor iOS propagates insets to WebView CSS |
| Antigravity 2.43.1 Mobile Shell Controls | Missing | `parity/reverse/bundles/main.js` defines 29 `mobile-*` testids (`mobile-home-concierge`, `mobile-search-conversations`, `mobile-open-settings`, `mobile-toggle-aux-sidebar`, `mobile-reload-app`, `mobile-layer-jump-item-*`, `mobile-layer-jump-quick-*`, `mobile-dock-offset`, `mobile-font-offset`, `mobile-titlebar-height`, `mobile-titlebar-nested`) that have no backing handlers in `src/mobile/` |

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

1. **C11 Core vs Mobile Host Disconnection**:
   - `csg_mobile.c` embeds `csg_ide_t` and `csg_sync_state_t` with a strict zero-malloc 256 KiB arena, but Android and iOS only use `csg_mobile_c` as a tiny navigation/counter state machine behind a `WebView`/`WKWebView`. None of `csg_ide`'s renderer (`csg_render_list_t`), snow engine (`csg_snow_state_t`), theme engine (`csg_theme_id_t`), or `csg_sync` log is connected to Android/iOS.
2. **Duplicate QR Implementations (Mobile vs Desktop/WASM)**:
   - `src/mobile/csg_qr.c` (642 lines, V1..V10) duplicates `src/qr/csg_qr_core.c` (833 lines, used by `Makefile` WASM build and `csg_test_qr_core`). Consolidating onto one shared V1..V40 C11 QR library would eliminate drift and support large pairing payloads on mobile.
3. **Desktop Instant Boot Snapshot vs Mobile Cold Start**:
   - Desktop C11 spec (`AGENTS.md`) requires synchronous `~/.cache/cantseegravity/boot_snapshot.json` (`0600`, zero credentials) for < 50ms first frame. Mobile has zero equivalent cached boot snapshot on Android or iOS, and Android disables `domStorageEnabled`.
4. **Desktop Auth/Security Isolation vs Mobile WebView**:
   - Desktop/Web uses `HttpOnly; Secure; SameSite=Strict` cookies over HTTPS with `no-store` headers. Android currently loads `file:///android_asset/index.html` with `setAllowFileAccess(true)` and zero cookie/auth/token bridge; switching to `WebViewAssetLoader` (Android) and `WKURLSchemeHandler` (iOS) is needed for origin parity and credential isolation.
5. **Android vs iOS Host Feature Asymmetry**:
   - Android builds a verified 3-ABI APK (`arm64-v8a`, `armeabi-v7a`, `x86_64`) with a launcher `Activity` and `Manifest`, while iOS is an incomplete SwiftPM library with no `@main` App target, no `Info.plist`, and no macOS CI runner (`TOOLCHAIN.md:22-27`).
   - Android pulls snapshots synchronously after `dispatchAction()` (`MobileBridge.snapshotJson()`), whereas iOS pushes snapshots asynchronously via `evaluateJavaScript` (`window.__csgApplySnapshot`).
   - Android uses `WindowInsets.Type.systemBars()` listener on `WebView`, whereas iOS reads `uiView.safeAreaInsets` only inside `updateUIView` (missing dynamic inset/keyboard updates).
