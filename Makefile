BUILD_DIR ?= build
CMAKE_FLAGS ?=
ZIG ?= zig
WASM_OUT ?= dist/web/cantseegravity.wasm
COMPOSER_WASM_OUT ?= web/ui/composer/csg_composer_snow.wasm
HOT_WASM_OUT ?= dist/web/csg_hot.wasm
DUSK_WASM_OUT ?= dist/web/csg_dusk.wasm

DUSK_WASM_SOURCES := \
	src/firejail/csg_firejail.c \
	src/firejail/csg_sandbox_backend.c \
	src/dusk/csg_dusk_vfs.c \
	src/dusk/csg_bash_lex.c \
	src/dusk/csg_bash_parse.c \
	src/dusk/csg_bash_eval.c \
	src/dusk/csg_coreutils.c \
	src/dusk/csg_git_vfs.c \
	src/dusk/csg_dusk_wasm.c

DUSK_WASM_EXPORTS := \
	-Wl,--export=csg_dusk_wasm_version \
	-Wl,--export=csg_dusk_in_ptr \
	-Wl,--export=csg_dusk_in_cap \
	-Wl,--export=csg_dusk_out_ptr \
	-Wl,--export=csg_dusk_out_cap \
	-Wl,--export=csg_dusk_out_len \
	-Wl,--export=csg_dusk_err_ptr \
	-Wl,--export=csg_dusk_err_cap \
	-Wl,--export=csg_dusk_err_len \
	-Wl,--export=csg_dusk_last_exit_code \
	-Wl,--export=csg_dusk_wasm_alloc \
	-Wl,--export=csg_dusk_wasm_free \
	-Wl,--export=csg_dusk_vfs_init \
	-Wl,--export=csg_dusk_vfs_mkdir_p \
	-Wl,--export=csg_dusk_vfs_write \
	-Wl,--export=csg_dusk_vfs_read \
	-Wl,--export=csg_dusk_vfs_stat \
	-Wl,--export=csg_dusk_vfs_readdir \
	-Wl,--export=csg_dusk_vfs_unlink \
	-Wl,--export=csg_dusk_vfs_rm_rf \
	-Wl,--export=csg_dusk_vfs_export \
	-Wl,--export=csg_dusk_vfs_import \
	-Wl,--export=csg_dusk_get_cwd \
	-Wl,--export=csg_dusk_set_cwd \
	-Wl,--export=csg_dusk_exec_line \
	-Wl,--export=csg_dusk_sandbox_check_path \
	-Wl,--export=csg_dusk_sandbox_reset_policy \
	-Wl,--export=csg_dusk_sandbox_load_profile

HOT_WASM_SOURCES := \
	src/hot/csg_hot_diff.c \
	src/hot/csg_hot_markdown.c \
	src/hot/csg_hot_ansi.c \
	src/hot/csg_hot_fuzzy.c \
	src/hot/csg_hot_wasm_entry.c

HOT_WASM_EXPORTS := \
	-Wl,--export=csg_hot_version \
	-Wl,--export=csg_hot_in_ptr \
	-Wl,--export=csg_hot_in_cap \
	-Wl,--export=csg_hot_out_ptr \
	-Wl,--export=csg_hot_out_cap \
	-Wl,--export=csg_hot_diff_lines \
	-Wl,--export=csg_hot_tokenize_line \
	-Wl,--export=csg_hot_render_markdown \
	-Wl,--export=csg_hot_highlight_code \
	-Wl,--export=csg_hot_parse_ansi \
	-Wl,--export=csg_hot_fuzzy_batch

COMPOSER_WASM_SOURCES := \
	src/snow/csg_snow.c \
	src/ui/csg_theme.c \
	src/web/csg_vdom.c \
	src/uikit/composer/csg_uikit_composer.c \
	src/uikit/composer/csg_composer_wasm.c

