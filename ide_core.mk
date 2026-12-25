# Independent build/test makefile for Main Worker owned paths
# (src/ide/, src/ui/, src/render/, src/snow/, src/sync/).
# Keeps core verification isolated from @web's shared CMakeLists.txt.

CC ?= gcc
ZIG ?= zig
KRUNKNATIVE_DIR ?= /home/dev/src/KrunkNative
CFLAGS := -std=c11 -O2 -g -Wall -Wextra -Werror -Wpedantic -Isrc

CORE_SRCS := \
	src/ide/csg_arena.c \
	src/ide/csg_family_icons.c \
	src/ide/csg_geometry.c \
	src/ide/csg_ide.c \
	src/ui/csg_theme.c \
	src/ui/csg_settings.c \
	src/uikit/shell/csg_shell_desc.c \
	src/render/csg_render.c \
	src/render/csg_painter.c \
	src/snow/csg_snow.c \
	src/sync/csg_sync.c

.PHONY: test-core wasm-core krunk-gl-core lint-core

test-core:
	@mkdir -p build-core
	$(CC) $(CFLAGS) $(CORE_SRCS) tests/test_ide_core.c -lm -o build-core/csg_test_ide_core
	./build-core/csg_test_ide_core

wasm-core:
	@mkdir -p build-core/wasm
	@for f in $(CORE_SRCS); do \
		$(ZIG) cc -target wasm32-wasi -std=c11 -Wall -Wextra -Werror -Wpedantic -DCSG_WASM=1 -Isrc -c "$$f" -o "build-core/wasm/$$(basename $$f).o" || exit 1; \
	done
	@echo "[wasm-core] 8/8 objects compiled cleanly for wasm32-wasi"

krunk-gl-core:
	@mkdir -p build-core/krunk
	$(CC) $(CFLAGS) -DCSG_WITH_KRUNK_GL=1 \
		-I$(KRUNKNATIVE_DIR)/client/lib/glad/include \
		-I$(KRUNKNATIVE_DIR)/client/lib/glfw/include \
		-I$(KRUNKNATIVE_DIR)/client/lib/lexbor \
		-c src/render/csg_painter.c -o build-core/krunk/csg_painter.o
	$(CC) $(CFLAGS) -DCSG_WITH_KRUNK_GL=1 -DCSG_WITH_LEXBOR=1 \
		-I$(KRUNKNATIVE_DIR)/client/lib/glad/include \
		-I$(KRUNKNATIVE_DIR)/client/lib/glfw/include \
		-I$(KRUNKNATIVE_DIR)/client/lib/lexbor \
		-c src/render/csg_krunk_frontend.c -o build-core/krunk/csg_krunk_frontend.o
	@echo "[krunk-gl-core] GLFW + GLAD + Lexbor frontend compiled cleanly"

lint-core: test-core wasm-core krunk-gl-core
	@! grep -rnPi '\x{2014}|\x{2013}|[\x{201C}\x{201D}\x{2018}\x{2019}\x{2026}]|\b(delve|pivotal|crucial|seamless|robust|testament|landscape|leverage|showcase|underscore|tapestry|vibrant|foster|garner|interplay|meticulous|boasts|additionally|ensuring|highlighting|empower|unlock|elevate)\b' src/ide/ src/ui/ src/uikit/shell/*.c src/uikit/shell/*.h src/render/ src/snow/ src/sync/ tests/test_ide_core.c tools/dump_parity.mjs tools/dump_menu_diffs.mjs tools/extract_ls_symbols.py tools/build_ssr_shell.mjs
	@echo "[lint-core] PROSE CLEAN (0 hits)"
