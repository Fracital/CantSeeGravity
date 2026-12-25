# Application, Tray, Logo Chevron, and Top-Level Menu Parity Table

Surface ID: `12` (`CSG_SURF_ID_CTX_APP`, reserved events `2300..2399`).
C surface: `src/uikit/ports/ctx-app/csg_uikit_ctx_app.c` (86 VDOM nodes, 18 tokens, 65 event bindings, 0 heap allocs, 0 idle timers).
JS twin: `web/ui/ports/ctx-app/ctx_app_menus.js` (1:1 mirror, `window.CsgCtxAppMenus`, `installCtxAppMenus()`).

## Gap Closure vs `@ui-menus` #419 Baseline

Diffed against `src/uikit/menus/csg_uikit_context_menus.c` and `web/ui/menus/context_menus.js`:
- Separated `app_logo_menu` (`EIe()` at `parity/reverse/bundles/main.js:23555-23560`) with real `File` (`app_logo_file_submenu`) and `Zoom` (`app_logo_zoom_submenu`) submenus, `Version 1.24.0`, and `Check for Updates`.
- Added `title_menu_bar` (`Che()` at `parity/reverse/bundles/main.js:21165-21170`) with `Antigravity`, `Workspace` (including `Stop SSH Server...` and `Switch to This Computer`), `View`, and `Window` menus.
- Replaced non-reference synthetic IPC names (`ipc:window.new`, `ipc:hub-zoom-in`, `ipc:dialog.open_folder`) with exact `preload.js` / `ipcHandlers.js` channels (`window:zoom-in`, `window:zoom-out`, `window:reset-zoom`, `window:toggle-devtools`, `window:minimize`, `window:maximize`, `window:close`, `updater:check-for-updates`, `updater:quit-and-install`, `app:relaunch`, `shell:open-external`, `dialog:open-workspace`).
- Added missing Electron menu items: `Paste and Match Style`, `Delete`, hidden `hub-zoom-in-equal` (`CmdOrCtrl+=` with `acceleratorWorksWhenHidden`), `Toggle Full Screen`, `Restart to Update`, `Relaunch`, `Dock: New Window`, and the P0-2 Computer-Use Tray Section (`Stop all desktop agents`, `Review in Hub`, `Deny & Stop`).

## Full Menu and Action Table (13 Menus, 72 Items, 59 Dispatched Actions, 0 No-Ops)

