cmake_minimum_required(VERSION 3.18)
project(cantseegravity C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

option(CSG_WASM "Build for WebAssembly (zig cc wasm32 / Emscripten)" OFF)
option(CSG_BUILD_TESTS "Build C11 unit tests" ON)
set(CSG_ELEKTRON_DIR "" CACHE PATH "Optional path to Elektron source tree or install prefix")

add_compile_options(-Wall -Wextra -Werror -Wpedantic)

if(APPLE)
  add_compile_definitions(_DARWIN_C_SOURCE=1)
endif()

# Optional Elektron integration. Supports an explicit CSG_ELEKTRON_DIR (source
# tree or install prefix), a preinstalled package via find_package, or a
# sibling ../Elektron checkout. Exposes CSG_HAVE_ELEKTRON without breaking
# standalone builds when Elektron is absent.
set(CSG_HAVE_ELEKTRON OFF)
if(CSG_ELEKTRON_DIR)
  find_package(Elektron QUIET HINTS "${CSG_ELEKTRON_DIR}")
else()
  find_package(Elektron QUIET)
endif()

if(NOT Elektron_FOUND)
  set(_csg_elektron_src "")
  if(CSG_ELEKTRON_DIR)
    if(EXISTS "${CSG_ELEKTRON_DIR}/CMakeLists.txt")
      set(_csg_elektron_src "${CSG_ELEKTRON_DIR}")
    endif()
  elseif(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/../Elektron/CMakeLists.txt")
    set(_csg_elektron_src "${CMAKE_CURRENT_SOURCE_DIR}/../Elektron")
  endif()

  if(_csg_elektron_src AND CMAKE_VERSION VERSION_GREATER_EQUAL 3.21)
    set(EK_BUILD_TESTS OFF CACHE BOOL "Build Elektron CTest test suite" FORCE)
    if(CSG_WASM OR EMSCRIPTEN)
      set(EK_BUILD_WASM ON CACHE BOOL "Build core-only WebAssembly reactor target" FORCE)
    endif()
    add_subdirectory("${_csg_elektron_src}" "${CMAKE_CURRENT_BINARY_DIR}/elektron" EXCLUDE_FROM_ALL)
  endif()
endif()

if(Elektron_FOUND OR TARGET Elektron::core)
  set(CSG_HAVE_ELEKTRON ON)
  add_compile_definitions(CSG_HAVE_ELEKTRON=1)
  message(STATUS "Elektron integration enabled (CSG_HAVE_ELEKTRON=1)")
else()
  message(STATUS "Elektron not found; building standalone (CSG_HAVE_ELEKTRON=OFF)")
endif()

if(NOT CSG_WASM AND NOT EMSCRIPTEN AND CMAKE_SYSTEM_PROCESSOR MATCHES "^(x86_64|AMD64)$" AND
   EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/asm/csg_asm_x86_64.S")
  enable_language(ASM)
  add_library(csg_asm STATIC src/asm/csg_asm_x86_64.S)
  target_include_directories(csg_asm PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_compile_definitions(csg_asm PUBLIC CSG_HAVE_ASM=1)
endif()

set(CSG_IDE_SOURCES
  src/ide/csg_arena.c
  src/ide/csg_family_icons.c
  src/ide/csg_geometry.c
  src/ide/csg_ide.c
  src/ide/csg_multimonitor.c
  src/ui/csg_theme.c
  src/ui/csg_settings.c
  src/render/csg_render.c
  src/render/csg_painter.c
  src/render/csg_krunk_frontend.c
  src/snow/csg_snow.c
  src/sync/csg_sync.c
)
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/shell/csg_shell_desc.c")
  list(APPEND CSG_IDE_SOURCES src/uikit/shell/csg_shell_desc.c)
endif()

add_library(csg_ide STATIC ${CSG_IDE_SOURCES})
target_include_directories(csg_ide PUBLIC
  ${CMAKE_CURRENT_SOURCE_DIR}/src
)
if(NOT WIN32 AND NOT EMSCRIPTEN AND NOT CSG_WASM)
  target_link_libraries(csg_ide PUBLIC m)
endif()

set(CSG_NET_SOURCES
  src/net/csg_socket.c
  src/net/csg_transport.c
  src/net/csg_knwp2.c
  src/net/csg_knwp2_blob.c
)

add_library(csg_net STATIC ${CSG_NET_SOURCES})
target_include_directories(csg_net PUBLIC
  ${CMAKE_CURRENT_SOURCE_DIR}/src
)
if(CSG_WASM OR EMSCRIPTEN)
  target_compile_definitions(csg_net PUBLIC CSG_WASM=1)
elseif(WIN32)
  target_link_libraries(csg_net PUBLIC ws2_32)
endif()

set(CSG_WEB_SOURCES
  src/web/csg_vdom.c
  src/web/csg_app_ui.c
  src/web/csg_ports_registry.c
  src/web/csg_remote_surface.c
  src/uikit/remote/csg_uikit_remote.c
  src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c
  src/uikit/ports/mods-port/csg_mods_port.c
  src/uikit/ports/ctx-app/csg_uikit_ctx_app.c
  src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c
  src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c
  src/uikit/ports/ctx-files/csg_uikit_ctx_files.c
  src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c
  src/uikit/ports/sidebar-port/csg_sidebar_port.c
  src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c
  src/uikit/ports/hmr/csg_uikit_hmr.c
)

add_library(csg_web STATIC ${CSG_WEB_SOURCES})
target_include_directories(csg_web PUBLIC
  ${CMAKE_CURRENT_SOURCE_DIR}/src
)
target_link_libraries(csg_web PUBLIC csg_ide csg_net)
if(CSG_WASM OR EMSCRIPTEN)
  target_compile_definitions(csg_web PUBLIC CSG_WASM=1)
endif()

if(NOT CSG_WASM AND NOT EMSCRIPTEN)
  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/csg_boot_snapshot.c" AND UNIX)
    add_library(csg_boot_snapshot STATIC src/app/csg_boot_snapshot.c)
    target_include_directories(csg_boot_snapshot PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_link_libraries(csg_boot_snapshot PUBLIC pthread)
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/csg_tray.c")
    add_library(csg_tray STATIC src/app/csg_tray.c)
    target_include_directories(csg_tray PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/test_tray.c")
      add_executable(csg_test_tray src/app/test_tray.c)
      target_compile_options(csg_test_tray PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_tray PRIVATE csg_tray)
      add_test(NAME csg_test_tray COMMAND csg_test_tray WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
      set_tests_properties(csg_test_tray PROPERTIES TIMEOUT 15)
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/csg_main.c")
    if(CSG_HAVE_ELEKTRON AND TARGET Elektron::elektron)
      add_executable(cantseegravity src/app/csg_main.c)
      target_link_libraries(cantseegravity PRIVATE csg_ide Elektron::elektron)
    elseif(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/csg_desktop_window.c")
      add_executable(cantseegravity src/app/csg_main.c src/app/csg_desktop_window.c)
      target_link_libraries(cantseegravity PRIVATE csg_ide)
    else()
      add_executable(cantseegravity src/app/csg_main.c)
      target_link_libraries(cantseegravity PRIVATE csg_ide)
    endif()
    if(TARGET csg_boot_snapshot)
      target_link_libraries(cantseegravity PRIVATE csg_boot_snapshot)
    endif()
    if(UNIX AND NOT APPLE)
      target_link_libraries(cantseegravity PRIVATE ${CMAKE_DL_LIBS})
    endif()
  endif()

  if(UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/daemon/darkmatter_daemon.c")
    add_executable(darkmatter-daemon
      src/daemon/darkmatter_daemon.c
      src/daemon/darkmatter_ipc.c
    )
    target_include_directories(darkmatter-daemon PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(TARGET csg_asm)
      target_link_libraries(darkmatter-daemon PRIVATE csg_asm)
    endif()
  endif()

  find_library(CSG_SQLITE3_LIB sqlite3)
  find_path(CSG_SQLITE3_INCLUDE_DIR sqlite3.h)
  if(CSG_SQLITE3_LIB AND CSG_SQLITE3_INCLUDE_DIR AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/accounts/csg_accounts.c")
    add_library(csg_accounts STATIC
      src/accounts/csg_accounts.c
      src/accounts/csg_usage_ui.c
      src/import/csg_import.c
    )
    target_include_directories(csg_accounts PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src ${CSG_SQLITE3_INCLUDE_DIR})
    target_link_libraries(csg_accounts PUBLIC ${CSG_SQLITE3_LIB})
  endif()
endif()

# Wire registered UIKit surfaces into csg_web so native targets (csg_test_web, etc.)
# match csg_ports_registry.c / WASM_SOURCES cleanly without duplicate objects.
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/composer/csg_uikit_composer.c")
  add_library(csg_uikit_composer STATIC src/uikit/composer/csg_uikit_composer.c)
  target_include_directories(csg_uikit_composer PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_uikit_composer PUBLIC csg_ide)
  target_link_libraries(csg_web PUBLIC csg_uikit_composer)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/menus/csg_uikit_menus.c")
  add_library(csg_uikit_menus STATIC src/uikit/menus/csg_uikit_menus.c)
  target_include_directories(csg_uikit_menus PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_menus)
endif()
if(TARGET csg_accounts AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/settings/csg_uikit_settings.c")
  add_library(csg_uikit_settings STATIC src/uikit/settings/csg_uikit_settings.c)
  target_include_directories(csg_uikit_settings PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_uikit_settings PUBLIC csg_ide csg_accounts)
  target_link_libraries(csg_web PUBLIC csg_uikit_settings)
  target_compile_definitions(csg_web PUBLIC CSG_HAVE_UIKIT_SETTINGS=1)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/chat/csg_uikit_chat.c")
  add_library(csg_uikit_chat STATIC src/uikit/chat/csg_uikit_chat.c)
  target_include_directories(csg_uikit_chat PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_chat)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/chat/csg_uikit_status_expand.c")
  add_library(csg_uikit_status_expand STATIC src/uikit/chat/csg_uikit_status_expand.c)
  target_include_directories(csg_uikit_status_expand PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_status_expand)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/terminal/csg_uikit_terminal.c")
  set(CSG_TERMINAL_SOURCES src/uikit/terminal/csg_uikit_terminal.c)
  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/terminal/csg_terminal_shell_env.c")
    list(APPEND CSG_TERMINAL_SOURCES src/uikit/terminal/csg_terminal_shell_env.c)
  endif()
  add_library(csg_uikit_terminal STATIC ${CSG_TERMINAL_SOURCES})
  target_include_directories(csg_uikit_terminal PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_uikit_terminal PUBLIC csg_net)
  target_link_libraries(csg_web PUBLIC csg_uikit_terminal)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/sidebar/csg_uikit_sidebar.c")
  add_library(csg_uikit_sidebar STATIC src/uikit/sidebar/csg_uikit_sidebar.c)
  target_include_directories(csg_uikit_sidebar PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_sidebar)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/firejail/csg_uikit_firejail.c")
  add_library(csg_uikit_firejail STATIC src/uikit/firejail/csg_uikit_firejail.c)
  target_include_directories(csg_uikit_firejail PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_firejail)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/automations/csg_uikit_automations.c")
  add_library(csg_uikit_automations STATIC src/uikit/automations/csg_uikit_automations.c)
  target_include_directories(csg_uikit_automations PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_automations)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/header/csg_uikit_header.c")
  add_library(csg_uikit_header STATIC src/uikit/header/csg_uikit_header.c)
  target_include_directories(csg_uikit_header PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_header)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/modelpop/csg_uikit_modelpop.c")
  add_library(csg_uikit_modelpop STATIC src/uikit/modelpop/csg_uikit_modelpop.c)
  target_include_directories(csg_uikit_modelpop PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_modelpop)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/chrome/csg_uikit_chrome.c")
  add_library(csg_uikit_chrome STATIC src/uikit/chrome/csg_uikit_chrome.c)
  target_include_directories(csg_uikit_chrome PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_chrome)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/mcp/csg_uikit_marketplace.c")
  add_library(csg_uikit_marketplace STATIC src/uikit/mcp/csg_uikit_marketplace.c)
  target_include_directories(csg_uikit_marketplace PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_marketplace)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/terminal/csg_uikit_term_view.c")
  add_library(csg_uikit_term_view STATIC src/uikit/terminal/csg_uikit_term_view.c)
  target_include_directories(csg_uikit_term_view PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_term_view)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/browser/csg_uikit_browser.c")
  add_library(csg_uikit_browser STATIC src/uikit/browser/csg_uikit_browser.c)
  target_include_directories(csg_uikit_browser PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_browser)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/orchestrator/csg_uikit_swarm_panel.c")
  add_library(csg_uikit_swarm_panel STATIC src/uikit/orchestrator/csg_uikit_swarm_panel.c)
  target_include_directories(csg_uikit_swarm_panel PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_swarm_panel)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/mcp/csg_uikit_mcp.c")
  add_library(csg_uikit_mcp STATIC src/uikit/mcp/csg_uikit_mcp.c)
  target_include_directories(csg_uikit_mcp PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_mcp)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/mcp/csg_uikit_mcp_hub.c")
  add_library(csg_uikit_mcp_hub STATIC src/uikit/mcp/csg_uikit_mcp_hub.c)
  target_include_directories(csg_uikit_mcp_hub PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_mcp_hub)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/editor/csg_uikit_editor.c")
  add_library(csg_uikit_editor STATIC src/uikit/editor/csg_uikit_editor.c)
  target_include_directories(csg_uikit_editor PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_editor)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/overview/csg_uikit_overview.c")
  add_library(csg_uikit_overview STATIC src/uikit/overview/csg_uikit_overview.c)
  target_include_directories(csg_uikit_overview PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_overview)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/hotbox/csg_uikit_hotbox.c")
  add_library(csg_uikit_hotbox STATIC src/uikit/hotbox/csg_uikit_hotbox.c)
  target_include_directories(csg_uikit_hotbox PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_hotbox)
endif()
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/qr/csg_uikit_qr.c")
  add_library(csg_uikit_qr STATIC src/uikit/qr/csg_uikit_qr.c)
  target_include_directories(csg_uikit_qr PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  target_link_libraries(csg_web PUBLIC csg_uikit_qr)
endif()

# Unified C11 Firejail + Dusk VFS + just-bash + coreutils + git_vfs kernel.
# Defined outside CSG_BUILD_TESTS so native and wasm32-wasi builds share the
# same compile-time contract.
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/firejail/csg_firejail.c")
  set(CSG_FIREJAIL_SOURCES src/firejail/csg_firejail.c)
  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/firejail/csg_sandbox_backend.c")
    list(APPEND CSG_FIREJAIL_SOURCES src/firejail/csg_sandbox_backend.c)
  endif()
  add_library(csg_firejail STATIC ${CSG_FIREJAIL_SOURCES})
  target_include_directories(csg_firejail PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
  if(CSG_WASM OR EMSCRIPTEN)
    target_compile_definitions(csg_firejail PUBLIC CSG_WASM=1)
  endif()
endif()

if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/dusk/csg_dusk_vfs.c")
  set(CSG_DUSK_SOURCES src/dusk/csg_dusk_vfs.c)
  foreach(_dusk_src
    src/dusk/csg_bash_lex.c
    src/dusk/csg_bash_parse.c
    src/dusk/csg_bash_eval.c
    src/dusk/csg_coreutils.c
    src/dusk/csg_git_vfs.c
  )
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/${_dusk_src}")
      list(APPEND CSG_DUSK_SOURCES "${_dusk_src}")
    endif()
  endforeach()
  add_library(csg_dusk STATIC ${CSG_DUSK_SOURCES})
  target_include_directories(csg_dusk PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/src
    ${CMAKE_CURRENT_SOURCE_DIR}/src/dusk
  )
  if(CSG_WASM OR EMSCRIPTEN)
    target_compile_definitions(csg_dusk PUBLIC CSG_WASM=1)
  endif()
endif()

if(TARGET csg_firejail AND TARGET csg_dusk)
  add_library(csg_kernel INTERFACE)
  target_link_libraries(csg_kernel INTERFACE csg_firejail csg_dusk)
endif()

if(CSG_BUILD_TESTS AND NOT CSG_WASM AND NOT EMSCRIPTEN)
  enable_testing()

  add_executable(csg_test_ide_core tests/test_ide_core.c)
  target_link_libraries(csg_test_ide_core PRIVATE csg_ide)
  add_test(NAME csg_test_ide_core COMMAND csg_test_ide_core WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})

  add_executable(csg_test_net tests/test_net.c)
  target_link_libraries(csg_test_net PRIVATE csg_net)
  if(WIN32)
    target_link_libraries(csg_test_net PRIVATE ws2_32)
  endif()
  add_test(NAME csg_test_net COMMAND csg_test_net WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/test_knwp2_net.c")
    add_executable(csg_test_knwp2_net src/net/test_knwp2_net.c)
    target_compile_options(csg_test_knwp2_net PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_knwp2_net PRIVATE csg_net)
    add_test(NAME csg_test_knwp2_net COMMAND csg_test_knwp2_net WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/test_knwp2_blob.c")
    add_executable(csg_test_knwp2_blob src/net/test_knwp2_blob.c)
    target_compile_options(csg_test_knwp2_blob PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_knwp2_blob PRIVATE csg_net)
    add_test(NAME csg_test_knwp2_blob COMMAND csg_test_knwp2_blob WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  add_executable(csg_test_web tests/test_web.c)
  target_link_libraries(csg_test_web PRIVATE csg_web)
  if(WIN32)
    target_link_libraries(csg_test_web PRIVATE ws2_32)
  endif()
  add_test(NAME csg_test_web COMMAND csg_test_web WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})

  if(TARGET csg_accounts AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/accounts/test_accounts_import.c")
    add_executable(csg_test_accounts_import src/accounts/test_accounts_import.c)
    target_compile_options(csg_test_accounts_import PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_accounts_import PRIVATE csg_accounts)
    add_test(NAME csg_test_accounts_import COMMAND csg_test_accounts_import WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_accounts AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/adapter/csg_tool_adapter.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/csg_provider_table.c")
    set(CSG_PROVIDERS_SOURCES
      src/adapter/csg_tool_adapter.c
      src/providers/csg_harness.c
      src/providers/csg_oauth.c
      src/providers/csg_provider_table.c
      src/providers/csg_request_builder.c
    )
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/csg_auth_connectrpc.c")
      list(APPEND CSG_PROVIDERS_SOURCES src/providers/csg_auth_connectrpc.c)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/csg_cred_store.c")
      list(APPEND CSG_PROVIDERS_SOURCES src/providers/csg_cred_store.c)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/infra/csg_device_trust.c")
      list(APPEND CSG_PROVIDERS_SOURCES src/infra/csg_device_trust.c)
    endif()
    add_library(csg_providers STATIC ${CSG_PROVIDERS_SOURCES})
    target_include_directories(csg_providers PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_link_libraries(csg_providers PUBLIC csg_accounts)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/infra/test_device_trust.c")
      add_executable(csg_test_device_trust src/infra/test_device_trust.c)
      target_compile_options(csg_test_device_trust PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_device_trust PRIVATE csg_providers)
      add_test(NAME csg_test_device_trust COMMAND csg_test_device_trust WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/test_providers_adapter.c")
      add_executable(csg_test_providers_adapter src/providers/test_providers_adapter.c)
      target_compile_options(csg_test_providers_adapter PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_providers_adapter PRIVATE csg_providers)
      add_test(NAME csg_test_providers_adapter COMMAND csg_test_providers_adapter WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/test_auth_connectrpc.c")
      add_executable(csg_test_auth_connectrpc src/providers/test_auth_connectrpc.c)
      target_compile_options(csg_test_auth_connectrpc PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_auth_connectrpc PRIVATE csg_providers)
      add_test(NAME csg_test_auth_connectrpc COMMAND csg_test_auth_connectrpc WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/test_cred_store.c")
      add_executable(csg_test_cred_store src/providers/test_cred_store.c)
      target_compile_options(csg_test_cred_store PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_cred_store PRIVATE csg_providers)
      add_test(NAME csg_test_cred_store COMMAND csg_test_cred_store WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_accounts AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/csg_sync_bind.c")
    add_library(csg_sync_bind STATIC src/sync/csg_sync_bind.c)
    target_include_directories(csg_sync_bind PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_link_libraries(csg_sync_bind PUBLIC csg_ide csg_accounts)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/test_sync_bind.c")
      add_executable(csg_test_sync_bind src/sync/test_sync_bind.c)
      target_compile_options(csg_test_sync_bind PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_sync_bind PRIVATE csg_sync_bind)
      add_test(NAME csg_test_sync_bind COMMAND csg_test_sync_bind WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/mobile/csg_mobile.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/mobile/csg_mesh.c")
    set(CSG_MOBILE_SOURCES
      src/mobile/csg_mesh.c
      src/mobile/csg_mobile.c
    )
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/mobile/csg_qr.c")
      list(APPEND CSG_MOBILE_SOURCES src/mobile/csg_qr.c)
    endif()
    add_library(csg_mobile STATIC ${CSG_MOBILE_SOURCES})
    target_include_directories(csg_mobile PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_link_libraries(csg_mobile PUBLIC csg_ide)
    if(NOT WIN32)
      target_link_libraries(csg_mobile PUBLIC m)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/mobile/test_mobile.c")
      add_executable(csg_test_mobile src/mobile/test_mobile.c)
      target_compile_options(csg_test_mobile PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_mobile PRIVATE csg_mobile)
      add_test(NAME csg_test_mobile COMMAND csg_test_mobile WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/assets/csg_uikit_assets.c")
    add_library(csg_uikit_assets STATIC src/uikit/assets/csg_uikit_assets.c)
    target_include_directories(csg_uikit_assets PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/assets/test_uikit_assets.c")
      add_executable(csg_test_uikit_assets src/uikit/assets/test_uikit_assets.c)
      target_compile_options(csg_test_uikit_assets PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_assets PRIVATE csg_uikit_assets)
      add_test(NAME csg_test_uikit_assets COMMAND csg_test_uikit_assets WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/shell/csg_uikit_shell.c")
    add_library(csg_uikit_shell STATIC src/uikit/shell/csg_uikit_shell.c)
    target_include_directories(csg_uikit_shell PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/shell/test_uikit_shell.c")
      add_executable(csg_test_uikit_shell src/uikit/shell/test_uikit_shell.c)
      target_compile_options(csg_test_uikit_shell PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_shell PRIVATE csg_uikit_shell csg_web)
      add_test(NAME csg_test_uikit_shell COMMAND csg_test_uikit_shell WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_uikit_composer AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/composer/test_uikit_composer.c")
    add_executable(csg_test_uikit_composer src/uikit/composer/test_uikit_composer.c)
    target_compile_options(csg_test_uikit_composer PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_composer PRIVATE csg_uikit_composer csg_web)
    add_test(NAME csg_test_uikit_composer COMMAND csg_test_uikit_composer WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_menus AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/menus/test_uikit_menus.c")
    add_executable(csg_test_uikit_menus src/uikit/menus/test_uikit_menus.c)
    target_compile_options(csg_test_uikit_menus PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_menus PRIVATE csg_uikit_menus csg_web)
    add_test(NAME csg_test_uikit_menus COMMAND csg_test_uikit_menus WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/menus/csg_uikit_context_menus.c")
    add_library(csg_uikit_context_menus STATIC src/uikit/menus/csg_uikit_context_menus.c)
    target_include_directories(csg_uikit_context_menus PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/menus/test_uikit_context_menus.c")
      add_executable(csg_test_uikit_context_menus src/uikit/menus/test_uikit_context_menus.c)
      target_compile_options(csg_test_uikit_context_menus PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_context_menus PRIVATE csg_uikit_context_menus)
      add_test(NAME csg_test_uikit_context_menus COMMAND csg_test_uikit_context_menus WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/ports/hmr/csg_uikit_hmr.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/ports/hmr/test_uikit_hmr.c")
    add_executable(csg_test_uikit_hmr
      src/uikit/ports/hmr/csg_uikit_hmr.c
      src/uikit/ports/hmr/test_uikit_hmr.c
    )
    target_compile_options(csg_test_uikit_hmr PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_hmr PRIVATE csg_web)
    add_test(NAME csg_test_uikit_hmr COMMAND csg_test_uikit_hmr WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_settings AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/settings/test_uikit_settings.c")
    add_executable(csg_test_uikit_settings src/uikit/settings/test_uikit_settings.c)
    target_compile_options(csg_test_uikit_settings PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_settings PRIVATE csg_uikit_settings csg_web)
    add_test(NAME csg_test_uikit_settings COMMAND csg_test_uikit_settings WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_chat AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/chat/test_uikit_chat.c")
    add_executable(csg_test_uikit_chat src/uikit/chat/test_uikit_chat.c)
    target_compile_options(csg_test_uikit_chat PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_chat PRIVATE csg_uikit_chat csg_web)
    add_test(NAME csg_test_uikit_chat COMMAND csg_test_uikit_chat WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/motion/csg_uikit_motion.c")
    add_library(csg_uikit_motion STATIC src/uikit/motion/csg_uikit_motion.c)
    target_include_directories(csg_uikit_motion PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/motion/test_uikit_motion.c")
      add_executable(csg_test_uikit_motion src/uikit/motion/test_uikit_motion.c)
      target_compile_options(csg_test_uikit_motion PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_motion PRIVATE csg_uikit_motion csg_web)
      add_test(NAME csg_test_uikit_motion COMMAND csg_test_uikit_motion WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_uikit_terminal AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/terminal/test_uikit_terminal.c")
    add_executable(csg_test_uikit_terminal src/uikit/terminal/test_uikit_terminal.c)
    target_compile_options(csg_test_uikit_terminal PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_terminal PRIVATE csg_uikit_terminal csg_web)
    add_test(NAME csg_test_uikit_terminal COMMAND csg_test_uikit_terminal WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/qr/csg_qr_core.c")
    add_library(csg_qr STATIC src/qr/csg_qr_core.c)
    target_include_directories(csg_qr PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/qr/test_qr_core.c")
      add_executable(csg_test_qr_core src/qr/test_qr_core.c)
      target_compile_options(csg_test_qr_core PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_qr_core PRIVATE csg_qr)
      if(UNIX AND NOT APPLE)
        target_link_libraries(csg_test_qr_core PRIVATE m)
      endif()
      add_test(NAME csg_test_qr_core COMMAND csg_test_qr_core WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_uikit_qr AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/qr/test_uikit_qr.c")
    add_executable(csg_test_uikit_qr src/uikit/qr/test_uikit_qr.c)
    target_compile_options(csg_test_uikit_qr PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_qr PRIVATE csg_uikit_qr csg_web)
    add_test(NAME csg_test_uikit_qr COMMAND csg_test_uikit_qr WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/voice/csg_uikit_voice.c")
    add_library(csg_uikit_voice STATIC src/uikit/voice/csg_uikit_voice.c)
    target_include_directories(csg_uikit_voice PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/voice/test_uikit_voice.c")
      add_executable(csg_test_uikit_voice src/uikit/voice/test_uikit_voice.c)
      target_compile_options(csg_test_uikit_voice PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_voice PRIVATE csg_uikit_voice)
      add_test(NAME csg_test_uikit_voice COMMAND csg_test_uikit_voice WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_uikit_sidebar AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/sidebar/test_uikit_sidebar.c")
    add_executable(csg_test_uikit_sidebar src/uikit/sidebar/test_uikit_sidebar.c)
    target_compile_options(csg_test_uikit_sidebar PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_sidebar PRIVATE csg_uikit_sidebar csg_web)
    add_test(NAME csg_test_uikit_sidebar COMMAND csg_test_uikit_sidebar WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_firejail AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/firejail/test_uikit_firejail.c")
    add_executable(csg_test_uikit_firejail src/uikit/firejail/test_uikit_firejail.c)
    target_compile_options(csg_test_uikit_firejail PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_firejail PRIVATE csg_uikit_firejail csg_web)
    add_test(NAME csg_test_uikit_firejail COMMAND csg_test_uikit_firejail WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_automations AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/automations/test_uikit_automations.c")
    add_executable(csg_test_uikit_automations src/uikit/automations/test_uikit_automations.c)
    target_compile_options(csg_test_uikit_automations PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_automations PRIVATE csg_uikit_automations csg_web)
    add_test(NAME csg_test_uikit_automations COMMAND csg_test_uikit_automations WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_header AND TARGET csg_uikit_shell AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/header/test_uikit_header.c")
    add_executable(csg_test_uikit_header src/uikit/header/test_uikit_header.c)
    target_compile_options(csg_test_uikit_header PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_header PRIVATE csg_uikit_header csg_uikit_shell csg_web)
    add_test(NAME csg_test_uikit_header COMMAND csg_test_uikit_header WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_modelpop AND TARGET csg_providers AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/modelpop/test_uikit_modelpop.c")
    add_executable(csg_test_uikit_modelpop src/uikit/modelpop/test_uikit_modelpop.c)
    target_compile_options(csg_test_uikit_modelpop PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_modelpop PRIVATE csg_uikit_modelpop csg_providers csg_web)
    add_test(NAME csg_test_uikit_modelpop COMMAND csg_test_uikit_modelpop WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_uikit_chrome AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/chrome/test_uikit_chrome.c")
    add_executable(csg_test_uikit_chrome src/uikit/chrome/test_uikit_chrome.c)
    target_compile_options(csg_test_uikit_chrome PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_uikit_chrome PRIVATE csg_uikit_chrome csg_web)
    add_test(NAME csg_test_uikit_chrome COMMAND csg_test_uikit_chrome WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_accounts AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/onboarding/csg_uikit_onboarding.c")
    add_library(csg_uikit_onboarding STATIC src/uikit/onboarding/csg_uikit_onboarding.c)
    target_include_directories(csg_uikit_onboarding PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_link_libraries(csg_uikit_onboarding PUBLIC csg_accounts)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/onboarding/test_uikit_onboarding.c")
      add_executable(csg_test_uikit_onboarding src/uikit/onboarding/test_uikit_onboarding.c)
      target_compile_options(csg_test_uikit_onboarding PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_uikit_onboarding PRIVATE csg_uikit_onboarding csg_web)
      add_test(NAME csg_test_uikit_onboarding COMMAND csg_test_uikit_onboarding WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/csg_sync_store.c" AND UNIX AND NOT APPLE AND NOT WIN32 AND NOT EMSCRIPTEN AND NOT CSG_WASM)
    find_package(PkgConfig QUIET)
    add_library(csg_sync_store STATIC src/sync/csg_sync_store.c)
    target_include_directories(csg_sync_store PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(PkgConfig_FOUND)
      pkg_check_modules(CSG_LIBPQ QUIET libpq)
      pkg_check_modules(CSG_HIREDIS QUIET hiredis)
      if(CSG_LIBPQ_FOUND)
        target_compile_definitions(csg_sync_store PUBLIC CSG_HAVE_LIBPQ=1)
        target_include_directories(csg_sync_store PRIVATE ${CSG_LIBPQ_INCLUDE_DIRS})
        target_link_libraries(csg_sync_store PUBLIC ${CSG_LIBPQ_LIBRARIES})
      endif()
      if(CSG_HIREDIS_FOUND)
        target_compile_definitions(csg_sync_store PUBLIC CSG_HAVE_HIREDIS=1)
        target_include_directories(csg_sync_store PRIVATE ${CSG_HIREDIS_INCLUDE_DIRS})
        target_link_libraries(csg_sync_store PUBLIC ${CSG_HIREDIS_LIBRARIES})
      endif()
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/test_sync_store.c")
      add_executable(csg_test_sync_store src/sync/test_sync_store.c)
      target_compile_options(csg_test_sync_store PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_sync_store PRIVATE csg_sync_store)
      add_test(NAME csg_test_sync_store COMMAND csg_test_sync_store WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_boot_snapshot AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/app/test_boot_snapshot.c")
    add_executable(csg_test_boot_snapshot src/app/test_boot_snapshot.c)
    target_compile_options(csg_test_boot_snapshot PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_boot_snapshot PRIVATE csg_boot_snapshot)
    add_test(NAME csg_test_boot_snapshot COMMAND csg_test_boot_snapshot WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(CSG_SQLITE3_LIB AND CSG_SQLITE3_INCLUDE_DIR AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/csg_orch_daemon.c" AND UNIX AND NOT EMSCRIPTEN AND NOT CSG_WASM)
    add_executable(csg_orch_daemon
      src/orchestrator/csg_orch_daemon.c
      src/orchestrator/csg_orch_accounts_wire.c
      src/orchestrator/csg_orch_mcp.c
      src/orchestrator/csg_orch_connectrpc.c
      src/orchestrator/csg_orch_ls_batch1.c
      src/orchestrator/csg_orchestrator.c
      src/orchestrator/csg_orchestrator_proto.c
      src/orchestrator/csg_orch_adapter_bridge.c
      src/firejail/csg_firejail.c
      src/core/csg_hook_bus.c
      src/core/csg_hook_plugins.c
      src/net/csg_socket.c
      src/net/csg_transport.c
      src/net/csg_knwp2.c
      src/net/csg_knwp2_blob.c
      src/net/csg_http_client.c
      src/net/csg_tls_h2_dialer.c
      src/net/csg_wisp_mux.c
      src/accounts/csg_accounts.c
      src/providers/csg_provider_table.c
      src/providers/csg_harness.c
      src/providers/csg_request_builder.c
      src/providers/csg_cred_store.c
      src/infra/csg_device_trust.c
      src/adapter/csg_tool_adapter.c
      src/sync/csg_sync.c
    )
    target_include_directories(csg_orch_daemon PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src ${CSG_SQLITE3_INCLUDE_DIR})
    target_link_libraries(csg_orch_daemon PRIVATE ${CSG_SQLITE3_LIB} ${CMAKE_DL_LIBS} pthread)
    if(TARGET csg_asm)
      target_link_libraries(csg_orch_daemon PRIVATE csg_asm)
    endif()
  endif()

  if(CSG_SQLITE3_LIB AND CSG_SQLITE3_INCLUDE_DIR AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/test_orch_daemon.c" AND UNIX AND NOT EMSCRIPTEN AND NOT CSG_WASM)
    add_executable(csg_test_orch_daemon
      src/orchestrator/test_orch_daemon.c
      src/orchestrator/csg_orch_accounts_wire.c
      src/orchestrator/csg_orch_mcp.c
      src/orchestrator/csg_orch_connectrpc.c
      src/orchestrator/csg_orch_ls_batch1.c
      src/orchestrator/csg_orchestrator.c
      src/orchestrator/csg_orchestrator_proto.c
      src/orchestrator/csg_orch_adapter_bridge.c
      src/firejail/csg_firejail.c
      src/core/csg_hook_bus.c
      src/core/csg_hook_plugins.c
      src/net/csg_socket.c
      src/net/csg_transport.c
      src/net/csg_knwp2.c
      src/net/csg_knwp2_blob.c
      src/net/csg_http_client.c
      src/net/csg_tls_h2_dialer.c
      src/net/csg_wisp_mux.c
      src/accounts/csg_accounts.c
      src/providers/csg_provider_table.c
      src/providers/csg_harness.c
      src/providers/csg_request_builder.c
      src/providers/csg_cred_store.c
      src/infra/csg_device_trust.c
      src/adapter/csg_tool_adapter.c
      src/sync/csg_sync.c
    )
    target_include_directories(csg_test_orch_daemon PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src ${CSG_SQLITE3_INCLUDE_DIR})
    target_compile_options(csg_test_orch_daemon PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_orch_daemon PRIVATE ${CSG_SQLITE3_LIB} ${CMAKE_DL_LIBS} m pthread)
    add_test(NAME csg_test_orch_daemon COMMAND csg_test_orch_daemon WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/core/csg_hook_bus.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/core/test_hook_bus.c")
    add_executable(csg_test_hook_bus
      src/core/test_hook_bus.c
      src/core/csg_hook_bus.c
    )
    target_include_directories(csg_test_hook_bus PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_hook_bus PRIVATE -UNDEBUG)
    add_test(NAME csg_test_hook_bus COMMAND csg_test_hook_bus WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/core/csg_hook_plugins.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/core/test_hook_plugins.c")
    add_executable(csg_test_hook_plugins
      src/core/test_hook_plugins.c
      src/core/csg_hook_plugins.c
      src/core/csg_hook_bus.c
    )
    target_include_directories(csg_test_hook_plugins PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_hook_plugins PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_hook_plugins PRIVATE ${CMAKE_DL_LIBS})
    add_test(NAME csg_test_hook_plugins COMMAND csg_test_hook_plugins WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/csg_wisp_mux.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/test_wisp_mux.c")
    add_executable(csg_test_wisp_mux
      src/net/test_wisp_mux.c
      src/net/csg_wisp_mux.c
    )
    target_include_directories(csg_test_wisp_mux PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_wisp_mux PRIVATE -UNDEBUG)
    add_test(NAME csg_test_wisp_mux COMMAND csg_test_wisp_mux WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/csg_tls_h2_dialer.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/test_tls_h2_dialer.c")
    add_executable(csg_test_tls_h2_dialer
      src/net/test_tls_h2_dialer.c
      src/net/csg_tls_h2_dialer.c
      src/providers/csg_provider_table.c
    )
    target_include_directories(csg_test_tls_h2_dialer PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_tls_h2_dialer PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_tls_h2_dialer PRIVATE ${CMAKE_DL_LIBS})
    add_test(NAME csg_test_tls_h2_dialer COMMAND csg_test_tls_h2_dialer WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/csg_http_client.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/net/test_http_client.c")
    add_executable(csg_test_http_client
      src/net/test_http_client.c
      src/net/csg_http_client.c
      src/net/csg_tls_h2_dialer.c
    )
    target_include_directories(csg_test_http_client PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_http_client PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_http_client PRIVATE ${CMAKE_DL_LIBS} pthread)
    add_test(NAME csg_test_http_client COMMAND csg_test_http_client WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/csg_orch_accounts_wire.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/test_orch_accounts_wire.c")
    add_executable(csg_test_orch_accounts_wire
      src/orchestrator/test_orch_accounts_wire.c
      src/orchestrator/csg_orch_accounts_wire.c
      src/orchestrator/csg_orch_ls_batch1.c
      src/accounts/csg_accounts.c
    )
    target_include_directories(csg_test_orch_accounts_wire PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_orch_accounts_wire PRIVATE -UNDEBUG)
    add_test(NAME csg_test_orch_accounts_wire COMMAND csg_test_orch_accounts_wire WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/csg_ide_sync_hub.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/sync/test_ide_sync_hub.c")
    add_executable(csg_test_ide_sync_hub
      src/sync/test_ide_sync_hub.c
      src/sync/csg_ide_sync_hub.c
      src/sync/csg_sync.c
    )
    target_include_directories(csg_test_ide_sync_hub PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_ide_sync_hub PRIVATE -UNDEBUG)
    add_test(NAME csg_test_ide_sync_hub COMMAND csg_test_ide_sync_hub WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/csg_ide_byok_adapter.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/providers/test_ide_byok_adapter.c")
    add_executable(csg_test_ide_byok_adapter
      src/providers/test_ide_byok_adapter.c
      src/providers/csg_ide_byok_adapter.c
      src/core/csg_hook_bus.c
    )
    target_include_directories(csg_test_ide_byok_adapter PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_ide_byok_adapter PRIVATE -UNDEBUG)
    add_test(NAME csg_test_ide_byok_adapter COMMAND csg_test_ide_byok_adapter WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_providers AND UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/test_orch_connectrpc.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/orchestrator/csg_orch_connectrpc.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/uikit/accounts/csg_uikit_accounts_rpc.c")
    add_executable(csg_test_orch_connectrpc
      src/orchestrator/test_orch_connectrpc.c
      src/orchestrator/csg_orch_connectrpc.c
      src/orchestrator/csg_orch_ls_batch1.c
      src/orchestrator/csg_orchestrator.c
      src/orchestrator/csg_orchestrator_proto.c
      src/orchestrator/csg_orch_adapter_bridge.c
      src/net/csg_socket.c
      src/net/csg_transport.c
      src/sync/csg_sync.c
      src/uikit/accounts/csg_uikit_accounts_rpc.c
    )
    target_include_directories(csg_test_orch_connectrpc PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_options(csg_test_orch_connectrpc PRIVATE -UNDEBUG -Wno-format-truncation)
    target_link_libraries(csg_test_orch_connectrpc PRIVATE csg_providers m pthread)
    add_test(NAME csg_test_orch_connectrpc COMMAND csg_test_orch_connectrpc WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/csg_js2wasm_bridge.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/test_js2wasm_bridge.c")
    add_executable(csg_test_js2wasm_bridge
      src/web/csg_js2wasm_bridge.c
      src/web/test_js2wasm_bridge.c
    )
    target_compile_options(csg_test_js2wasm_bridge PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_js2wasm_bridge PRIVATE csg_web)
    add_test(NAME csg_test_js2wasm_bridge COMMAND csg_test_js2wasm_bridge WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  set(CSG_JS2WASM_RUNNER_LIB "/home/dev/src/powermouse/rust/js2wasm_runner/target/release/libjs2wasm_runner.a")
  if(UNIX AND NOT APPLE AND
     EXISTS "${CSG_JS2WASM_RUNNER_LIB}" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/csg_js2wasm_bridge.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/test_js2wasm_runner_live.c")
    add_executable(csg_test_js2wasm_runner_live
      src/web/csg_js2wasm_bridge.c
      src/web/test_js2wasm_runner_live.c
    )
    target_compile_definitions(csg_test_js2wasm_runner_live PRIVATE CSG_HAVE_JS2WASM_RUNNER=1)
    target_compile_options(csg_test_js2wasm_runner_live PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_js2wasm_runner_live PRIVATE
      csg_web
      "${CSG_JS2WASM_RUNNER_LIB}"
      dl
      m
      pthread
    )
    add_test(NAME csg_test_js2wasm_runner_live COMMAND csg_test_js2wasm_runner_live WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/csg_js2wasm_bridge.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/csg_js2wasm_chat_host.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/web/test_js2wasm_chat_host.c")
    add_executable(csg_test_js2wasm_chat_host
      src/web/csg_js2wasm_bridge.c
      src/web/csg_js2wasm_chat_host.c
      src/web/test_js2wasm_chat_host.c
    )
    target_compile_options(csg_test_js2wasm_chat_host PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_js2wasm_chat_host PRIVATE csg_web)
    if(UNIX AND NOT APPLE AND EXISTS "${CSG_JS2WASM_RUNNER_LIB}")
      target_compile_definitions(csg_test_js2wasm_chat_host PRIVATE CSG_HAVE_JS2WASM_RUNNER=1)
      target_link_libraries(csg_test_js2wasm_chat_host PRIVATE
        "${CSG_JS2WASM_RUNNER_LIB}"
        dl
        m
        pthread
      )
    endif()
    add_test(NAME csg_test_js2wasm_chat_host COMMAND csg_test_js2wasm_chat_host WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(TARGET csg_firejail AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/firejail/test_firejail.c")
    add_executable(csg_test_firejail src/firejail/test_firejail.c)
    target_compile_options(csg_test_firejail PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_firejail PRIVATE csg_firejail)
    add_test(NAME csg_test_firejail COMMAND csg_test_firejail WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    set_tests_properties(csg_test_firejail PROPERTIES TIMEOUT 15)
  endif()

  if(TARGET csg_kernel AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/firejail/test_adversarial_firejail.c")
    add_executable(csg_test_adversarial_firejail src/firejail/test_adversarial_firejail.c)
    target_compile_options(csg_test_adversarial_firejail PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_adversarial_firejail PRIVATE csg_kernel)
    add_test(NAME csg_test_adversarial_firejail COMMAND csg_test_adversarial_firejail WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    set_tests_properties(csg_test_adversarial_firejail PROPERTIES TIMEOUT 15)
  endif()

  if(TARGET csg_dusk)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/dusk/test_dusk_vfs.c")
      add_executable(csg_test_dusk_vfs src/dusk/test_dusk_vfs.c)
      target_compile_options(csg_test_dusk_vfs PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_dusk_vfs PRIVATE csg_dusk)
      add_test(NAME csg_test_dusk_vfs COMMAND csg_test_dusk_vfs WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
      set_tests_properties(csg_test_dusk_vfs PROPERTIES TIMEOUT 15)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/dusk/test_bash.c")
      add_executable(csg_test_bash src/dusk/test_bash.c)
      target_compile_options(csg_test_bash PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_bash PRIVATE csg_dusk)
      add_test(NAME csg_test_bash COMMAND csg_test_bash WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
      set_tests_properties(csg_test_bash PROPERTIES TIMEOUT 15)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/dusk/test_adversarial_bash.c")
      add_executable(csg_test_adversarial_bash src/dusk/test_adversarial_bash.c)
      target_compile_options(csg_test_adversarial_bash PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_adversarial_bash PRIVATE csg_dusk)
      add_test(NAME csg_test_adversarial_bash COMMAND csg_test_adversarial_bash WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
      set_tests_properties(csg_test_adversarial_bash PROPERTIES TIMEOUT 15)
    endif()
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/dusk/test_coreutils.c")
      add_executable(csg_test_coreutils src/dusk/test_coreutils.c)
      target_compile_options(csg_test_coreutils PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_coreutils PRIVATE csg_dusk)
      add_test(NAME csg_test_coreutils COMMAND csg_test_coreutils WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
      set_tests_properties(csg_test_coreutils PROPERTIES TIMEOUT 15)
    endif()
  endif()

  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/hot/csg_hot_diff.c")
    add_library(csg_hot STATIC
      src/hot/csg_hot_diff.c
      src/hot/csg_hot_markdown.c
      src/hot/csg_hot_ansi.c
      src/hot/csg_hot_fuzzy.c
    )
    target_include_directories(csg_hot PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/src)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/hot/test_hot.c")
      add_executable(csg_test_hot src/hot/test_hot.c)
      target_compile_options(csg_test_hot PRIVATE -UNDEBUG)
      target_link_libraries(csg_test_hot PRIVATE csg_hot)
      add_test(NAME csg_test_hot COMMAND csg_test_hot WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
    endif()
  endif()

  if(TARGET csg_asm AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/asm/test_asm_kernels.c")
    add_executable(csg_test_asm_kernels src/asm/test_asm_kernels.c)
    target_compile_options(csg_test_asm_kernels PRIVATE -UNDEBUG)
    target_link_libraries(csg_test_asm_kernels PRIVATE csg_asm)
    add_test(NAME csg_test_asm_kernels COMMAND csg_test_asm_kernels WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()

  if(UNIX AND EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/daemon/darkmatter_daemon.c" AND
     EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/src/daemon/test_darkmatter_daemon.c")
    add_executable(csg_test_darkmatter_daemon
      src/daemon/darkmatter_daemon.c
      src/daemon/darkmatter_ipc.c
      src/daemon/test_darkmatter_daemon.c
    )
    target_include_directories(csg_test_darkmatter_daemon PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)
    target_compile_definitions(csg_test_darkmatter_daemon PRIVATE DM_NO_MAIN)
    target_compile_options(csg_test_darkmatter_daemon PRIVATE -UNDEBUG)
    add_test(NAME csg_test_darkmatter_daemon COMMAND csg_test_darkmatter_daemon WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
  endif()
endif()
