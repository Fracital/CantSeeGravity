#!/usr/bin/env bash
set -eu

MODE="${1:-}"
OUT_ROOT="dist/mobile"
CFLAGS="-std=c11 -Wall -Wextra -Werror -Wpedantic -O3 -ffunction-sections -fdata-sections -fvisibility=hidden -fomit-frame-pointer -DNDEBUG -Isrc"
ANDROID_CFLAGS="$CFLAGS -flto=thin"
ANDROID_LDFLAGS="-shared -flto=thin -Wl,--no-undefined -Wl,--gc-sections -Wl,--icf=safe -Wl,--strip-all -Wl,-z,max-page-size=16384 -Wl,--build-id=none"
IOS_CFLAGS="$CFLAGS -flto=thin"

CORE_SOURCES="
src/ide/csg_arena.c
src/ide/csg_ide.c
src/ui/csg_theme.c
src/render/csg_render.c
src/snow/csg_snow.c
src/sync/csg_sync.c
src/firejail/csg_firejail.c
src/mobile/csg_mesh.c
src/mobile/csg_qr.c
src/mobile/csg_mobile.c
"

usage() {
  echo "Usage: $0 {host|android|ios}" >&2
  exit 2
}

copy_public_headers() {
  hdr_dest="$1"
  mkdir -p "$hdr_dest/mobile" "$hdr_dest/firejail"
  cp src/mobile/*.h "$hdr_dest/mobile/"
  cp src/firejail/csg_firejail.h "$hdr_dest/firejail/"
}

verify_archive_symbols() {
  ar_tool="$1"
  nm_tool="$2"
  archive="$3"

  members="$("$ar_tool" t "$archive")"
  if [ -z "$members" ]; then
    echo "[mobile-c] ERROR: empty archive $archive" >&2
    exit 1
  fi

  syms="$("$nm_tool" -g --defined-only "$archive")"
  for expected in csg_mobile_init csg_mobile_destroy csg_firejail_config_init csg_mesh_encode_frame csg_qr_generate_matrix csg_qr_render_svg; do
    if ! printf '%s\n' "$syms" | grep -Eq " [T] _?${expected}\$"; then
      echo "[mobile-c] ERROR: missing symbol $expected in $archive" >&2
      exit 1
    fi
  done
}

build_host() {
  cc_bin="${CC:-cc}"
  ar_bin="${AR:-ar}"
  nm_bin="${NM:-nm}"

  out_dir="$OUT_ROOT/host"
  archive="$out_dir/libdarkmatter_mobile.a"
  tmp_dir="$(mktemp -d)"
  trap 'rm -rf "$tmp_dir"' EXIT

  mkdir -p "$out_dir"
  objs=""
  for src in $CORE_SOURCES; do
    base="$(basename "$src" .c)"
    obj="$tmp_dir/${base}.o"
    "$cc_bin" $CFLAGS -c "$src" -o "$obj"
    objs="$objs $obj"
  done

  rm -f "$archive"
  # shellcheck disable=SC2086
  "$ar_bin" rcs "$archive" $objs
  verify_archive_symbols "$ar_bin" "$nm_bin" "$archive"

  member_count="$("$ar_bin" t "$archive" | wc -l | tr -d ' ')"
  echo "[mobile-c] host OK: $archive ($member_count objects)"
  "$ar_bin" t "$archive"
}

detect_ndk() {
  for candidate in \
    "${ANDROID_NDK_HOME:-}" \
    "${ANDROID_NDK_ROOT:-}" \
    "${ANDROID_NDK_LATEST_HOME:-}" \
    "$HOME/.local/opt/android-sdk/ndk/27.2.12479018" \
    "$HOME/.local/opt/android-ndk-r27c" \
    "/home/dev/.local/opt/android-ndk-r27c"; do
    if [ -n "$candidate" ] && [ -d "$candidate/toolchains/llvm/prebuilt" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

build_android() {
  ndk_dir=""
  if ! ndk_dir="$(detect_ndk)"; then
    echo "[mobile-c] ERROR: Android NDK not found." >&2
    echo "Checked ANDROID_NDK_HOME, ANDROID_NDK_ROOT, ANDROID_NDK_LATEST_HOME, and /home/dev/.local/opt/android-ndk-r27c." >&2
    echo "Install Android NDK r27c (or set ANDROID_NDK_HOME) and re-run." >&2
    exit 1
  fi

  host_os="$(uname -s)"
  case "$host_os" in
    Linux) host_tag="linux-x86_64" ;;
    Darwin)
      if [ -d "$ndk_dir/toolchains/llvm/prebuilt/darwin-arm64" ]; then
        host_tag="darwin-arm64"
      else
        host_tag="darwin-x86_64"
      fi
      ;;
    *)
      echo "[mobile-c] ERROR: unsupported host OS for Android NDK build: $host_os" >&2
      exit 1
      ;;
  esac

  toolchain_bin="$ndk_dir/toolchains/llvm/prebuilt/$host_tag/bin"
  if [ ! -d "$toolchain_bin" ]; then
    echo "[mobile-c] ERROR: NDK LLVM toolchain bin not found at $toolchain_bin" >&2
    exit 1
  fi

  ar_bin="$toolchain_bin/llvm-ar"
  nm_bin="$toolchain_bin/llvm-nm"
  if [ ! -x "$ar_bin" ]; then ar_bin="ar"; fi
  if [ ! -x "$nm_bin" ]; then nm_bin="nm"; fi

  stage_dir="$OUT_ROOT/android/pkg"
  tarball="$OUT_ROOT/darkmatter-android-ndk.tar.gz"
  tmp_dir="$(mktemp -d)"
  trap 'rm -rf "$tmp_dir"' EXIT

  rm -rf "$stage_dir" "$tarball"
  mkdir -p "$stage_dir/lib"
  copy_public_headers "$stage_dir/include"

  for entry in \
    "arm64-v8a:aarch64-linux-android26-clang:aarch64-linux-android34-clang" \
    "armeabi-v7a:armv7a-linux-androideabi26-clang:armv7a-linux-androideabi34-clang" \
    "x86_64:x86_64-linux-android26-clang:x86_64-linux-android34-clang"; do
    abi="${entry%%:*}"
    rest="${entry#*:}"
    cc_primary="${rest%%:*}"
    cc_fallback="${rest#*:}"
    cc_bin="$toolchain_bin/$cc_primary"
    if [ ! -x "$cc_bin" ]; then
      cc_bin="$toolchain_bin/$cc_fallback"
    fi
    if [ ! -x "$cc_bin" ]; then
      echo "[mobile-c] ERROR: missing NDK compiler $toolchain_bin/$cc_primary (or $cc_fallback)" >&2
      exit 1
    fi

    abi_out="$stage_dir/lib/$abi"
    abi_tmp="$tmp_dir/$abi"
    mkdir -p "$abi_out" "$abi_tmp"

    objs=""
    for src in $CORE_SOURCES; do
      base="$(basename "$src" .c)"
      obj="$abi_tmp/${base}.o"
      "$cc_bin" $ANDROID_CFLAGS -fPIC -c "$src" -o "$obj"
      objs="$objs $obj"
    done

    jni_obj="$abi_tmp/csg_mobile_jni.o"
    "$cc_bin" $ANDROID_CFLAGS -fPIC -c src/mobile/csg_mobile_jni.c -o "$jni_obj"

    # shellcheck disable=SC2086
    "$ar_bin" rcs "$abi_out/libdarkmatter_mobile.a" $objs
    verify_archive_symbols "$ar_bin" "$nm_bin" "$abi_out/libdarkmatter_mobile.a"

    # shellcheck disable=SC2086
    "$cc_bin" $ANDROID_LDFLAGS -Wl,-soname,libdarkmatter_mobile.so \
      -o "$abi_out/libdarkmatter_mobile.so" $objs "$jni_obj" -lm -llog
    # shellcheck disable=SC2086
    "$cc_bin" $ANDROID_LDFLAGS -Wl,-soname,libcsg_mobile.so \
      -o "$abi_out/libcsg_mobile.so" $objs "$jni_obj" -lm -llog

    echo "[mobile-c] android/$abi OK (ThinLTO -O3 16KB-aligned stripped): libdarkmatter_mobile.a, libdarkmatter_mobile.so, libcsg_mobile.so"
  done

  tar -czf "$tarball" -C "$stage_dir" .
  echo "[mobile-c] android package OK: $tarball"
}

build_ios() {
  host_os="$(uname -s)"
  if [ "$host_os" != "Darwin" ]; then
    echo "[mobile-c] ERROR: iOS native builds require macOS with Xcode." >&2
    echo "Apple's iPhoneOS.sdk and iPhoneSimulator.sdk are proprietary under the Apple Xcode SLA" >&2
    echo "and cannot be legally redistributed or installed on $host_os. No fake sysroot is used." >&2
    echo "Run this target on a macOS runner (such as GitHub Actions macos-14) with Xcode installed." >&2
    exit 1
  fi

  if ! command -v xcrun >/dev/null 2>&1 || ! command -v xcodebuild >/dev/null 2>&1; then
    echo "[mobile-c] ERROR: xcrun and xcodebuild are required on macOS to build iOS xcframework." >&2
    exit 1
  fi

  ios_sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
  sim_sdk="$(xcrun --sdk iphonesimulator --show-sdk-path)"
  ios_cc="$(xcrun --sdk iphoneos --find clang)"
  sim_cc="$(xcrun --sdk iphonesimulator --find clang)"
  ios_ar="$(xcrun --sdk iphoneos --find ar)"
  sim_ar="$(xcrun --sdk iphonesimulator --find ar)"
  ios_nm="$(xcrun --sdk iphoneos --find nm)"
  sim_nm="$(xcrun --sdk iphonesimulator --find nm)"

  stage_dir="$OUT_ROOT/ios/pkg"
  hdr_dir="$OUT_ROOT/ios/headers"
  xcfw="$stage_dir/DarkmatterMobile.xcframework"
  tarball="$OUT_ROOT/darkmatter-ios-xcframework.tar.gz"
  tmp_dir="$(mktemp -d)"
  trap 'rm -rf "$tmp_dir"' EXIT

  rm -rf "$stage_dir" "$hdr_dir" "$tarball"
  mkdir -p "$stage_dir" "$tmp_dir/device" "$tmp_dir/simulator"
  copy_public_headers "$hdr_dir"

  dev_objs=""
  for src in $CORE_SOURCES; do
    base="$(basename "$src" .c)"
    obj="$tmp_dir/device/${base}.o"
    "$ios_cc" -target arm64-apple-ios17.0 -isysroot "$ios_sdk" $IOS_CFLAGS -c "$src" -o "$obj"
    dev_objs="$dev_objs $obj"
  done
  dev_lib="$tmp_dir/device/libdarkmatter_mobile.a"
  # shellcheck disable=SC2086
  "$ios_ar" rcs "$dev_lib" $dev_objs
  strip -S -x "$dev_lib" 2>/dev/null || true
  verify_archive_symbols "$ios_ar" "$ios_nm" "$dev_lib"

  sim_objs=""
  for src in $CORE_SOURCES; do
    base="$(basename "$src" .c)"
    obj="$tmp_dir/simulator/${base}.o"
    "$sim_cc" -target arm64-apple-ios17.0-simulator -isysroot "$sim_sdk" $IOS_CFLAGS -c "$src" -o "$obj"
    sim_objs="$sim_objs $obj"
  done
  sim_lib="$tmp_dir/simulator/libdarkmatter_mobile.a"
  # shellcheck disable=SC2086
  "$sim_ar" rcs "$sim_lib" $sim_objs
  strip -S -x "$sim_lib" 2>/dev/null || true
  verify_archive_symbols "$sim_ar" "$sim_nm" "$sim_lib"

  xcodebuild -create-xcframework \
    -library "$dev_lib" -headers "$hdr_dir" \
    -library "$sim_lib" -headers "$hdr_dir" \
    -output "$xcfw"

  tar -czf "$tarball" -C "$stage_dir" DarkmatterMobile.xcframework
  echo "[mobile-c] ios package OK: $tarball"
}

case "$MODE" in
  host) build_host ;;
  android) build_android ;;
  ios) build_ios ;;
  *) usage ;;
esac
