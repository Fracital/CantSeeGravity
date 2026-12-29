# Mobile toolchain and CI target report

## Native C11 mobile build script

`scripts/build_mobile_c.sh` builds the pure ISO C11 mobile core (`-std=c11 -Wall -Wextra -Werror -Wpedantic -O2 -Isrc`) from:
`src/ide/csg_arena.c`, `src/ide/csg_ide.c`, `src/ui/csg_theme.c`, `src/render/csg_render.c`, `src/snow/csg_snow.c`, `src/sync/csg_sync.c`, `src/firejail/csg_firejail.c`, `src/mobile/csg_mesh.c`, `src/mobile/csg_qr.c`, and `src/mobile/csg_mobile.c`.

Commands (also exposed as Makefile targets):

- Host static library verification:
  `make mobile-host` (runs `bash scripts/build_mobile_c.sh host`)
  Produces `dist/mobile/host/libdarkmatter_mobile.a` and checks archive members and exported symbols with `ar` and `nm`.
- Android NDK cross-compile:
  `make mobile-android` (runs `bash scripts/build_mobile_c.sh android`)
  Auto-detects NDK from `ANDROID_NDK_HOME`, `ANDROID_NDK_ROOT`, `ANDROID_NDK_LATEST_HOME`, or `/home/dev/.local/opt/android-ndk-r27c`.
  Compiles `libdarkmatter_mobile.a`, `libdarkmatter_mobile.so`, and `libcsg_mobile.so` (the `.so` outputs include `src/mobile/csg_mobile_jni.c`) for all three ABIs (`arm64-v8a`, `armeabi-v7a`, `x86_64`) against Android API 34, copies public headers (`src/mobile/*.h`, `src/firejail/csg_firejail.h`), and packages `dist/mobile/darkmatter-android-ndk.tar.gz`.
  Fails cleanly if no Android NDK is installed on the host.
- iOS xcframework build:
  `make mobile-ios` (runs `bash scripts/build_mobile_c.sh ios`)
  On macOS with Xcode, compiles `libdarkmatter_mobile.a` for `arm64-apple-ios17.0` (`iphoneos`) and `arm64-apple-ios17.0-simulator` (`iphonesimulator`), builds `DarkmatterMobile.xcframework` with `xcodebuild -create-xcframework`, and packages `dist/mobile/darkmatter-ios-xcframework.tar.gz`.
  Fails honestly on non-macOS hosts citing the Apple Xcode SLA (no fake sysroot or vendored headers).

## GitHub Actions CI coverage (`.github/workflows/build.yml`)

- `native-matrix`: Linux (`x64`, `arm64`), Windows (`x64`), macOS (`x64`, `arm64`).
- `web-wasm`: WebAssembly bundle and unit tests.
- `android-c11` (`ubuntu-latest`): uses preinstalled `$ANDROID_NDK_LATEST_HOME` to run `bash scripts/build_mobile_c.sh android`, builds `app-debug.apk` with Gradle when Android SDK platform 35 and Gradle are present, and uploads `darkmatter-android-ndk.tar.gz` (plus `darkmatter-android-debug.apk` when built).
- `ios-c11` (`macos-14`): uses preinstalled Xcode to run `bash scripts/build_mobile_c.sh ios`, validates `src/mobile/ios/Package.swift` with `swift package --package-path src/mobile/ios dump-package`, and uploads `darkmatter-ios-xcframework.tar.gz`.
- `release-checksums`: depends on `native-matrix`, `web-wasm`, `android-c11`, and `ios-c11`, generating `SHA256SUMS` and publishing GitHub Release assets for all platforms.

## Android APK build (when SDK and Gradle are staged)

- Android NDK: `android-ndk-r27c` (`27.2.12479018`, Android clang 18.0.3) at `/home/dev/.local/opt/android-ndk-r27c` (or `$ANDROID_NDK_LATEST_HOME` on CI).
- Android CMake library (`src/mobile/android/app/src/main/cpp/CMakeLists.txt`): compiles the C11 mobile core including `src/firejail/csg_firejail.c` and `src/mobile/csg_mobile_jni.c`.
- Full installable Android APK (`src/mobile/android/`):
  `JAVA_HOME=/home/dev/.local/opt/jdk-17 ANDROID_HOME=/home/dev/.local/opt/android-sdk /home/dev/.local/opt/gradle/gradle-8.9/bin/gradle --no-daemon -p src/mobile/android assembleDebug`
  Artifact: `src/mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
- Note on current host: no Android NDK, SDK, or attached device is staged in this environment, so native Android cross-compilation runs in CI (`android-c11`) or on a host with NDK r27c installed.

## iOS package and app status

- Swift package: `src/mobile/ios/Package.swift` (package name `DarkmatterMobile`, static library product `CCsgMobile` including `csg_firejail.c`, SwiftUI/WKWebView target `CsgMobileApp`).
- Default app branding: `MobileWebView.appName = "Darkmatter"`, `MobileWebView.defaultURL = URL(string: "https://kali.best/")!`.
- Status on Linux: BLOCKED by missing Apple `iPhoneOS.sdk` and UIKit/WebKit/SwiftUI frameworks. Apple's iOS SDK is proprietary under the Apple Xcode SLA and cannot be legally redistributed or installed natively on Linux. No fake sysroot or vendored header set is used.
- Required CI capability: GitHub Actions `macos-14` runner with Xcode (`ios-c11` job in `.github/workflows/build.yml`).