COMPOSER_WASM_EXPORTS := \
	-Wl,--export=csg_composer_snow_init \
	-Wl,--export=csg_composer_snow_resize \
	-Wl,--export=csg_composer_snow_step \
	-Wl,--export=csg_composer_snow_pack_vertices \
	-Wl,--export=csg_composer_snow_vertices_ptr \
	-Wl,--export=csg_composer_snow_drift_ptr \
	-Wl,--export=csg_composer_snow_corner_profile_ptr \
	-Wl,--export=csg_composer_snow_drift_bins \
	-Wl,--export=csg_composer_snow_puff \
	-Wl,--export=csg_composer_snow_pack_puffs \
	-Wl,--export=csg_composer_snow_puffs_ptr \
	-Wl,--export=csg_composer_snow_set_theme \
	-Wl,--export=csg_composer_snow_set_enabled \
	-Wl,--export=csg_composer_snow_set_idle \
	-Wl,--export=csg_composer_snow_set_hat \
	-Wl,--export=csg_composer_snow_hat_enabled \
	-Wl,--export=csg_composer_snow_is_enabled \
	-Wl,--export=csg_composer_descriptor_node_count \
	-Wl,--export=csg_composer_show_scope_header

WASM_SOURCES := \
	src/ide/csg_arena.c \
	src/ide/csg_family_icons.c \
	src/ide/csg_geometry.c \
	src/ide/csg_ide.c \
	src/ide/csg_multimonitor.c \
	src/ui/csg_theme.c \
	src/ui/csg_settings.c \
	src/render/csg_render.c \
	src/render/csg_painter.c \
	src/render/csg_krunk_frontend.c \
	src/snow/csg_snow.c \
	src/sync/csg_sync.c \
	src/net/csg_socket.c \
	src/net/csg_transport.c \
	src/web/csg_vdom.c \
	src/web/csg_app_ui.c \
	src/web/csg_ports_registry.c \
	src/web/csg_remote_surface.c \
	src/uikit/remote/csg_uikit_remote.c \
	src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c \
	src/uikit/ports/mods-port/csg_mods_port.c \
	src/uikit/ports/ctx-app/csg_uikit_ctx_app.c \
	src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c \
	src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c \
	src/uikit/ports/ctx-files/csg_uikit_ctx_files.c \
	src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c \
	src/uikit/ports/sidebar-port/csg_sidebar_port.c \
	src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c \
	src/uikit/ports/hmr/csg_uikit_hmr.c \
	src/uikit/composer/csg_uikit_composer.c \
	src/uikit/menus/csg_uikit_menus.c \
	src/uikit/dialogs/csg_uikit_dialogs.c \
	src/uikit/settings/csg_uikit_settings.c \
	src/uikit/accounts/csg_uikit_accounts.c \
	src/uikit/agents/csg_uikit_agents.c \
	src/uikit/chat/csg_uikit_chat.c \
	src/uikit/chat/csg_uikit_status_expand.c \
	src/uikit/terminal/csg_uikit_terminal.c \
	src/uikit/terminal/csg_uikit_term_view.c \
	src/uikit/sidebar/csg_uikit_sidebar.c \
	src/uikit/header/csg_uikit_header.c \
	src/uikit/footer/csg_uikit_footer.c \
	src/uikit/modelpop/csg_uikit_modelpop.c \
	src/uikit/firejail/csg_uikit_firejail.c \
	src/uikit/automations/csg_uikit_automations.c \
	src/uikit/chrome/csg_uikit_chrome.c \
	src/uikit/mcp/csg_uikit_marketplace.c \
	src/uikit/mcp/csg_uikit_mcp.c \
	src/uikit/mcp/csg_uikit_mcp_hub.c \
	src/uikit/browser/csg_uikit_browser.c \
	src/uikit/orchestrator/csg_uikit_swarm_panel.c \
	src/uikit/editor/csg_uikit_editor.c \
	src/uikit/overview/csg_uikit_overview.c \
	src/uikit/hotbox/csg_uikit_hotbox.c \
	src/uikit/qr/csg_uikit_qr.c \
	src/uikit/voice/csg_uikit_voice.c \
	src/qr/csg_qr_core.c \
	src/web/csg_wasm_entry.c

