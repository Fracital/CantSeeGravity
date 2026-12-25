# Cross-compile with `zig cc`, matching holyWisp's pinned Zig 0.16.0 toolchain.
#   cmake -S . -B build/cross/linux-arm64 -DCMAKE_TOOLCHAIN_FILE=cmake/zig-toolchain.cmake \
#         -DCSG_ZIG_TARGET=aarch64-linux-musl
if(NOT CSG_ZIG_TARGET)
  message(FATAL_ERROR "zig-toolchain.cmake needs -DCSG_ZIG_TARGET=<arch>-<os>-<abi>")
endif()
if(NOT CSG_ZIG)
  set(CSG_ZIG zig)
endif()
list(APPEND CMAKE_TRY_COMPILE_PLATFORM_VARIABLES CSG_ZIG CSG_ZIG_TARGET)

if(NOT CSG_ZIG_REQUIRED_VERSION)
  set(CSG_ZIG_REQUIRED_VERSION 0.16.0)
endif()
if(NOT CSG_ZIG_ALLOW_ANY_VERSION)
  execute_process(COMMAND ${CSG_ZIG} version OUTPUT_VARIABLE _csg_zig_ver OUTPUT_STRIP_TRAILING_WHITESPACE
                  RESULT_VARIABLE _csg_zig_rc ERROR_QUIET)
  if(NOT _csg_zig_rc EQUAL 0 OR NOT _csg_zig_ver STREQUAL CSG_ZIG_REQUIRED_VERSION)
    message(FATAL_ERROR "zig-toolchain.cmake: ${CSG_ZIG} is Zig '${_csg_zig_ver}', expected ${CSG_ZIG_REQUIRED_VERSION}")
  endif()
endif()

string(REGEX MATCH "^[^-]+" _csg_arch "${CSG_ZIG_TARGET}")
if(CSG_ZIG_TARGET MATCHES "-linux")
  set(CMAKE_SYSTEM_NAME Linux)
elseif(CSG_ZIG_TARGET MATCHES "-macos")
  set(CMAKE_SYSTEM_NAME Darwin)
elseif(CSG_ZIG_TARGET MATCHES "-windows")
  set(CMAKE_SYSTEM_NAME Windows)
else()
  message(FATAL_ERROR "zig-toolchain.cmake: unsupported target ${CSG_ZIG_TARGET}")
endif()
set(CMAKE_SYSTEM_PROCESSOR ${_csg_arch})

set(CMAKE_C_COMPILER ${CSG_ZIG} cc -target ${CSG_ZIG_TARGET})

set(_csg_wrap ${CMAKE_BINARY_DIR}/zig-wrap)
foreach(_csg_tool ar ranlib)
  if(NOT EXISTS ${_csg_wrap}/${_csg_tool})
    file(WRITE ${_csg_wrap}/${_csg_tool} "#!/bin/sh\nexec ${CSG_ZIG} ${_csg_tool} \"$@\"\n")
    file(CHMOD ${_csg_wrap}/${_csg_tool} PERMISSIONS OWNER_READ OWNER_WRITE OWNER_EXECUTE GROUP_READ GROUP_EXECUTE
         WORLD_READ WORLD_EXECUTE)
  endif()
endforeach()
set(CMAKE_AR ${_csg_wrap}/ar)
set(CMAKE_RANLIB ${_csg_wrap}/ranlib)

set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
