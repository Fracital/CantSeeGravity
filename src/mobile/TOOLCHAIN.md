# Mobile toolchain and CI target report

## Staged Android NDK on devbox

- NDK version: `android-ndk-r27c` (`27.2.12479018`)
- Path: `/home/dev/.local/opt/android-ndk-r27c`
- Compiler: `Android clang version 18.0.3` (`/home/dev/.local/opt/android-ndk-r27c/toolchains/llvm/prebuilt/linux-x86_64/bin/`)
- Verified targets (`-std=c11 -Wall -Wextra -Werror -Wpedantic -O2 -fPIC -shared`):
  - `android-arm64-v8a`: `aarch64-linux-android34-clang` -> PASS (`libcsg_mobile.so`, 41 KiB, ELF 64-bit ARM aarch64, Android 34)
  - `android-armeabi-v7a`: `armv7a-linux-androideabi34-clang` -> PASS (`libcsg_mobile.so`, 38 KiB, ELF 32-bit ARM EABI5, Android 34)
  - `android-x86_64`: `x86_64-linux-android34-clang` -> PASS (`libcsg_mobile.so`, 41 KiB, ELF 64-bit x86-64, Android 34)

## Remaining Android APK packaging prerequisite

- The NDK builds the native `.so` shared libraries for all three Android ABIs on devbox.
- Full `.apk` assembly via Gradle (`src/mobile/android/`) requires Android SDK (`platforms;android-35`, `build-tools;35.0.0` providing `aapt2`, `d8`, `apksigner`) and Gradle 8.9+ (not staged on devbox; no emulator or `adb` device is attached on devbox for live screenshot capture).

## iOS arm64 target status

- Target: `ios-arm64` (`src/mobile/ios/Package.swift`, `CCsgMobile` C11 static library + `CsgMobileApp` SwiftUI/WKWebView target).
- Status on Linux devbox: BLOCKED by missing Apple `iPhoneOS.sdk` libc headers and UIKit/WebKit/SwiftUI frameworks.
- Why it is not staged on Linux: Apple's iOS SDK (`iPhoneOS.sdk`) is proprietary under the Apple Xcode SLA and cannot be legally redistributed or installed natively on Linux. No fake sysroot or vendored header set is used.
- Required CI capability: a macOS runner with Xcode 16+ (or a license-cleared prebuilt `iPhoneOS.sdk` tarball mounted on the CI runner with `SDKROOT` set for `clang`/`swift build`).