WASM_EXPORTS := \
	-Wl,--export=csg_wasm_init \
	-Wl,--export=csg_wasm_tick \
	-Wl,--export=csg_wasm_dispatch_event \
	-Wl,--export=csg_wasm_patch_ptr \
	-Wl,--export=csg_wasm_patch_len \
	-Wl,--export=csg_wasm_scratch_ptr \
	-Wl,--export=csg_wasm_scratch_cap \
	-Wl,--export=csg_wasm_net_connect \
	-Wl,--export=csg_wasm_net_rx \
	-Wl,--export=csg_wasm_net_tx_poll \
	-Wl,--export=csg_wasm_alloc_count \
	-Wl,--export=csg_wasm_active_panel \
	-Wl,--export=csg_wasm_dom_node_count \
	-Wl,--export=csg_wasm_idle_ticks \
	-Wl,--export=csg_wasm_hmr_snapshot \
	-Wl,--export=csg_wasm_hmr_rehydrate \
	-Wl,--export=csg_wasm_hmr_remount_surface \
	-Wl,--export=csg_wasm_registered_port_count \
	-Wl,--export=csg_wasm_mount_port \
	-Wl,--export=csg_wasm_mount_surface_slot \
	-Wl,--export=csg_wasm_slot_patch_ptr \
	-Wl,--export=csg_wasm_slot_patch_len \
	-Wl,--export=csg_wasm_qr_encode \
	-Wl,--export=csg_wasm_qr_modules_ptr \
	-Wl,--export=csg_wasm_qr_version \
	-Wl,--export=csg_wasm_qr_mask \
	-Wl,--export=csg_wasm_qr_has_mark \
	-Wl,--export=csg_wasm_qr_hole_size

.PHONY: all build release wasm wasm-dusk dev test test-wasm test-hmr lint clean parity mobile-host mobile-android mobile-ios

all: build wasm

build:
	cmake -S . -B $(BUILD_DIR) -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo $(CMAKE_FLAGS)
	cmake --build $(BUILD_DIR)

release:
	cmake -S . -B cmake-build-release -G Ninja -DCMAKE_BUILD_TYPE=Release $(CMAKE_FLAGS)
	cmake --build cmake-build-release

nightly:
	bash scripts/build_nightly_artifacts.sh

publish-nightly:
	bash scripts/build_nightly_artifacts.sh --publish

mobile-host:
	bash scripts/build_mobile_c.sh host

mobile-android:
	bash scripts/build_mobile_c.sh android

mobile-ios:
	bash scripts/build_mobile_c.sh ios

wasm-dusk:
	mkdir -p dist/web $(BUILD_DIR)/zig-cache/local $(BUILD_DIR)/zig-cache/global
	ZIG_LOCAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/local \
	ZIG_GLOBAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/global \
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -std=c11 -O3 -Wl,--strip-all -Wl,--strip-debug -Wall -Wextra -Werror -Wpedantic \
		-DCSG_WASM=1 -Isrc $(DUSK_WASM_EXPORTS) \
		-o $(DUSK_WASM_OUT) $(DUSK_WASM_SOURCES)
	if command -v wasm-strip >/dev/null 2>&1; then wasm-strip $(DUSK_WASM_OUT); fi

