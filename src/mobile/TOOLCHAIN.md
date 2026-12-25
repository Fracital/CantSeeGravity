# Mobile toolchain and CI target report

## Staged Android toolchain on devbox

- Android NDK: `android-ndk-r27c` (`27.2.12479018`, Android clang 18.0.3) at `/home/dev/.local/opt/android-ndk-r27c` (symlinked at `/home/dev/.local/opt/android-sdk/ndk/27.2.12479018`)
- Android SDK: `/home/dev/.local/opt/android-sdk` (`cmdline-tools/latest`, `platforms;android-35`, `build-tools;35.0.0` + `34.0.0`, `platform-tools` 37.0.3, `cmake;3.22.1`)
- JDK: Amazon Corretto 17 (`javac 17.0.21.1`) at `/home/dev/.local/opt/jdk-17`
- Gradle: `8.9` at `/home/dev/.local/opt/gradle/gradle-8.9/bin/gradle`

## Verified Android targets and APK build

- Native C11 shared libraries (`-std=c11 -Wall -Wextra -Werror -Wpedantic -O2 -fPIC -shared`):
  - `android-arm64-v8a` (`aarch64-linux-android34-clang`): PASS (`libcsg_mobile.so`, ELF 64-bit ARM aarch64, Android 34)
  - `android-armeabi-v7a` (`armv7a-linux-androideabi34-clang`): PASS (`libcsg_mobile.so`, ELF 32-bit ARM EABI5, Android 34)
  - `android-x86_64` (`x86_64-linux-android34-clang`): PASS (`libcsg_mobile.so`, ELF 64-bit x86-64, Android 34)
- Full installable Android APK (`src/mobile/android/`):
  - Build command:
    `JAVA_HOME=/home/dev/.local/opt/jdk-17 ANDROID_HOME=/home/dev/.local/opt/android-sdk /home/dev/.local/opt/gradle/gradle-8.9/bin/gradle --no-daemon -p src/mobile/android assembleDebug`
  - Artifact: `src/mobile/android/app/build/outputs/apk/debug/app-debug.apk` (contains `classes.dex`, `AndroidManifest.xml`, `assets/index.html`, `assets/mobile.css`, `assets/mobile.js`, and stripped `lib/{arm64-v8a,armeabi-v7a,x86_64}/libcsg_mobile.so`).
  - No Android emulator or physical device is attached on devbox (`adb devices` empty), so live device screenshot capture is unavailable on this host.

## iOS arm64 target status

- Target: `ios-arm64` (`src/mobile/ios/Package.swift`, `CCsgMobile` C11 static library + `CsgMobileApp` SwiftUI/WKWebView target).
- Status on Linux devbox: BLOCKED by missing Apple `iPhoneOS.sdk` libc headers (`fatal error: 'string.h' file not found`) and UIKit/WebKit/SwiftUI frameworks.
- Why it is not staged on Linux: Apple's iOS SDK (`iPhoneOS.sdk`) is proprietary under the Apple Xcode SLA and cannot be legally redistributed or installed natively on Linux. No fake sysroot or vendored header set is used.
- Required CI capability: a macOS runner with Xcode 16+ (or a license-cleared prebuilt `iPhoneOS.sdk` tarball mounted on the CI runner with `SDKROOT` set for `clang`/`swift build`).