| Menu | Item ID | Label | Shortcut | Reference Anchor | C File:Line | JS File:Line | Fired Action / Channel |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `app_logo_menu` | `logo_file` | File | - | `parity/reverse/bundles/main.js:23557` | `csg_uikit_ctx_app.c:56` | `ctx_app_menus.js:103` | `menu:open-submenu` (app_logo_file_submenu) [PASS] |
| `app_logo_menu` | `logo_zoom` | Zoom | - | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:63` | `ctx_app_menus.js:104` | `menu:open-submenu` (app_logo_zoom_submenu) [PASS] |
| `app_logo_menu` | `logo_sep_1` | (separator) | - | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:70` | `ctx_app_menus.js:105` | (non-interactive separator) |
| `app_logo_menu` | `logo_version` | Version 1.24.0 | - | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:77` | `ctx_app_menus.js:106` | (non-interactive header) |
| `app_logo_menu` | `logo_check_updates` | Check for Updates | - | `parity/reverse/bundles/main.js:23560` | `csg_uikit_ctx_app.c:84` | `ctx_app_menus.js:107` | `updater:check-for-updates` (manual=true) [PASS] |
| `app_logo_file_submenu` | `logo_file_new_convo` | New Conversation | CmdOrCtrl+N | `parity/reverse/bundles/main.js:23557` | `csg_uikit_ctx_app.c:95` | `ctx_app_menus.js:123` | `command:openNewConversation` [PASS] |
| `app_logo_file_submenu` | `logo_file_create_project` | Create Project | - | `parity/reverse/bundles/main.js:23558` | `csg_uikit_ctx_app.c:102` | `ctx_app_menus.js:124` | `dialog:open-workspace` (create=true) [PASS] |
| `app_logo_file_submenu` | `logo_file_cmd_palette` | Open Command Palette | CmdOrCtrl+Shift+P | `parity/reverse/bundles/main.js:23558` | `csg_uikit_ctx_app.c:109` | `ctx_app_menus.js:125` | `command:openCommandPaletteWithPrefix` [PASS] |
| `app_logo_zoom_submenu` | `logo_zoom_in` | Zoom In | CmdOrCtrl+Plus | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:120` | `ctx_app_menus.js:141` | `window:zoom-in` (step=0.5) [PASS] |
| `app_logo_zoom_submenu` | `logo_zoom_out` | Zoom Out | CmdOrCtrl+- | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:127` | `ctx_app_menus.js:142` | `window:zoom-out` (step=-0.5) [PASS] |
| `app_logo_zoom_submenu` | `logo_zoom_reset` | Reset Zoom | CmdOrCtrl+0 | `parity/reverse/bundles/main.js:23559` | `csg_uikit_ctx_app.c:134` | `ctx_app_menus.js:143` | `window:reset-zoom` (level=0) [PASS] |
| `title_menu_bar` | `tmb_app` | Antigravity | - | `parity/reverse/bundles/main.js:21170` | `csg_uikit_ctx_app.c:145` | `ctx_app_menus.js:159` | `menu:open-submenu` (app_menu_antigravity) [PASS] |
| `title_menu_bar` | `tmb_workspace` | Workspace | - | `parity/reverse/bundles/main.js:21170` | `csg_uikit_ctx_app.c:152` | `ctx_app_menus.js:160` | `menu:open-submenu` (app_menu_workspace) [PASS] |
| `title_menu_bar` | `tmb_view` | View | - | `parity/reverse/bundles/main.js:21170` | `csg_uikit_ctx_app.c:159` | `ctx_app_menus.js:161` | `menu:open-submenu` (app_menu_view) [PASS] |
| `title_menu_bar` | `tmb_window` | Window | - | `parity/reverse/bundles/main.js:21170` | `csg_uikit_ctx_app.c:166` | `ctx_app_menus.js:162` | `menu:open-submenu` (app_menu_window_help) [PASS] |
| `app_menu_antigravity` | `ag_version` | Version 1.24.0 | - | `parity/reverse/bundles/main.js:21167` | `csg_uikit_ctx_app.c:177` | `ctx_app_menus.js:178` | (non-interactive header) |
| `app_menu_antigravity` | `ag_check_updates` | Check for Updates | - | `parity/reverse/asar/dist/menu.js:278` | `csg_uikit_ctx_app.c:184` | `ctx_app_menus.js:179` | `updater:check-for-updates` (manual=true) [PASS] |
| `app_menu_antigravity` | `ag_restart_update` | Restart to Update | - | `parity/reverse/asar/dist/updater.js:61` | `csg_uikit_ctx_app.c:191` | `ctx_app_menus.js:180` | `updater:quit-and-install` [PASS] |
| `app_menu_antigravity` | `ag_relaunch` | Relaunch | - | `parity/reverse/asar/dist/ipcHandlers.js:631` | `csg_uikit_ctx_app.c:198` | `ctx_app_menus.js:181` | `app:relaunch` [PASS] |
| `app_menu_antigravity` | `ag_sep_1` | (separator) | - | `parity/reverse/asar/dist/menu.js:285` | `csg_uikit_ctx_app.c:205` | `ctx_app_menus.js:182` | (non-interactive separator) |
| `app_menu_antigravity` | `ag_quit` | Quit Antigravity | CmdOrCtrl+Q | `parity/reverse/asar/dist/keybindings.js:18` | `csg_uikit_ctx_app.c:212` | `ctx_app_menus.js:183` | `app:quit` [PASS] |
| `app_menu_workspace` | `ws_new_convo` | New Conversation | CmdOrCtrl+N | `parity/reverse/bundles/main.js:21168` | `csg_uikit_ctx_app.c:223` | `ctx_app_menus.js:199` | `command:openNewConversation` [PASS] |
| `app_menu_workspace` | `ws_create_project` | Create Project | - | `parity/reverse/bundles/main.js:21168` | `csg_uikit_ctx_app.c:230` | `ctx_app_menus.js:200` | `dialog:open-workspace` (create=true) [PASS] |
| `app_menu_workspace` | `ws_stop_ssh` | Stop SSH Server... | - | `parity/reverse/bundles/main.js:21168` | `csg_uikit_ctx_app.c:237` | `ctx_app_menus.js:201` | `command:sshRemote.stopServer` [PASS] |
| `app_menu_workspace` | `ws_switch_local` | Switch to This Computer | - | `parity/reverse/bundles/main.js:21169` | `csg_uikit_ctx_app.c:244` | `ctx_app_menus.js:202` | `command:sshRemote.switchToThisComputer` [PASS] |
| `app_menu_workspace` | `ws_cmd_palette` | Command Palette | CmdOrCtrl+Shift+P | `parity/reverse/bundles/main.js:21169` | `csg_uikit_ctx_app.c:251` | `ctx_app_menus.js:203` | `command:openCommandPaletteWithPrefix` [PASS] |
| `app_menu_file` | `file_new_window` | New Window | CmdOrCtrl+Shift+N | `parity/reverse/asar/dist/menu.js:261` | `csg_uikit_ctx_app.c:262` | `ctx_app_menus.js:219` | `window:new` (cascade=true) [PASS] |
| `app_menu_file` | `file_connect_wsl` | Connect to WSL | - | `parity/reverse/asar/dist/menu.js:338` | `csg_uikit_ctx_app.c:269` | `ctx_app_menus.js:220` | `menu:open-submenu` (app_menu_wsl_submenu) [PASS] |
| `app_menu_file` | `file_reopen_locally` | Reopen Locally | - | `parity/reverse/asar/dist/menu.js:345` | `csg_uikit_ctx_app.c:276` | `ctx_app_menus.js:221` | `wsl:relaunch-distro` [PASS] |
| `app_menu_file` | `file_sep_1` | (separator) | - | `parity/reverse/asar/dist/menu.js:354` | `csg_uikit_ctx_app.c:283` | `ctx_app_menus.js:222` | (non-interactive separator) |
| `app_menu_file` | `file_close_window` | Close Window | CmdOrCtrl+W | `parity/reverse/asar/dist/ipcHandlers.js:514` | `csg_uikit_ctx_app.c:290` | `ctx_app_menus.js:223` | `window:close` [PASS] |
| `app_menu_file` | `file_quit` | Quit | CmdOrCtrl+Q | `parity/reverse/asar/dist/keybindings.js:18` | `csg_uikit_ctx_app.c:297` | `ctx_app_menus.js:224` | `app:quit` [PASS] |
| `app_menu_edit` | `edit_undo` | Undo | CmdOrCtrl+Z | `parity/reverse/asar/dist/menu.js:85` | `csg_uikit_ctx_app.c:308` | `ctx_app_menus.js:240` | `page:undo` [PASS] |
| `app_menu_edit` | `edit_redo` | Redo | CmdOrCtrl+Shift+Z | `parity/reverse/asar/dist/menu.js:86` | `csg_uikit_ctx_app.c:315` | `ctx_app_menus.js:241` | `page:redo` [PASS] |
| `app_menu_edit` | `edit_sep_1` | (separator) | - | `parity/reverse/asar/dist/menu.js:87` | `csg_uikit_ctx_app.c:322` | `ctx_app_menus.js:242` | (non-interactive separator) |
| `app_menu_edit` | `edit_cut` | Cut | CmdOrCtrl+X | `parity/reverse/asar/dist/menu.js:87` | `csg_uikit_ctx_app.c:329` | `ctx_app_menus.js:243` | `page:cut` [PASS] |
| `app_menu_edit` | `edit_copy` | Copy | CmdOrCtrl+C | `parity/reverse/asar/dist/menu.js:88` | `csg_uikit_ctx_app.c:336` | `ctx_app_menus.js:244` | `page:copy` [PASS] |
| `app_menu_edit` | `edit_paste` | Paste | CmdOrCtrl+V | `parity/reverse/asar/dist/menu.js:89` | `csg_uikit_ctx_app.c:343` | `ctx_app_menus.js:245` | `page:paste` [PASS] |
| `app_menu_edit` | `edit_paste_match` | Paste and Match Style | CmdOrCtrl+Shift+V | `parity/reverse/asar/dist/menu.js:90` | `csg_uikit_ctx_app.c:350` | `ctx_app_menus.js:246` | `page:pasteAndMatchStyle` [PASS] |
| `app_menu_edit` | `edit_delete` | Delete | - | `parity/reverse/asar/dist/menu.js:91` | `csg_uikit_ctx_app.c:357` | `ctx_app_menus.js:247` | `page:delete` [PASS] |
| `app_menu_edit` | `edit_sep_2` | (separator) | - | `parity/reverse/asar/dist/menu.js:92` | `csg_uikit_ctx_app.c:364` | `ctx_app_menus.js:248` | (non-interactive separator) |
| `app_menu_edit` | `edit_select_all` | Select All | CmdOrCtrl+A | `parity/reverse/asar/dist/menu.js:92` | `csg_uikit_ctx_app.c:371` | `ctx_app_menus.js:249` | `page:selectAll` [PASS] |
| `app_menu_view` | `view_reload` | Reload | CmdOrCtrl+R | `parity/reverse/asar/dist/menu.js:93` | `csg_uikit_ctx_app.c:382` | `ctx_app_menus.js:265` | `page:reload` [PASS] |
| `app_menu_view` | `view_force_reload` | Force Reload | CmdOrCtrl+Shift+R | `parity/reverse/asar/dist/menu.js:94` | `csg_uikit_ctx_app.c:389` | `ctx_app_menus.js:266` | `page:reloadIgnoringCache` [PASS] |
| `app_menu_view` | `view_toggle_devtools` | Toggle Developer Tools | Ctrl+Shift+I | `parity/reverse/asar/dist/menu.js:68` | `csg_uikit_ctx_app.c:396` | `ctx_app_menus.js:267` | `window:toggle-devtools` [PASS] |
| `app_menu_view` | `view_sep_1` | (separator) | - | `parity/reverse/asar/dist/menu.js:186` | `csg_uikit_ctx_app.c:403` | `ctx_app_menus.js:268` | (non-interactive separator) |
| `app_menu_view` | `hub-reset-zoom` | Actual Size | CmdOrCtrl+0 | `parity/reverse/asar/dist/menu.js:187` | `csg_uikit_ctx_app.c:410` | `ctx_app_menus.js:269` | `window:reset-zoom` (level=0) [PASS] |
| `app_menu_view` | `hub-zoom-in` | Zoom In | CmdOrCtrl+Plus | `parity/reverse/asar/dist/menu.js:198` | `csg_uikit_ctx_app.c:417` | `ctx_app_menus.js:270` | `window:zoom-in` (step=0.5) [PASS] |
| `app_menu_view` | `hub-zoom-in-equal` | Zoom In | CmdOrCtrl+= | `parity/reverse/asar/dist/menu.js:209` | `csg_uikit_ctx_app.c:424` | `ctx_app_menus.js:271` | `window:zoom-in` (step=0.5) [PASS] |
| `app_menu_view` | `hub-zoom-out` | Zoom Out | CmdOrCtrl+- | `parity/reverse/asar/dist/menu.js:221` | `csg_uikit_ctx_app.c:431` | `ctx_app_menus.js:272` | `window:zoom-out` (step=-0.5) [PASS] |
| `app_menu_view` | `view_sep_2` | (separator) | - | `parity/reverse/asar/dist/menu.js:239` | `csg_uikit_ctx_app.c:438` | `ctx_app_menus.js:273` | (non-interactive separator) |
| `app_menu_view` | `view_toggle_fullscreen` | Toggle Full Screen | F11 | `parity/reverse/asar/dist/customWindowControls.js:107` | `csg_uikit_ctx_app.c:445` | `ctx_app_menus.js:274` | `window:toggle-fullscreen` [PASS] |
| `app_menu_window_help` | `win_minimize` | Minimize | CmdOrCtrl+M | `parity/reverse/asar/dist/ipcHandlers.js:492` | `csg_uikit_ctx_app.c:456` | `ctx_app_menus.js:290` | `window:minimize` [PASS] |
| `app_menu_window_help` | `win_maximize` | Maximize | - | `parity/reverse/asar/dist/ipcHandlers.js:498` | `csg_uikit_ctx_app.c:463` | `ctx_app_menus.js:291` | `window:maximize` [PASS] |
| `app_menu_window_help` | `win_close` | Close | CmdOrCtrl+W | `parity/reverse/asar/dist/ipcHandlers.js:514` | `csg_uikit_ctx_app.c:470` | `ctx_app_menus.js:292` | `window:close` [PASS] |
| `app_menu_window_help` | `win_sep_1` | (separator) | - | `parity/reverse/asar/dist/menu.js:290` | `csg_uikit_ctx_app.c:477` | `ctx_app_menus.js:293` | (non-interactive separator) |
| `app_menu_window_help` | `help_docs` | Docs | - | `parity/reverse/asar/dist/menu.js:291` | `csg_uikit_ctx_app.c:484` | `ctx_app_menus.js:294` | `shell:open-external` (https://antigravity.google/docs) [PASS] |
| `app_menu_window_help` | `dock_new_window` | Dock: New Window | - | `parity/reverse/asar/dist/main.js:797` | `csg_uikit_ctx_app.c:491` | `ctx_app_menus.js:295` | `window:new` (cascade=true) [PASS] |
| `tray_menu` | `computer-stop-all` | Stop all desktop agents | - | `parity/reverse/asar/dist/computer/desktopTrayController.js:141` | `csg_uikit_ctx_app.c:502` | `ctx_app_menus.js:311` | `computer:stop-all` (reason=tray) [PASS] |
| `tray_menu` | `tray_review_in_hub` | Review in Hub | - | `parity/reverse/asar/dist/computer/desktopTrayController.js:126` | `csg_uikit_ctx_app.c:509` | `ctx_app_menus.js:312` | `computer:review-in-hub` [PASS] |
| `tray_menu` | `tray_deny_stop` | Deny & Stop | - | `parity/reverse/asar/dist/computer/desktopTrayController.js:129` | `csg_uikit_ctx_app.c:516` | `ctx_app_menus.js:313` | `computer:stop-agent` [PASS] |
| `tray_menu` | `tray_sep_computer` | (separator) | - | `parity/reverse/asar/dist/tray.js:162` | `csg_uikit_ctx_app.c:523` | `ctx_app_menus.js:314` | (non-interactive separator) |
| `tray_menu` | `running-agents` | No agents running | - | `parity/reverse/asar/dist/main.js:825` | `csg_uikit_ctx_app.c:530` | `ctx_app_menus.js:315` | (non-interactive header) |
| `tray_menu` | `tray_sep_1` | (separator) | - | `parity/reverse/asar/dist/main.js:829` | `csg_uikit_ctx_app.c:537` | `ctx_app_menus.js:316` | (non-interactive separator) |
| `tray_menu` | `tray_connect_wsl` | Connect to WSL | - | `parity/reverse/asar/dist/main.js:850` | `csg_uikit_ctx_app.c:544` | `ctx_app_menus.js:317` | `menu:open-submenu` (app_menu_wsl_submenu) [PASS] |
| `tray_menu` | `tray_reopen_locally` | Reopen Locally | - | `parity/reverse/asar/dist/main.js:853` | `csg_uikit_ctx_app.c:551` | `ctx_app_menus.js:318` | `wsl:relaunch-distro` [PASS] |
| `tray_menu` | `tray_toggle_app` | Toggle Antigravity | - | `parity/reverse/asar/dist/main.js:831` | `csg_uikit_ctx_app.c:558` | `ctx_app_menus.js:319` | `tray:toggle-window` [PASS] |
| `tray_menu` | `tray_quit` | Quit | CmdOrCtrl+Q | `parity/reverse/asar/dist/main.js:835` | `csg_uikit_ctx_app.c:565` | `ctx_app_menus.js:320` | `app:quit` [PASS] |
| `app_menu_wsl_submenu` | `wsl_distro_ubuntu` | Ubuntu | - | `parity/reverse/asar/dist/menu.js:332` | `csg_uikit_ctx_app.c:576` | `ctx_app_menus.js:336` | `wsl:relaunch-distro` (Ubuntu) [PASS] |
| `app_menu_wsl_submenu` | `wsl_distro_debian` | Debian | - | `parity/reverse/asar/dist/menu.js:332` | `csg_uikit_ctx_app.c:583` | `ctx_app_menus.js:337` | `wsl:relaunch-distro` (Debian) [PASS] |
| `app_menu_wsl_submenu` | `wsl_reopen_local` | Reopen Locally | - | `parity/reverse/asar/dist/menu.js:345` | `csg_uikit_ctx_app.c:590` | `ctx_app_menus.js:338` | `wsl:relaunch-distro` [PASS] |
| `header_more_menu` | `hdr_more_plugins` | Plugins | - | `parity/dom/menus/diffs/13_header_more_menu.json:35` | `csg_uikit_ctx_app.c:601` | `ctx_app_menus.js:354` | `menu:open-submenu` (plugins_submenu) [PASS] |