wasm:
	mkdir -p dist/web web/ui/composer $(BUILD_DIR)/zig-cache/local $(BUILD_DIR)/zig-cache/global
	ZIG_LOCAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/local \
	ZIG_GLOBAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/global \
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -std=c11 -Os -Wl,--strip-all -Wl,--strip-debug -Wall -Wextra -Werror -Wpedantic \
		-DCSG_WASM=1 -Isrc $(WASM_EXPORTS) \
		-o $(WASM_OUT) $(WASM_SOURCES)
	if command -v wasm-strip >/dev/null 2>&1; then wasm-strip $(WASM_OUT); fi
	ZIG_LOCAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/local \
	ZIG_GLOBAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/global \
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -std=c11 -Os -Wl,--strip-all -Wl,--strip-debug -Wall -Wextra -Werror -Wpedantic \
		-DCSG_WASM=1 -Isrc $(COMPOSER_WASM_EXPORTS) \
		-o $(COMPOSER_WASM_OUT) $(COMPOSER_WASM_SOURCES)
	if command -v wasm-strip >/dev/null 2>&1; then wasm-strip $(COMPOSER_WASM_OUT); fi
	ZIG_LOCAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/local \
	ZIG_GLOBAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/global \
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -std=c11 -O3 -Wl,--strip-all -Wl,--strip-debug -Wall -Wextra -Werror -Wpedantic \
		-DCSG_WASM=1 -Isrc $(HOT_WASM_EXPORTS) \
		-o $(HOT_WASM_OUT) $(HOT_WASM_SOURCES)
	if command -v wasm-strip >/dev/null 2>&1; then wasm-strip $(HOT_WASM_OUT); fi
	cp web/styles.css web/csg_runtime.js dist/web/
	cp web/ui/pwa/sw.js dist/web/sw.js
	if [ -f web/ui/pwa/_headers ]; then cp web/ui/pwa/_headers dist/web/_headers; fi
	if [ -f web/ui/motion/holiday_snow.js ]; then cp web/ui/motion/holiday_snow.js dist/web/; fi
	if [ -f web/ui/accounts/profile_dropdown.js ]; then cp web/ui/accounts/profile_dropdown.js dist/web/; fi
	if [ -f web/ui/accounts/avatar.png ]; then \
		mkdir -p dist/web/ui/accounts; \
		cp web/ui/accounts/avatar.png dist/web/ui/accounts/avatar.png; \
	fi
	if [ -f web/ui/sidebar/sidebar_projects.js ]; then cp web/ui/sidebar/sidebar_projects.js dist/web/; fi
	if [ -f web/ui/menus/menus_runtime.js ]; then \
		mkdir -p dist/web/ui/menus; \
		cp web/ui/menus/menus_runtime.js web/ui/menus/menu_registry.js web/ui/menus/context_menus.js web/ui/menus/menu_icons.js dist/web/ui/menus/; \
		if [ -f web/ui/menus/menus_append.css ]; then cp web/ui/menus/menus_append.css dist/web/ui/menus/; fi; \
	fi
	if [ -f web/ui/ports/ctx-app/ctx_app_menus.js ]; then \
		mkdir -p dist/web/ui/ports/ctx-app; \
		cp web/ui/ports/ctx-app/ctx_app_menus.js dist/web/ui/ports/ctx-app/; \
	fi
	if [ -f web/ui/settings/settings_modal.js ]; then \
		mkdir -p dist/web/ui/settings; \
		cp web/ui/settings/settings_modal.js dist/web/ui/settings/; \
		if [ -f web/ui/settings/settings_data.js ]; then cp web/ui/settings/settings_data.js dist/web/ui/settings/; fi; \
		if [ -f web/ui/settings/theme_presets.js ]; then cp web/ui/settings/theme_presets.js dist/web/ui/settings/; fi; \
		if [ -f web/ui/settings/settings_append.css ]; then cp web/ui/settings/settings_append.css dist/web/ui/settings/; fi; \
	fi
	if [ -f web/ui/shortcuts/shortcuts_dispatcher.js ]; then \
		mkdir -p dist/web/ui/shortcuts; \
		cp web/ui/shortcuts/shortcuts_dispatcher.js dist/web/ui/shortcuts/; \
		if [ -f web/ui/shortcuts/palette.css ]; then cp web/ui/shortcuts/palette.css dist/web/ui/shortcuts/; fi; \
	fi
	if [ -f web/ui/composer/composer_append.css ]; then \
		mkdir -p dist/web/ui/composer; \
		cp web/ui/composer/composer_append.css dist/web/ui/composer/; \
	fi
	if [ -f web/ui/remote/remote_surface.js ]; then \
		mkdir -p dist/web/ui/remote; \
		cp web/ui/remote/remote_surface.js dist/web/ui/remote/; \
	fi
	if [ -f web/ui/brand/pwa_install.js ]; then cp web/ui/brand/pwa_install.js dist/web/; fi
	if [ -f web/ui/pwa/manifest.webmanifest ]; then \
		rm -rf dist/web/brand/icons dist/web/brand/manifest.webmanifest; \
		mkdir -p dist/web/pwa/icons; \
		cp web/ui/pwa/manifest.webmanifest dist/web/manifest.webmanifest; \
		cp web/ui/pwa/manifest.webmanifest dist/web/pwa/manifest.webmanifest; \
		if [ -f web/ui/pwa/pwa_install.js ]; then cp web/ui/pwa/pwa_install.js dist/web/pwa/; fi; \
		if [ -f web/ui/pwa/pwa_install.css ]; then cp web/ui/pwa/pwa_install.css dist/web/pwa/; fi; \
		if [ -d web/ui/pwa/icons ]; then cp -r web/ui/pwa/icons/. dist/web/pwa/icons/; fi; \
		if [ -f web/ui/pwa/icons/favicon.ico ]; then cp web/ui/pwa/icons/favicon.ico dist/web/favicon.ico; fi; \
		if [ -f web/ui/pwa/icons/apple-touch-icon.png ]; then cp web/ui/pwa/icons/apple-touch-icon.png dist/web/apple-touch-icon.png; fi; \
	elif [ -f web/ui/brand/manifest.webmanifest ]; then \
		mkdir -p dist/web/brand/icons; \
		cp web/ui/brand/manifest.webmanifest dist/web/manifest.webmanifest; \
		cp web/ui/brand/manifest.webmanifest dist/web/brand/manifest.webmanifest; \
		if [ -d web/ui/brand/icons ]; then cp -r web/ui/brand/icons/. dist/web/brand/icons/; fi; \
		if [ -f web/ui/brand/icons/icon.ico ]; then cp web/ui/brand/icons/icon.ico dist/web/favicon.ico; fi; \
		if [ -f web/ui/brand/icons/apple-touch-icon.png ]; then cp web/ui/brand/icons/apple-touch-icon.png dist/web/apple-touch-icon.png; fi; \
	fi
	if [ -f web/ui/brand/brand-sprite.svg ]; then \
		mkdir -p dist/web/brand; \
		cp web/ui/brand/brand-sprite*.svg dist/web/brand/; \
	fi
	if [ -d web/ui/brand/svg ]; then \
		mkdir -p dist/web/brand/svg; \
		cp -r web/ui/brand/svg/. dist/web/brand/svg/; \
	fi
	if [ -d web/ui/brand/icons ]; then \
		mkdir -p dist/web/brand/icons; \
		cp -r web/ui/brand/icons/. dist/web/brand/icons/; \
		if [ -f web/ui/brand/icons/icon.ico ]; then \
			cp web/ui/brand/icons/icon.ico dist/web/favicon.ico; \
			if [ -d dist/web/pwa/icons ]; then cp web/ui/brand/icons/icon.ico dist/web/pwa/icons/favicon.ico; fi; \
		fi; \
		if [ -f web/ui/brand/icons/apple-touch-icon.png ]; then \
			cp web/ui/brand/icons/apple-touch-icon.png dist/web/apple-touch-icon.png; \
		fi; \
	fi
	if [ -f web/ui/shell/build_shell.mjs ] && [ -f web/ui/assets/manifest.json ]; then \
		node web/ui/shell/build_shell.mjs >/dev/null; \
	fi
	if [ -f web/ui/shell/index.html ] && [ -f web/ui/shell/shell_hydrate.js ] && [ -d web/ui/assets ]; then \
		cp web/ui/shell/index.html web/ui/shell/shell_append.css web/ui/shell/sash_parity.css web/ui/shell/shell_hydrate.js dist/web/; \
		if [ -d src/uikit/shell/static/css ]; then mkdir -p dist/web/css && cp -r src/uikit/shell/static/css/. dist/web/css/; fi; \
	elif [ -f src/uikit/shell/static/index.html ] && [ -d web/ui/assets ]; then \
		cp -r src/uikit/shell/static/. dist/web/; \
	else \
		cp web/index.html dist/web/; \
	fi
	if [ -d web/ui/assets ]; then \
		rm -rf dist/web/assets && mkdir -p dist/web/assets; \
		cp -r web/ui/assets/css web/ui/assets/fonts web/ui/assets/icons web/ui/assets/sprite*.svg web/ui/assets/manifest.json web/ui/assets/delivery.mjs dist/web/assets/; \
		if [ -f web/ui/assets/qr_render.mjs ]; then cp web/ui/assets/qr_render*.mjs dist/web/assets/; fi; \
		if [ -d web/ui/assets/images ]; then cp -r web/ui/assets/images dist/web/assets/; fi; \
		if [ -d web/ui/assets/i18n ]; then cp -r web/ui/assets/i18n dist/web/assets/; fi; \
		if [ -d web/ui/assets/plugins ]; then cp -r web/ui/assets/plugins dist/web/assets/; fi; \
	fi
	for stomp_dir in /home/dev/src/powermouse/dist "$(HOME)/src/powermouse/dist"; do \
		if [ -d "$$stomp_dir" ]; then \
			mkdir -p dist/web/stomp; \
			for f in controller.mjs holywisp.mjs serviceWorker.js rewriteWorker.js siteFrame.js core.wasm codec.wasm brotliDec.wasm; do \
				if [ -f "$$stomp_dir/$$f" ]; then cp "$$stomp_dir/$$f" dist/web/stomp/; fi; \
			done; \
			break; \
		fi; \
	done
	node scripts/stage_ui_modules.mjs dist/web
	if [ -f web/ui/menus/overlay_coordinator.js ]; then \
		mkdir -p dist/web/ui/menus; \
		cp web/ui/menus/overlay_coordinator.js dist/web/ui/menus/; \
	fi
	mkdir -p dist/web/ui/mcp
	for f in plugins_runtime.js mcp_connectors_catalog.js mcp_hub_engine.js mcp_hub_view.js mcp_hub.css; do \
		if [ -f "web/ui/mcp/$$f" ]; then cp "web/ui/mcp/$$f" "dist/web/ui/mcp/$$f"; fi; \
	done
	if [ -f web/ui/sync/darkmatter_realtime_client.js ]; then \
		mkdir -p dist/web/ui/sync; \
		cp web/ui/sync/darkmatter_realtime_client.js dist/web/ui/sync/; \
	fi
	mkdir -p dist/web/ui/components
	for f in overview_aux_panel.mjs plugins_automations.mjs settings_dialog.mjs menus_dropdowns.mjs usage_dialogs.mjs sidebar_shell.mjs chat_thread_turns.mjs chat_status_card.mjs composer_box.mjs tabstrip_header.mjs; do \
		if [ -f "web/astro/src/components/$$f" ]; then cp "web/astro/src/components/$$f" "dist/web/ui/components/$$f"; fi; \
	done
	node scripts/sanitize_shipped_css.mjs dist/web
	node scripts/emit_spa_routes.mjs dist/web
	if [ -f web/astro/ssr_server.mjs ] && [ -f web/astro/src/lib/ssr_state.mjs ]; then \
		mkdir -p dist/server/src/lib dist/server/src/components; \
		cp web/astro/ssr_server.mjs dist/server/entry.mjs; \
		cp web/astro/src/lib/ssr_state.mjs dist/server/src/lib/ssr_state.mjs; \
		if [ -f web/astro/src/lib/ssr_chat_bridge.mjs ]; then cp web/astro/src/lib/ssr_chat_bridge.mjs dist/server/src/lib/ssr_chat_bridge.mjs; fi; \
		if [ -f web/astro/src/lib/ag_wrapper_helpers.mjs ]; then cp web/astro/src/lib/ag_wrapper_helpers.mjs dist/server/src/lib/ag_wrapper_helpers.mjs; fi; \
		if [ -f web/ui/tabs/tab_prewarm.mjs ]; then cp web/ui/tabs/tab_prewarm.mjs dist/server/src/lib/tab_prewarm.mjs; fi; \
		for f in web/astro/src/components/*.mjs; do \
			case "$$f" in */test_*) continue ;; esac; \
			cp "$$f" dist/server/src/components/; \
		done; \
		cp dist/web/index.html dist/server/src/lib/shell.html; \
		if [ -f web/astro/cantseegravity-ssr.service ]; then cp web/astro/cantseegravity-ssr.service dist/server/cantseegravity-ssr.service; fi; \
	fi
	node scripts/compress_dist_web.mjs dist/web
	node scripts/emit_dist_manifest.mjs dist/web

