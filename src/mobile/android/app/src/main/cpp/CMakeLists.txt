cmake_minimum_required(VERSION 3.18)
project(csg_mobile_android C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

get_filename_component(CSG_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../../.." ABSOLUTE)

add_library(csg_mobile SHARED
  "${CSG_ROOT}/src/ide/csg_arena.c"
  "${CSG_ROOT}/src/ide/csg_ide.c"
  "${CSG_ROOT}/src/ui/csg_theme.c"
  "${CSG_ROOT}/src/render/csg_render.c"
  "${CSG_ROOT}/src/snow/csg_snow.c"
  "${CSG_ROOT}/src/sync/csg_sync.c"
  "${CSG_ROOT}/src/firejail/csg_firejail.c"
  "${CSG_ROOT}/src/mobile/csg_mesh.c"
  "${CSG_ROOT}/src/mobile/csg_qr.c"
  "${CSG_ROOT}/src/mobile/csg_mobile.c"
  "${CSG_ROOT}/src/mobile/csg_mobile_jni.c"
)

target_include_directories(csg_mobile PRIVATE "${CSG_ROOT}/src")
target_compile_options(csg_mobile PRIVATE
  -Wall -Wextra -Werror -Wpedantic
  -O3 -flto=thin -ffunction-sections -fdata-sections -fvisibility=hidden -fomit-frame-pointer -DNDEBUG
)
target_link_options(csg_mobile PRIVATE
  -flto=thin
  -Wl,--no-undefined
  -Wl,--gc-sections
  -Wl,--icf=safe
  -Wl,--strip-all
  -Wl,-z,max-page-size=16384
  -Wl,--build-id=none
)
target_link_libraries(csg_mobile PRIVATE m log)