dev:
	node tools/hmr/dev_server.mjs --port 4173

test-hmr: wasm
	node tools/hmr/test_hmr_headless.mjs

test-wasm-dusk:
	mkdir -p dist/web $(BUILD_DIR)/zig-cache/local $(BUILD_DIR)/zig-cache/global
	ZIG_LOCAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/local \
	ZIG_GLOBAL_CACHE_DIR=$(CURDIR)/$(BUILD_DIR)/zig-cache/global \
	$(ZIG) cc -target wasm32-wasi -mexec-model=reactor -std=c11 -O3 -Wl,--strip-all -Wl,--strip-debug -Wall -Wextra -Werror -Wpedantic \
		-DCSG_WASM=1 -Isrc $(DUSK_WASM_EXPORTS) \
		-o $(DUSK_WASM_OUT) $(DUSK_WASM_SOURCES)
	if command -v wasm-strip >/dev/null 2>&1; then wasm-strip $(DUSK_WASM_OUT); fi

wasm: wasm
	node tests/test_wasm.mjs

test: build test-wasm
	ctest --test-dir $(BUILD_DIR) --output-on-failure
	if [ -f web/ui/menus/verify_menu_glyphs.mjs ]; then node web/ui/menus/verify_menu_glyphs.mjs; fi
	if [ -f web/ui/brand/verify_glyph_hashes.mjs ] && [ -f parity/reverse/bundles/main.js ]; then node web/ui/brand/verify_glyph_hashes.mjs; fi
	if [ -f web/ui/assets/verify_glass_tokens.mjs ]; then node web/ui/assets/verify_glass_tokens.mjs; fi

lint:
	@echo "[lint] checking C11 strict compile and prose hygiene"
	cmake -S . -B $(BUILD_DIR) -G Ninja -DCMAKE_BUILD_TYPE=Debug $(CMAKE_FLAGS)
	cmake --build $(BUILD_DIR)
	@for d in docs src tests tools cmake web; do \
		test -d "$$d" || { echo "[lint] missing required directory: $$d"; exit 1; }; \
	done
	@if grep -rnPiI --exclude-dir=captures --exclude-dir=upstream --exclude-dir=pristine --exclude-dir=woff2 --exclude-dir=i18n --exclude-dir=plugins --exclude-dir=audit --exclude-dir=menu-audit --exclude-dir=pinned-audit --exclude-dir=pinned-watch --exclude=jetbox.css --exclude=imported_chats.json --exclude=generate_parity_checklist.mjs '\x{2014}|\x{2013}|[\x{201C}\x{201D}\x{2018}\x{2019}\x{2026}]|\b(delve|pivotal|crucial|seamless|robust|testament|landscape|leverage|showcase|underscore|tapestry|vibrant|foster|garner|interplay|meticulous|boasts|additionally|ensuring|highlighting|empower|unlock|elevate)\b' docs/ src/ tests/ tools/ cmake/ web/ README.md; then \
		echo "[lint] prose hygiene violation found"; exit 1; \
	fi
	@if [ -d web/ui/assets ]; then \
		if grep -rnPiI --exclude-dir=upstream --exclude-dir=woff2 --exclude='*.json' '\x{2014}|\x{2013}' web/ui/assets/; then \
			echo "[lint] em/en dash found in shipped web/ui/assets/"; exit 1; \
		fi; \
	fi
	@if [ -d dist/web ]; then \
		if grep -rnPiI --exclude-dir=pristine --exclude-dir=upstream --exclude-dir=woff2 --exclude='*.wasm' --exclude='*.json' '\x{2014}|\x{2013}' dist/web/; then \
			echo "[lint] em/en dash found in shipped dist/web/"; exit 1; \
		fi; \
	fi
	@echo "[lint] ok"

parity:
	node tools/dump_parity.mjs
	python3 tools/extract_ls_symbols.py

clean:
	rm -rf $(BUILD_DIR) cmake-build-release dist/
