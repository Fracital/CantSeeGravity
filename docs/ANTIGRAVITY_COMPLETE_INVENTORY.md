# Antigravity 2.43.1 & Darkmatter Complete Master Inventory

Static audit date: 2026-12-29
Sources audited (read-only on disk, zero live host or port probes):
1. `/home/user/Applications/Antigravity-2.0/resources/app.asar` (8,851,006 bytes, Antigravity v2.43.1)
2. `/home/user/.local/share/antigravity-patch/` (28 JS/MJS/CSS files + 2 PNG + 1 JSON + 1 symlink + `personas/` + 27 sticker GIFs)
3. `/home/user/src/CantSeeGravity/parity/dom/live_rip/` (18 surfaces in `index.json`, 36 HTML+JSON files + `index.json`), `parity/assets/svg_icons.json` (88 SVGs), and `parity/reverse/language_server/` (728 RPC paths, 2,000 raw HTTP routes, 17 proto files)
4. `/home/user/.gemini/antigravity/brain/88edda33-fc71-43da-aced-f88b17c81748/.user_uploaded/media_1798577440891_fcfe398d.jpg` (1143x606 side-by-side comparison)
5. `/home/user/src/CantSeeGravity/web/ui/` (39 directories), `web/astro/src/` (30 files), `src/uikit/` (32 directories), and `dist/web/*.wasm`

## Executive Summary (Brutal Reality Check)

- **ASAR (`app.asar`)**: 218 non-`node_modules` files + 21 `node_modules` packages (`chrome-devtools-mcp` alone is 14.27 MB / 377 files).
- **Patch directory (`antigravity-patch/`)**: 1.94 MB monolithic `live.js` (47,648L, 54 `<svg>`), 277 KB `live.css` (10,367L), 800 KB `accountProxy.js`, 509 KB `personaMod.js`, 279 KB `tabStrip.js`, 175 KB `backgrounds.js`, plus 27 sticker GIFs.
- **`web/ui/` bloat & coupling**: 39 directories containing **667,054 code lines** (and 139,167 non-code lines). Roughly **302,560 lines** are verbatim duplicated copies of `compiled_tailwind.css` (12 copies, 16,936L each), `live.css` (12 copies, 9,992L each), and `jetbox.css` (11 copies, 3,328L each). The live UI is still heavily JS-coupled (`shell_hydrate.js` 13,244L, `chat_renderer.js` 6,763L, `settings_modal.js` 6,339L, `composer.js` 4,656L, `firejail_layer.js` 2,592L, `sidebar.js` 2,578L).
- **`src/uikit/` C11/WASM reality**: 32 directories (75,916 lines total), NOT 34. Only **4** directories (`composer`, `ports`, `remote`, `shell`) are referenced by `Makefile`, and `dist/web/` ships only tiny WASM artifacts: `cantseegravity.wasm` (83,358 B), `csg_hot.wasm` (53,225 B), and `csg_composer_snow.wasm` (22,389 B). Most of `src/uikit/` is unlinked C11 code that only runs in standalone unit tests.
- **The Gemini logo bug (root cause confirmed by pixel sampling + static grep)**: Real Antigravity uses `<img data-testid="model-selector-icon" src="https://www.gstatic.com/antigravity/logos/gemini-model-icon.png">` (seen directly in `live_rip/settings.html` and `live_rip/usage.html`). In the screenshot left side, the icon shows a luminous red-pink top, warm yellow left, bright teal-green bottom, and vivid blue right (`#3884f4` / `#3990f9`). Darkmatter replaced it in **9+ places** with the muddy 5-layer stacked SVG from `antigravity-patch/live.js:L32463` (`#EA4335` -> `#FBBC04` -> `#34A853` -> `#4285F4` linear + 4 overlapping `stop-opacity=0.85` radials), turning the top rust-brown (`#a37156`), left orange (`#efae4a`), bottom olive (`#578c60`), and right steel-blue (`#4f7ca5`). Even `aistudio` (clean `#4285f4` -> `#9b72cb` in `live.js:L32406` and `family-aistudio.svg`) was overwritten with the muddy rainbow in `web/ui/modelpop/brand_family_svgs.js:L10`!
- **Signed-out bar bug**: Real Antigravity spec shows `Darcy Reed` + ` . Guest` (no `?` icon). Darkmatter renders aggressive `Sign in` / `Guest` in `web/ui/accounts/accounts.js:L804`, `web/ui/sidebar/sidebar.js:L700`, `web/astro/src/components/menus_dropdowns.mjs:L379`, and `src/uikit/accounts/csg_uikit_accounts.c:L696`, then mutates it post-paint in `web/ui/shell/shell_hydrate.js:L9709,L9718`.

---

## 1. `app.asar` Complete Inventory (218 Non-`node_modules` Files)

Package metadata: `name=antigravity`, `productName=Antigravity`, `version=2.43.1`, `main=dist/main.js`.

### IPC / preload / bridge (5 files, 181,601 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 1,030 |  | `dist/catcherChannels.js` |
| 15,280 |  | `dist/catcherPreload.js` |
| 8,578 |  | `dist/hostBridgeServer.js` |
| 52,573 |  | `dist/ipcHandlers.js` |
| 104,140 |  | `dist/preload.js` |

### auth / cookies / webauthn / corp (14 files, 259,370 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 17,373 |  | `dist/authBootstrap.js` |
| 12,393 |  | `dist/beyondcorpPac.js` |
| 78,667 |  | `dist/cablev2.js` |
| 14,354 |  | `dist/chromeCookieCdp.js` |
| 10,220 |  | `dist/chromeCookieDecrypt.js` |
| 8,309 |  | `dist/chromeCookieImportIpc.js` |
| 14,556 |  | `dist/chromeCookieImporter.js` |
| 8,128 |  | `dist/chromeCookieSqlite.js` |
| 12,017 |  | `dist/chromeCookieWriter.js` |
| 3,394 |  | `dist/chromePaths.js` |
| 16,909 |  | `dist/chromeProfileGate.js` |
| 15,633 |  | `dist/deviceChooser.js` |
| 36,335 |  | `dist/qrEncoder.js` |
| 11,082 |  | `dist/webauthn.js` |

### browserStream / webview / guest (38 files, 1,012,950 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 41,380 |  | `dist/browserStream/browserViewerHandler.js` |
| 17,836 |  | `dist/browserStream/browserViewerTabDriver.js` |
| 23,758 |  | `dist/browserStream/browserViewerTabSnapshot.js` |
| 15,913 |  | `dist/browserStream/browserViewerUrlPolicy.js` |
| 23,766 |  | `dist/browserStream/capturePage.js` |
| 2,540 |  | `dist/browserStream/capturePreload.js` |
| 24,845 |  | `dist/browserStream/captureWindow.js` |
| 4,298 |  | `dist/faviconStore.js` |
| 3,590 |  | `dist/guestAgentControl.js` |
| 10,327 |  | `dist/guestCrossSiteCredentials.js` |
| 1,669 |  | `dist/guestDebugger.js` |
| 39,035 |  | `dist/guestDialogController.js` |
| 22,548 |  | `dist/guestFileAttachment.js` |
| 17,327 |  | `dist/guestFileChooserController.js` |
| 22,976 |  | `dist/guestFrameBridge.js` |
| 15,075 |  | `dist/guestFramePolicy.js` |
| 16,792 |  | `dist/guestNetworkController.js` |
| 46,430 |  | `dist/guestNetworkSanitizer.js` |
| 7,154 |  | `dist/guestPermissionPolicy.js` |
| 11,959 |  | `dist/guestPromptController.js` |
| 1,995 |  | `dist/guestRequestHeaders.js` |
| 17,969 |  | `dist/guestWebMcpController.js` |
| 12,894 |  | `dist/isolatedWorldExec.js` |
| 1,564 |  | `dist/mcpAppViewPreload.js` |
| 20,960 |  | `dist/mcpAppViews.js` |
| 5,931 |  | `dist/redirects.js` |
| 6,004 |  | `dist/siteSuffixes.js` |
| 101,224 |  | `dist/wcvBrowserRegistry.js` |
| 36,208 |  | `dist/wcvIpcHandlers.js` |
| 165,630 |  | `dist/wcvZOrderController.js` |
| 138,522 |  | `dist/webviewBrowser.js` |
| 11,474 |  | `dist/webviewCookieSites.js` |
| 40,323 |  | `dist/webviewDownloadRouting.js` |
| 5,594 |  | `dist/webviewPopupSecurity.js` |
| 8,756 |  | `dist/webviewPromptPreload.js` |
| 30,249 |  | `dist/webviewSecurityState.js` |
| 16,280 |  | `dist/webviewUploadValidation.js` |
| 22,155 |  | `dist/webviewWebAuthnPreload.js` |

### computerActuator / desktopHost / actuator (75 files, 2,160,052 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 2,814 |  | `dist/actuator/index.js` |
| 3,312 |  | `dist/actuator/mainClient.js` |
| 2,329 |  | `dist/actuator/nodeTransport.js` |
| 14,792 |  | `dist/actuator/rendererProxy.js` |
| 3,925 |  | `dist/computer/actuatorGrants.js` |
| 7,807 |  | `dist/computer/appConsent.js` |
| 23,066 |  | `dist/computer/appIconCache.js` |
| 5,227 |  | `dist/computer/appIconFormat.js` |
| 6,965 |  | `dist/computer/appIdCodec.js` |
| 4,460 |  | `dist/computer/appPolicyHooks.js` |
| 15,071 |  | `dist/computer/appPolicyStore.js` |
| 5,489 |  | `dist/computer/appTiers.js` |
| 20,221 |  | `dist/computer/browserDeniedNotice.js` |
| 7,967 |  | `dist/computer/computerTray.js` |
| 30,258 |  | `dist/computer/desktopHelper.js` |
| 1,795 |  | `dist/computer/desktopHelperContract.js` |
| 121,398 |  | `dist/computer/desktopHelperDriver.js` |
| 17,126 |  | `dist/computer/desktopTrayController.js` |
| 144,393 |  | `dist/computer/fgStage.js` |
| 8,665 |  | `dist/computer/gate.js` |
| 15,323 |  | `dist/computer/hubWindowSpace.js` |
| 1,525 |  | `dist/computer/idleProbe.js` |
| 54,361 |  | `dist/computer/index.js` |
| 3,261 |  | `dist/computer/overlay.js` |
| 13,438 |  | `dist/computer/permissionGuide.js` |
| 3,515 |  | `dist/computer/permissions.js` |
| 24,119 |  | `dist/computer/permissionsIpc.js` |
| 19,246 |  | `dist/computer/previewIpc.js` |
| 14,154 |  | `dist/computer/previewViewers.js` |
| 1,135 |  | `dist/computer/screenLock.js` |
| 3,109 |  | `dist/computer/scriptJailRunner.js` |
| 6,195 |  | `dist/computerActuator/appAdmission.js` |
| 17,091 |  | `dist/computerActuator/axDiff.js` |
| 557,218 |  | `dist/computerActuator/computerActuatorHandler.js` |
| 53,276 |  | `dist/computerActuator/computerOps.js` |
| 1,884 |  | `dist/computerActuator/driver/backgroundDriver.js` |
| 1,400 |  | `dist/computerActuator/driver/computerDriver.js` |
| 18,645 |  | `dist/computerActuator/driver/errors.js` |
| 2,174 |  | `dist/computerActuator/driver/index.js` |
| 28,329 |  | `dist/computerActuator/fakeComputerDriver.js` |
| 6,361 |  | `dist/computerActuator/index.js` |
| 43,582 |  | `dist/computerActuator/intentFacade.js` |
| 75,304 |  | `dist/computerActuator/intentMediator.js` |
| 53,306 |  | `dist/computerActuator/intentPolicy.js` |
| 12,250 |  | `dist/computerActuator/occludedFreezePolicy.js` |
| 32,362 |  | `dist/computerActuator/parkedOps.js` |
| 4,119 |  | `dist/computerActuator/registerComputerActuator.js` |
| 29,262 |  | `dist/computerActuator/scriptJailRunner.js` |
| 85,389 |  | `dist/computerActuator/scriptMediator.js` |
| 28,004 |  | `dist/computerActuator/scriptRunner.js` |
| 2,850 |  | `dist/desktopHost/activityThrottle.js` |
| 1,371 |  | `dist/desktopHost/actuatorClient.js` |
| 2,072 |  | `dist/desktopHost/agentCursor.js` |
| 35,915 |  | `dist/desktopHost/appLock.js` |
| 2,108 |  | `dist/desktopHost/colors.js` |
| 4,279 |  | `dist/desktopHost/config.js` |
| 29,006 |  | `dist/desktopHost/finalScreenshots.js` |
| 7,225 |  | `dist/desktopHost/frames.js` |
| 112,295 |  | `dist/desktopHost/host.js` |
| 2,045 |  | `dist/desktopHost/index.js` |
| 8,447 |  | `dist/desktopHost/localPreviewPort.js` |
| 8,061 |  | `dist/desktopHost/main.js` |
| 8,244 |  | `dist/desktopHost/pairing.js` |
| 100,964 |  | `dist/desktopHost/previewManager.js` |
| 6,364 |  | `dist/desktopHost/protocol.js` |
| 70,525 |  | `dist/desktopHost/rtcSender.js` |
| 5,386 |  | `dist/desktopHost/rtcTransport.js` |
| 5,787 |  | `dist/desktopHost/scriptSelftest.js` |
| 3,659 |  | `dist/desktopHost/takeovers.js` |
| 13,431 |  | `dist/desktopHost/viewerHandler.js` |
| 57,437 |  | `dist/vendor/actuator/actuatorClient.js` |
| 341 |  | `dist/vendor/actuator/actuatorHandler.js` |
| 6,775 |  | `dist/vendor/actuator/backoff.js` |
| 2,813 |  | `dist/vendor/actuator/index.js` |
| 6,235 |  | `dist/vendor/actuator/limits.js` |

### ideInstall (6 files, 30,667 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 5,457 |  | `dist/ideInstall/constants.js` |
| 2,734 |  | `dist/ideInstall/index.js` |
| 8,342 |  | `dist/ideInstall/service.js` |
| 6,579 |  | `dist/ideInstall/wizard.js` |
| 6,676 |  | `dist/ideInstall/wizardHtml.js` |
| 879 |  | `dist/ideInstall/wizardPreload.js` |

### main / window / menu / tray / chrome (15 files, 349,599 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 3,968 |  | `dist/customWindowControls.js` |
| 751 |  | `dist/hubWindows.js` |
| 3,182 |  | `dist/hubZoom.js` |
| 1,549 |  | `dist/keybindings.js` |
| 7,576 |  | `dist/loadingOverlay.js` |
| 48,487 |  | `dist/main.js` |
| 15,349 |  | `dist/menu.js` |
| 3,003 |  | `dist/provisionSplash.js` |
| 7,462 |  | `dist/tray.js` |
| 19,112 |  | `dist/windowState.js` |
| 184,271 | U | `icon.ico` |
| 53,271 |  | `icon.png` |
| 612 |  | `package.json` |
| 355 |  | `trayTemplate.png` |
| 651 |  | `trayTemplate@2x.png` |

### mocks / test (4 files, 17,602 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 522 |  | `dist/__mocks__/electron-log/main.js` |
| 1,026 |  | `dist/__mocks__/electron-updater.js` |
| 15,113 |  | `dist/__mocks__/electron.js` |
| 941 |  | `dist/test/helpers.js` |

### proto (5 files, 83,698 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 15,941 |  | `dist/proto/actuator_pb.js` |
| 15,784 |  | `dist/proto/browser_viewer_pb.js` |
| 43,749 |  | `dist/proto/computer_payload_pb.js` |
| 5,013 |  | `dist/proto/computer_viewer_pb.js` |
| 3,211 |  | `dist/proto/host_bridge_pb.js` |

### remote / SSH / WSL (34 files, 464,844 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 7,717 |  | `dist/remote/bootstrapProtocol.js` |
| 68,293 |  | `dist/remote/bootstrapScript.js` |
| 2,315 |  | `dist/remote/connectionInputs.js` |
| 8,242 |  | `dist/remote/disconnectedPage.js` |
| 6,116 |  | `dist/remote/hostQuestions.js` |
| 7,925 |  | `dist/remote/hostStores.js` |
| 5,843 |  | `dist/remote/localNetwork.js` |
| 1,008 |  | `dist/remote/pausableTimeout.js` |
| 3,892 |  | `dist/remote/privateDir.js` |
| 1,829 |  | `dist/remote/remoteIpcChannels.js` |
| 1,296 |  | `dist/remote/remoteLsArgs.js` |
| 71,816 |  | `dist/remote/remoteManager.js` |
| 11,775 |  | `dist/remote/remoteSidecars.js` |
| 13,604 |  | `dist/remote/remoteWindowSecurity.js` |
| 3,047 |  | `dist/remote/serverArtifacts.js` |
| 1,065 |  | `dist/remote/serverVersion.js` |
| 11,812 |  | `dist/remote/signInCallback.js` |
| 1,693 |  | `dist/remote/signInReturn.js` |
| 12,577 |  | `dist/remote/signInUrls.js` |
| 16,040 |  | `dist/remote/sshArgs.js` |
| 13,595 |  | `dist/remote/sshAskpass.js` |
| 6,315 |  | `dist/remote/sshBridge.js` |
| 22,319 |  | `dist/remote/sshConfigHosts.js` |
| 70,899 |  | `dist/remote/sshConnection.js` |
| 10,176 |  | `dist/remote/sshDestination.js` |
| 2,881 |  | `dist/remote/sshErrorText.js` |
| 2,164 |  | `dist/remote/sshPromptPreload.js` |
| 22,175 |  | `dist/remote/sshPrompts.js` |
| 5,227 |  | `dist/remote/sshRecentHosts.js` |
| 14,435 |  | `dist/remote/sshWindowRestore.js` |
| 3,243 |  | `dist/remote/transport.js` |
| 2,316 |  | `dist/remote/types.js` |
| 2,279 |  | `dist/remote/windowBackends.js` |
| 28,915 |  | `dist/wsl.js` |

### scriptJail (3 files, 108,468 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 98,155 |  | `dist/scriptJail.js` |
| 9,148 |  | `dist/scriptJailLockdown.js` |
| 1,165 |  | `dist/scriptJailPreload.js` |

### updater / storage / runtime / core (19 files, 313,995 bytes)

| Bytes | Unpacked | Path |
| ---: | :---: | :--- |
| 401 |  | `dist/appChannel.js` |
| 1,438 |  | `dist/constants.js` |
| 141,192 |  | `dist/customPatches.js` |
| 4,858 |  | `dist/customScheme.js` |
| 1,090 |  | `dist/debugConsole.js` |
| 4,294 |  | `dist/externalUrl.js` |
| 25,382 |  | `dist/languageServer.js` |
| 10,967 |  | `dist/loginShellEnv.js` |
| 2,336 |  | `dist/loginShellEnvReads.js` |
| 1,472 |  | `dist/loginShellPolicy.js` |
| 1,166 |  | `dist/lsDefaults.js` |
| 15,098 |  | `dist/mendelFlagSync.js` |
| 2,726 |  | `dist/nodeWrapper.js` |
| 5,597 |  | `dist/paths.js` |
| 2,479 |  | `dist/services/settingsService.js` |
| 11,420 |  | `dist/storage.js` |
| 985 |  | `dist/types.js` |
| 16,390 |  | `dist/updater.js` |
| 64,704 |  | `dist/utils.js` |

### `node_modules` Package Summary (21 packages)

| Package | Files | Bytes |
| :--- | ---: | ---: |
| `@bufbuild/protobuf` | 152 | 804,966 |
| `@connectrpc/connect` | 142 | 608,621 |
| `@connectrpc/connect-node` | 27 | 145,416 |
| `argparse` | 5 | 162,580 |
| `builder-util-runtime` | 30 | 166,111 |
| `chrome-devtools-mcp` | 377 | 14,270,370 |
| `debug` | 6 | 20,109 |
| `electron-log` | 35 | 72,085 |
| `electron-updater` | 66 | 522,378 |
| `fs-extra` | 30 | 53,136 |
| `graceful-fs` | 6 | 27,363 |
| `js-yaml` | 35 | 951,248 |
| `jsonfile` | 4 | 4,295 |
| `lazy-val` | 3 | 2,091 |
| `lodash.escaperegexp` | 3 | 6,705 |
| `lodash.isequal` | 3 | 51,894 |
| `ms` | 3 | 4,600 |
| `sax` | 3 | 52,935 |
| `semver` | 51 | 72,675 |
| `tiny-typed-emitter` | 3 | 1,631 |
| `universalify` | 3 | 2,424 |

---

## 2. `/home/user/.local/share/antigravity-patch/` Complete Inventory

Plus `stickers/*.gif`: 27 animated GIF files totaling 28,098,697 bytes.

| File | Bytes | Size / SVGs | UI Surfaces & Exact Specs |
| :--- | ---: | :--- | :--- |
| `accountProxy.js` | 800,646 | 20549L, 0 <svg> | Local account/OAuth proxy & token routing; contains Darcy Reed identity fallback |
| `agy-agents` | 0 | symlink -> /home/user/.local/share/agentic-patches-repo/patches/antigravity/agy-agents.mjs | Patch support file |
| `avatar.png` | 10,256 | binary | User avatar image |
| `backgrounds.js` | 175,133 | 4590L, 0 <svg> | Custom wallpaper/glass/blur engine (#agy-fx-bg-canvas, agy-bg-active, agy-bg-glass) |
| `chatgptCos.js` | 90,247 | 2504L, 0 <svg> | ChatGPT CoS provider adapter |
| `conversationStore.js` | 17,497 | 556L, 0 <svg> | Local conversation persistence store |
| `cosBridge.js` | 42,721 | 1311L, 0 <svg> | CoS backend bridge |
| `cosEmbedded.js` | 13,954 | 476L, 0 <svg> | Embedded CoS runtime |
| `cosUi.js` | 43,811 | 1229L, 0 <svg> | CoS settings view (#agy-settings-cos-view, #agy-cos-ui-style) |
| `customPatches.js` | 141,192 | 3726L, 0 <svg> | Electron main-process patch loader (also present in app.asar dist/customPatches.js) |
| `domBus.js` | 14,677 | 472L, 0 <svg> | DOM event bus coordinating #agy-account-menu, tabstrip, and overlays |
| `freebuffProvider.js` | 79,604 | 2232L, 0 <svg> | Freebuff model provider adapter |
| `icon-2.0.png` | 53,271 | binary | Antigravity 2.0 app icon |
| `live.css` | 277,058 | 10367L, 1 <svg> | Master M3 stylesheet (10,367L); defines #agy-account-menu, #agy-sidebar-profile-bar, .agy-menu-item, .agy-menu-submenu, .agy-m3-divider |
| `live.js` | 1,938,398 | 47648L, 54 <svg> | Monolithic renderer injection (47,648L, 54 <svg>); GEMINI_LOGO_SVG (L32463 muddy 5-path rainbow), AISTUDIO_LOGO_SVG (L32406 blue-purple #4285f4->#9b72cb), cachedNativeGeminiIconSrc (L33288, L33669), env picker (L24340, L24514), profile menu (L29211), Reasoning Effort (L34346) |
| `mainLive.js` | 72,088 | 2101L, 0 <svg> | Electron main-process live patch coordinator & multi-monitor bridge |
| `modelFallback.js` | 45,628 | 1383L, 0 <svg> | Model failover routing |
| `multiMonitor.js` | 78,129 | 2232L, 0 <svg> | Multi-monitor main-process state sync |
| `multiMonitorUi.js` | 78,621 | 2143L, 0 <svg> | Multi-Monitor settings view (#agy-settings-multimonitor-view) |
| `multimonitor-hot.json` | 66 | 1L, 0 <svg> | Multi-monitor hot state config (do not expose secrets if any) |
| `orchestratorPolicer.js` | 40,710 | 1086L, 0 <svg> | Orchestrator safety/routing guard |
| `package.json` | 25 | 4L, 0 <svg> | Module type descriptor (25B) |
| `personaMod.js` | 509,397 | 13073L, 0 <svg> | Persona injection & tool compatibility layer (13,073L) |
| `realBrowserAuth.js` | 75,338 | 2165L, 0 <svg> | Real browser OAuth flow helper |
| `remoteSyncHub.js` | 90,952 | 2779L, 0 <svg> | Remote sync hub relay |
| `stickyThreads.mjs` | 9,360 | 243L, 0 <svg> | Pinned/sticky thread state |
| `systemPromptPreamble.js` | 11,727 | 167L, 0 <svg> | System prompt preamble injector |
| `tabAutocomplete.js` | 18,692 | 531L, 0 <svg> | Ghost-text tab autocomplete overlay |
| `tabStrip.js` | 278,644 | 7326L, 9 <svg> | Browser/conversation tab strip (#agy-browser-tabstrip, 9 <svg>), Multi-Monitor shared tabs, context menu |
| `themePresets.js` | 63,006 | 1479L, 0 <svg> | Theme presets & token generator (window.__agyThemePresets) |
| `toolCompat.js` | 65,062 | 1707L, 0 <svg> | Tool schema compatibility shim |
| `voiceAgentMain.js` | 38,525 | 1131L, 0 <svg> | Hey Agent voice companion main process |
| `voiceAgentUi.js` | 70,046 | 1786L, 0 <svg> | Hey Agent composer mic capture & pill UI (#agy-voice-agent-pill) |
| `personas/kali-epsilon.json` | 12,733 | 20L, 0 <svg> | Kali Epsilon persona definition |
| `stickers/stickers.json` | 6,833 | 165L, 0 <svg> | Animated sticker manifest |

### Key `live.js` SVG & UI Constants

- `AISTUDIO_LOGO_SVG` (`live.js:L32406-32412`): Clean 4-point sparkle `<path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z">` with `<linearGradient id="agy-ais-g">` from `#4285f4` (0%) to `#9b72cb` (100%).
- `GEMINI_LOGO_SVG` (`live.js:L32463-32482`): **Muddy 5-layer stacked rainbow SVG**. Base linearGradient `#EA4335` (0%) -> `#FBBC04` (35%) -> `#34A853` (68%) -> `#4285F4` (100%), plus 4 stacked radialGradients at `0.85` opacity (`r` cx=50% cy=6%, `y` cx=6% cy=50%, `g` cx=50% cy=94%, `b` cx=94% cy=50%). This is the exact source Darkmatter copied everywhere.
- `cachedNativeGeminiIconSrc` (`live.js:L33288, L33669-33682`): Caches the native Antigravity `<img>` icon `src` scraped from the model selector DOM (`https://www.gstatic.com/antigravity/logos/gemini-model-icon.png`) and preloads it with `decoding = "sync"` so triggers do not fall back to the muddy SVG.
- `CLAUDE_LOGO_SVG` (`live.js:L32401`): Single path `#d97757`.
- `OPENCODE_LOGO_SVG` (`live.js:L32414`): Single path `#8b5cf6`.
- `OPENAI_LOGO_SVG` (`live.js:L32417`): Single path `#10a37f`.
- `FREEBUFF_LOGO_SVG` (`live.js:L32489`): Stroked bolt `#22c55e`.
- Environment picker (`live.js:L24340-24535`): Sections `Running Environments`, `Profiles`, footer `Manage Environments...` (`data-testid="agy-env-picker-manage"`).
- Reasoning Effort header (`live.js:L34346`): Info tooltip `data-testid="agy-model-selector-effort-info"`.
- Profile menu submenus (`live.js:L29211-29214`): `View Usage`, `Multi-Monitor`, `Tabs & Sidebar` (`Browser Tabs (Pinned)` check item).

---

## 3. `parity/` Reference Sources

### `parity/dom/live_rip/` (18 indexed surfaces, 37 files total)
Captured `2026-12-25T22:08:21.175Z` from `local_language_server` v`2.43.1`, viewport `1829x983`.

| Surface | Matched Roots | Nodes | TestIDs | HTML Bytes |
| :--- | ---: | ---: | ---: | ---: |
| `header` | 2 | 14 | 4 | 3,898 |
| `tabstrip` | 1 | 1 | 1 | 269 |
| `browser_tabstrip` | 0 | 0 | 0 | 0 |
| `sidebar` | 2 | 371 | 17 | 101,422 |
| `composer` | 2 | 151 | 20 | 50,198 |
| `aux_panel` | 2 | 139 | 27 | 45,761 |
| `chat_thread` | 7 | 438 | 36 | 132,126 |
| `dropdowns` | 6 | 18 | 1 | 4,509 |
| `context_menus` | 4 | 95 | 17 | 23,417 |
| `settings` | 26 | 1122 | 30 | 567,781 |
| `usage` | 28 | 1433 | 32 | 570,786 |
| `plugins` | 67 | 2396 | 18 | 487,979 |
| `automations` | 2 | 40 | 7 | 5,550 |
| `profile_dropdown` | 2 | 52 | 0 | 2,875 |
| `titlebar_more_menu` | 1 | 54 | 2 | 15,205 |
| `logo_dropdown` | 0 | 0 | 0 | 0 |
| `ssh_footer` | 2 | 306 | 19 | 248,109 |
| `slash_menu` | 4 | 4 | 0 | 613 |

### `parity/assets/svg_icons.json`
- Total extracted SVGs: **88** (predominantly Material Symbols `viewBox="0 -960 960 960"`, plus `0 0 24 24` and `0 0 180 180` Antigravity mark).
- Note: `svg_icons.json` entries lack semantic names/width/height metadata; always cross-reference against `parity/dom/live_rip/*.html` context.

### `parity/reverse/language_server/`
- Go pclntab: `total_nfunc=217,334`, `total_nfiles=7,153`, `relevant_count=97,001`.
- Embedded proto files: **17** (`descriptor.proto`, `gogo.proto`, `errorspb/*` (5), `google/protobuf/*` (10)).
- HTTP routes: **2,000** raw strings (**957** clean path-shaped routes).
- RPC paths: **728** methods across **17** services:

| Service | Methods |
| :--- | ---: |
| `exa.language_server_pb.LanguageServerService` | 436 |
| `exa.api_server_pb.ApiServerService` | 107 |
| `exa.seat_management_pb.SeatManagementService` | 96 |
| `exa.opensearch_clients_pb.KnowledgeBaseService` | 20 |
| `exa.index_pb.IndexManagementService` | 19 |
| `exa.browser_viewer_pb.BrowserViewerService` | 10 |
| `exa.analytics_pb.AnalyticsService` | 7 |
| `exa.computer_viewer_pb.ComputerViewerService` | 6 |
| `exa.actuator_pb.ActuatorService` | 5 |
| `exa.index_pb.IndexService` | 4 |
| `exa.opensearch_clients_pb.CodeIndexService` | 4 |
| `exa.cascade_plugins_pb.CascadePluginsService` | 3 |
| `exa.host_bridge_pb.HostBridgeService` | 3 |
| `exa.plugin_context_pb.ContextProviderService` | 3 |
| `exa.computer_viewer_pb.ComputerOutcomeService` | 2 |
| `exa.dev_pb.DevService` | 2 |
| `exa.conversation_pb.ConversationService` | 1 |

---

## 4. Verbatim Icon & Gemini Logo Audit

### 4.1 Real Antigravity vs Darkmatter Gemini Logo (Pixel Sample + Source Audit)

Direct RGB sampling from `media_1798577440891_fcfe398d.jpg` (1143x606, left=real Antigravity, right=Darkmatter):

| Quadrant / Tip | Real Antigravity (Left, x=156..172 y=561..575) | Darkmatter (Right, x=865..881 y=459..474) | Defect |
| :--- | :--- | :--- | :--- |
| Top tip | Pink-violet `#994b75` / `#b668a4` / `#b481cc` (blended with magenta bg) | Muddy rust-brown `#a37156` / `#a67763` / `#936e66` | Radial `#EA4335` over linear gradient muddies into brown |
| Left tip | Warm gold-yellow `#caaa6f` / `#c8af6c` / `#c0ad69` | Harsh orange `#efae4a` / `#e6a94c` / `#d59b2d` | Base gradient + 0.85 radial turns yellow orange/brown |
| Bottom tip | Bright teal-green `#4cbd9f` / `#3eaf91` / `#2caba4` / `#47a499` | Muted olive-green `#578c60` / `#64a05a` / `#77a05c` | Desaturated muddy olive instead of cyan-green |
| Right tip | Vivid Google Blue `#3884f4` / `#3990f9` / `#4281e8` | Muted steel-blue `#4f7ca5` / `#5491be` / `#488aa4` | Washed out blue from stacked overlapping stops |
| Real upstream source | `https://www.gstatic.com/antigravity/logos/gemini-model-icon.png` (confirmed in `live_rip/settings.html` & `live_rip/usage.html`) | Hardcoded 5-path `#EA4335/#FBBC04/#34A853/#4285F4` SVG | Should embed local PNG/WebP copy of real icon or accurate gradient, never 5-layer muddy SVG |

#### Exact Locations of Broken Gemini Rainbow SVG (Must Replace)

| File | Line(s) | Exact Bug |
| :--- | :--- | :--- |
| `/home/user/.local/share/antigravity-patch/live.js` | L32463-32482 | Origin of `GEMINI_LOGO_SVG` 5-path stacked `#EA4335/#FBBC04/#34A853/#4285F4` (compare with clean `AISTUDIO_LOGO_SVG` `#4285f4->#9b72cb` at L32406) |
| `web/ui/modelpop/brand_family_svgs.js` | L10, L15, L32, L35, L39, L40 | All 6 keys (`aistudio`, `gemini`, `google`, `orchestrator`, `gemini-cli`, `ai-studio`) emit the muddy 5-path rainbow. Even `aistudio` was overwritten! |
| `web/ui/modelpop/modelpop.js` | L55-59 | Duplicate inline `grad_gem_base/r/y/g/b` muddy rainbow |
| `web/ui/brand/svg/family-gemini.svg` | L1 | Muddy 5-path rainbow source asset (note `family-aistudio.svg` is still clean `#4285f4->#9b72cb`) |
| `web/ui/brand/brand-sprite.svg` & `brand-sprite.0d6d80c9.svg` | L3, L52, L56 | Compiled sprite embeds muddy rainbow |
| `web/ui/shell/build_shell.mjs` | L31 | `orchestratorFamilySvg` embeds muddy 5-path rainbow (`csg-gem-sparkle`) |
| `web/ui/shell/shell_hydrate.js` | L2971 | Runtime model icon helper emits muddy 5-path rainbow (`csg-sh-gem-*`) |
| `web/ui/shell/index.html` | L553 | Pre-rendered SSR shell embeds muddy rainbow |
| `web/ui/menus/menu_icons.js` | L35 | `gemini_family` emits muddy 5-path rainbow |
| `web/ui/composer/composer.js` | L2929-2940 | Imperatively builds muddy 5-path rainbow via `createElementNS` |
| `web/ui/composer/composer.html` | L233 | Static composer fixture embeds muddy rainbow |
| `web/ui/accounts/usage_modal.js` | L52-59 | Duplicate `agy-gem-base/r/y/g/b` muddy rainbow |
| `web/ui/accounts/accounts.js` & `accounts/index.html` | L18; L250,260,270 | Rainbow color refs |
| `web/ui/agents/agents.js` & `agents/index.html` | L184,185,192; L101,148 | Rainbow color refs |
| `web/ui/mcp/mcp_data.js` | L96,115,134,173,211 | Rainbow color refs |
| `web/astro/src/components/menus_dropdowns.mjs` | L194 | Gemini model logo in Astro dropdowns (verify & align with real icon) |
| `src/uikit/agents/csg_uikit_agents.c` | L637-639 | C11 `[CSG_FAMILY_GEMINI]` embeds muddy rainbow string |
| `src/uikit/shell/static/index.html` | L91 | Static WASM shell embeds muddy rainbow / orchestrator SVG |

### 4.2 Exact Non-Gemini Icon Mismatches Flagged

| Icon | Real `live_rip` Path | Darkmatter Mismatch Location | Exact Defect |
| :--- | :--- | :--- | :--- |
| `computer` / `This Computer` (with stand) | ID #10 (`environment-selector-trigger`): `viewBox="0 -960 960 960"` `d="M85.39-150.77..."` (clean bottom bar stand) | `web/ui/menus/menu_icons.js:L38`, `web/ui/remote/remote_surface.js:L19`, `web/ui/automations/automations.js:L43`, `web/ui/shell/index.html:L261` | Uses `M55.39-150.77...` (different heavier base) and screenshot right side `SSH: devbox` lacks visible stand |
| `git-branch` / `call_split` | Material Symbols `call_split` (`viewBox="0 -960 960 960"` `d="M450-180V-467.85..."`) | `web/ui/composer/composer.js:L2971` & `L2980` | **L2971 misnames the `computer` (`M85.39-150.77...`) path as key `branch`!** L2980 `createBranchIconSvg` hand-draws 16x16 circles+lines instead of Material Symbols |
| `profile_chevron` / Signed-out bar | `live_rip/profile_dropdown.html`: `viewBox="0 0 24 24"` `<polyline points="6 9 12 15 18 9">` | `web/ui/accounts/accounts.js:L804`, `web/ui/sidebar/sidebar.js:L700`, `web/astro/src/components/menus_dropdowns.mjs:L379`, `src/uikit/accounts/csg_uikit_accounts.c:L696` | Renders aggressive `? Sign in Guest` instead of `Darcy Reed . Guest` |
| `send` / `arrow_forward` | ID #12 (`send-button`): `16x16` `vb="0 -960 960 960"` `M665.08-450H180...` | Verify in `composer.js` | Ensure exact `16x16` arrow path, not stroked custom arrow |

### 4.3 Verbatim `live_rip` Icon Table (All 69 Unique SVGs from 998 Occurrences)

| ID | Size | `viewBox` | Fill / Stroke | Surfaces | Labels / Context | Verbatim `<path d="...">` (first path) |
| ---: | :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `14x14` | `0 -960 960 960` | `currentColor/-` | automations, settings, usage | sidecar-create-with-prompt | `M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z` |
| 2 | `14x14` | `0 -960 960 960` | `currentColor/-` | automations, aux_panel, chat_thread | Add Context7, Add Dynatrace | `M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z` |
| 3 | `16x16` | `0 -960 960 960` | `currentColor/-` | automations, sidebar | automations-button | `M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z` |
| 4 | `18x18` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, header | More actions for Android CLI, More | `M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z` |
| 5 | `18x18` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, header |  | `M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z` |
| 6 | `16x16` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, composer | A ho | `M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z` |
| 7 | `14x14` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, composer | Close, holiday-hat-close-button | `M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z` |
| 8 | `16x16` | `0 -960 960 960` | `currentColor/-` | aux_panel, composer | cantseegravity | `M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z` |
| 9 | `14x14` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, composer |  | `M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z` |
| 10 | `14x14` | `0 -960 960 960` | `currentColor/-` | aux_panel, composer | environment-selector-trigger | `M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z` |
| 11 | `14x14` | `0 -960 960 960` | `currentColor/-` | aux_panel, chat_thread, composer |  | `M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z` |
| 12 | `16x16` | `0 -960 960 960` | `currentColor/-` | aux_panel, composer | send-button | `M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z` |
| 13 | `18x18` | `0 -960 960 960` | `currentColor/-` | aux_panel |  | `M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z` |
| 14 | `18x18` | `0 -960 960 960` | `currentColor/-` | chat_thread |  | `M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z` |
| 15 | `32x32` | `0 -960 960 960` | `currentColor/-` | chat_thread, settings, usage | send-button-loading | `M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z` |
| 16 | `16x16` | `0 -960 960 960` | `currentColor/-` | chat_thread | Review | `M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z` |
| 17 | `16x16` | `0 -960 960 960` | `currentColor/-` | chat_thread | Files | `M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z` |
| 18 | `14x14` | `0 -960 960 960` | `currentColor/-` | chat_thread, context_menus, ssh_footer | Cross-project message | `M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z` |
| 19 | `16x16` | `0 -960 960 960` | `currentColor/-` | chat_thread, context_menus | Stop Subagent | `M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z` |
| 20 | `16x16` | `0 0 24 24` | `none/-` | chat_thread | Terminal | `M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z` |
| 21 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, titlebar_more_menu | Rename | `M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z` |
| 22 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, titlebar_more_menu | Unpin | `M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z` |
| 23 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, titlebar_more_menu | Mark Unread | `M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z` |
| 24 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus | Open in New Tab | `M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z` |
| 25 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, ssh_footer, titlebar_more_menu | Copy | `M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z` |
| 26 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, ssh_footer, titlebar_more_menu |  | `M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z` |
| 27 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, titlebar_more_menu | Split | `M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z` |
| 28 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, sidebar, titlebar_more_menu | conversation-archive-button | `M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z` |
| 29 | `16x16` | `0 -960 960 960` | `currentColor/-` | context_menus, settings, usage | Remove shortcut Alt+Shift+P for Pi | `M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z` |
| 30 | `14x14` | `0 -960 960 960` | `currentColor/-` | dropdowns |  | `M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z` |
| 31 | `100%x100%` | `` | `none/-` | plugins |  | `(no path)` |
| 32 | `16x16` | `0 -960 960 960` | `currentColor/-` | plugins |  | `M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z` |
| 33 | `16x16` | `0 -960 960 960` | `currentColor/-` | plugins | marketplace-filter-button | `M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700H790q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z` |
| 34 | `16x16` | `0 -960 960 960` | `currentColor/-` | plugins, sidebar | plugins-button | `M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z` |
| 35 | `-` | `0 0 40 40` | `currentColor/-` | plugins |  | `(no path)` |
| 36 | `14x14` | `0 0 24 24` | `none/currentColor` | profile_dropdown |  | `(no path)` |
| 37 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z` |
| 38 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M387.69-100L372.46-221.85q-16.08-5.38-32.96-15.08t-30.19-20.77L196.46-210L104.16-370l97.61-73.77q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27L104.16-590l92.31-159.23l112.46,47.31q14.46-11.46 30.89-20.96t32.27-15.27L387.69-860H572.31l15.23,122.23q18,6.54 32.58,15.27t29.42,20.58l114-47.31L855.84-590l-99.15,74.92q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27L854.46-370L762.15-210L649.54-258.08q-14.85,11.85-30.31,20.96t-31.69,14.88L572.31-100H387.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z` |
| 39 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M479.23-100q-77.77,0-146.92-29.96T211.54-211.54T129.96-332.5T100-480q0-79.15 30.77-148.5t83.58-120.65t123.54-81.08T488.77-860q75,0 142.15,25.58t117.96,70.81t80.96,107.5T860-521.08q0,103.85-61.73,162.46T640-300H567.54q-17.08,0-27.31,11.15T530-262.46q0,18.54 15,38.54T560-178q0,39.61-21.92,58.81T479.23-100ZM480-480ZM295.69-464.31Q310-478.62 310-500t-14.31-35.69T260-550t-35.69,14.31T210-500t14.31,35.69T260-450t35.69-14.31Zm120-160Q430-638.62 430-660t-14.31-35.69T380-710t-35.69,14.31T330-660t14.31,35.69T380-610t35.69-14.31Zm200,0Q630-638.62 630-660t-14.31-35.69T580-710t-35.69,14.31T530-660t14.31,35.69T580-610t35.69-14.31Zm120,160Q750-478.62 750-500t-14.31-35.69T700-550t-35.69,14.31T650-500t14.31,35.69T700-450t35.69-14.31ZM479.23-160q9.77,0 15.27-4.81T500-178q0-14-15-31.46t-15-54.69q0-42.77 29-69.31T570-360h70q70.62,0 115.31-41.38T800-521.08q0-121.38-93.08-200.15T488.77-800q-137.15,0-232.96,93T160-480q0,133 93.5,226.5T479.23-160Z` |
| 40 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM480-640ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Zm58.5-361.5Q520-503 520-520V-760q0-17-11.5-28.5T480-800t-28.5,11.5T440-760v240q0,17 11.5,28.5T480-480t28.5-11.5Z` |
| 41 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M172.31-220Q142-220 121-241t-21-51.31V-667.69Q100-698 121-719t51.31-21H787.69Q818-740 839-719t21,51.31v375.38Q860-262 839-241t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-667.69q0-4.62-3.85-8.46T787.69-680H172.31q-4.62,0-8.46,3.85T160-667.69v375.38q0,4.62 3.85,8.46t8.46,3.85Zm152.31-44.62H635.38v-70.77H324.62v70.77Zm-120-120h70.77v-70.77H204.62v70.77Zm120,0h70.77v-70.77H324.62v70.77Zm120,0h70.77v-70.77H444.62v70.77Zm120,0h70.77v-70.77H564.62v70.77Zm120,0h70.77v-70.77H684.62v70.77Zm-480-120h70.77v-70.77H204.62v70.77Zm120,0h70.77v-70.77H324.62v70.77Zm120,0h70.77v-70.77H444.62v70.77Zm120,0h70.77v-70.77H564.62v70.77Zm120,0h70.77v-70.77H684.62v70.77ZM160-280q0,0 0-3.85t0-8.46V-667.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v375.38q0,4.62 0,8.46t0,3.85Z` |
| 42 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M180-204.62v-60h72.31V-563.08q0-80.69 49.81-142.69T430-785.08V-810q0-20.83 14.57-35.42T479.95-860t35.43,14.58T530-810v24.92q78.08,17.31 127.88,79.31t49.81,142.69v298.46H780v60H180ZM480-497.69ZM479.93-92.31q-29.85,0-51.05-21.24t-21.19-51.07H552.31q0,29.92-21.26,51.11T479.93-92.31ZM312.31-264.61H647.69V-563.08q0-69.46-49.12-118.58T480-730.77T361.42-681.65T312.31-563.08v298.46Z` |
| 43 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M100-140v-60H860v60H100Zm40-115.38V-500H240v244.61H140Zm193.08,0V-700h100v444.61h-100Zm193.46,0V-580h100v324.61h-100Zm193.46,0V-820H820v564.61H720Z` |
| 44 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z` |
| 45 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96ZM480-160.85q30.62-40.62 51.54-81.92t34.08-90.31H394.38q13.92,50.54 34.46,91.85T480-160.85Zm-77.46-11q-23-33-41.31-75.04t-28.46-86.19H197.08q31.69,62.31 85,104.69t120.46,56.54Zm154.92,0Q624.61-186 677.92-228.38t85-104.69H627.23q-12.08,44.54-30.39,86.58t-39.39,74.65ZM171.92-393.08H320.62q-3.77-22.31-5.46-43.73T313.46-480t1.69-43.19t5.46-43.73H171.92q-5.77,20.38-8.85,42.38T160-480t3.08,44.54t8.85,42.38Zm208.69,0H579.39q3.77-22.31 5.46-43.35T586.54-480t-1.69-43.58t-5.46-43.35H380.61q-3.77,22.31-5.46,43.35T373.46-480t1.69,43.58t5.46,43.35Zm258.77,0H788.08q5.77-20.38 8.85-42.38T800-480t-3.08-44.54t-8.85-42.38H639.38q3.77,22.31 5.46,43.73T646.54-480t-1.69,43.19t-5.46,43.73ZM627.23-626.92H762.92Q730.85-690 678.5-731.62T557.46-788.54q23,34.92 40.92,76.39t28.85,85.23Zm-232.85,0H565.62q-13.92-50.15-35.04-92.42T480-799.15q-29.46,37.54-50.58,79.81t-35.04,92.42Zm-197.31,0H332.77q10.92-43.77 28.85-85.23t40.92-76.39q-69.08,15.31-121.23,57.12t-84.23,104.5Z` |
| 46 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z` |
| 47 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M480-371.54q13.92,0 23.11-9.19t9.19-23.11t-9.19-23.11T480-436.15t-23.11,9.19t-9.19,23.11t9.19,23.11T480-371.54ZM450-510.77h60V-752.31H450v241.54ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z` |
| 48 | `20x20` | `0 -960 960 960` | `currentColor/-` | settings, usage | Refresh quota and credits data, se | `M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z` |
| 49 | `18x18` | `0 -960 960 960` | `currentColor/-` | settings, usage | Knowledge Work | `M172.31-140Q142-140 121-161t-21-51.31V-627.69Q100-658 121-679t51.31-21H340v-67.69Q340-798 361-819t51.31-21H547.69Q578-840 599-819t21,51.31V-700H787.69Q818-700 839-679t21,51.31v415.38Q860-182 839-161t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-627.69q0-4.62-3.85-8.46T787.69-640H172.31q-4.62,0-8.46,3.85T160-627.69v415.38q0,4.62 3.85,8.46t8.46,3.85ZM400-700H560v-67.69q0-4.62-3.85-8.46T547.69-780H412.31q-4.62,0-8.46,3.85T400-767.69V-700ZM160-200q0,0 0-3.85t0-8.46V-627.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z` |
| 50 | `18x18` | `0 -960 960 960` | `currentColor/-` | settings, usage | Software Engineering | `M732.85-103.31q-6.23-2.31-11.85-7.92L519.31-312.54q-5.62-5.62-7.92-11.85t-2.31-13.46t2.31-13.46t7.92-11.85l75.77-75.77q5.62-5.62 11.85-7.92t13.46-2.31t13.46,2.31t11.85,7.92L847.38-237.23q5.62,5.62 7.92,11.85t2.31,13.46t-2.31,13.46t-7.92,11.85l-75.77,75.38q-5.62,5.62-11.85,7.92T746.31-101t-13.46-2.31Zm13.46-66.15l42.46-42.46L621-379.69l-42.46,42.46L746.31-169.46ZM198.92-103q-6.54-2.62-12.15-8.23L111.62-186q-5.62-5.62-8.23-12.15t-2.62-13.77t2.62-13.65t8.23-12.04L320.54-446.54h84.23L437.23-479L269.92-646.31h-57l-111-111l99.15-99.15l111,111v57L479.38-521.15L597.69-639.46l-58.39-58.39l50.61-50.61H488.08l-22.23-21.85L593.61-898.08l21.85,21.85V-774l50.61-50.61L816.54-674.92q15.85,15.46 23.88,35.23t8.04,41.85q0,19.38-6.69,37.35t-19.46,32.65l-83.46-83.46l-56.38,56.38l-42.38-42.38L446.54-403.77v84.38L238-111.23q-5.62,5.62-11.85,8.23t-13.46,2.62T198.92-103Zm13.77-66.84L396.16-353.31v-42.46H353.69L170.23-212.31l42.46,42.46Zm0,0l-42.46-42.46l21.54,20.92l20.92,21.54Zm533.61,0.38l42.46-42.46l-42.46,42.46Z` |
| 51 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M450-290h60V-520H450v230Zm52.92-307.75q9.38-9.29 9.38-23.02t-9.29-23.02T480-653.07t-23.02,9.29t-9.29,23.02t9.38,23.02T480-588.46t22.92-9.29ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z` |
| 52 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z` |
| 53 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M263.85-140v-70.77l35.38-35.38H172.31q-30.31,0-51.31-21t-21-51.31V-747.69Q100-778 121-799t51.31-21H787.69Q818-820 839-799t21,51.31v429.23q0,30.31-21,51.31t-51.31,21H660.77l35.38,35.38V-140H263.85ZM172.31-306.15H787.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T787.69-760H172.31q-4.62,0-8.46,3.85T160-747.69v429.23q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-747.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v429.23q0,4.62 0,8.46t0,3.85Z` |
| 54 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M565-395q35-35 35-85t-35-85t-85-35t-85,35t-35,85t35,85t85,35t85-35ZM352.54-352.54Q300-405.08 300-480t52.54-127.46T480-660t127.46,52.54T660-480T607.46-352.54T480-300T352.54-352.54ZM200-450H50v-60H200v60Zm710,0H760v-60H910v60ZM450-760V-910h60v150H450Zm0,710V-200h60V-50H450ZM262.92-656.92l-93.69-90.46l42.38-44.38l90.23,92.69l-38.92,42.15ZM748.38-168.23l-90.85-93.31l39.54-41.54l93.69,90.46l-42.38,44.38ZM656.92-697.08l90.46-93.69l44.38,42.38l-92.69,90.23l-42.15-38.92ZM168.23-211.62l93.31-90.85l40.77,39.54l-90.08,94.08l-44-42.77ZM480-480Z` |
| 55 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M481.15-140q-141.67,0-240.83-99.17T141.16-480q0-135.77 92.11-232.88T458.84-818.08q8.61,0 16.92,0.62t16.31,1.85Q461.46-787 443.31-746.46T425.15-660q0,98.33 68.83,167.17T661.15-424q46.54,0 86.77-18.15t68.46-48.77q1.23,8 1.85,16.31t0.62,16.92q-7.69,133.46-104.81,225.57T481.15-140Zm0-60q88,0 158-48.5t102-126.5q-20,5-40,8t-40,3q-123,0-209.5-86.5T365.15-660q0-20 3-40t8-40q-78,32-126.5,102t-48.5,158q0,116 82,198t198,82Zm-10-270Z` |
| 56 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z` |
| 57 | `14x14` | `0 -960 960 960` | `currentColor/-` | settings, usage |  | `M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z` |
| 58 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, usage | Attach a screenshot (optiona | `M706.92-334.23q0,97.46-67.81,165.85T474.23-100q-97.46,0-165.46-68.38t-68-165.85V-693.85q0-69.23 48.08-117.69T406.15-860t117.31,48.46t48.08,117.69v340.38q0,40.61-28.35,69.35t-68.96,28.73t-69.35-28.54t-28.73-69.54V-704.61h60v351.15q0,16.08 10.81,27.08t26.89,11t26.89-11t10.81-27.08V-694.23q-0.62-44.31-30.85-75.04T406.15-800t-74.85,30.92t-30.54,75.23v359.61q-0.62,72.54 50.15,123.38T474.23-160q71.54,0 121.5-50.85t51.19-123.38V-704.61h60v370.38Z` |
| 59 | `16x16` | `0 -960 960 960` | `currentColor/-` | settings, ssh_footer, usage | settings-button | `M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z` |
| 60 | `-` | `0 0 16 16` | `currentColor/-` | settings, usage | Attach Antigravity server lo | `M12.207 4.793a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0l-2-2a1 1 0 011.414-1.414L6.5 9.086l4.293-4.293a1 1 0 011.414 0z` |
| 61 | `16x16` | `0 -960 960 960` | `currentColor/-` | sidebar | customize-sidebar-button | `M458.62-138.63Q450-147.25 450-160V-320q0-12.75 8.63-21.37T480.01-350t21.37,8.62T510-320v50H800q12.75,0 21.37,8.63T830-239.99t-8.62,21.37T800-210H510v50q0,12.75-8.63,21.37T479.99-130t-21.37-8.62ZM160-210q-12.75,0-21.37-8.63T130-240.01t8.62-21.37T160-270H320q12.75,0 21.37,8.63T350-239.99t-8.62,21.37T320-210H160ZM298.62-378.63Q290-387.25 290-400v-50H160q-12.75,0-21.37-8.63T130-480.01t8.62-21.37T160-510H290v-50q0-12.75 8.63-21.37T320.01-590t21.37,8.62T350-560v160q0,12.75-8.63,21.37T319.99-370t-21.37-8.62ZM480-450q-12.75,0-21.37-8.63T450-480.01t8.62-21.37T480-510H800q12.75,0 21.37,8.63T830-479.99t-8.62,21.37T800-450H480ZM618.62-618.63Q610-627.25 610-640V-800q0-12.75 8.63-21.37T640.01-830t21.37,8.62T670-800v50H800q12.75,0 21.37,8.63T830-719.99t-8.62,21.37T800-690H670v50q0,12.75-8.63,21.37T639.99-610t-21.37-8.62ZM160-690q-12.75,0-21.37-8.63T130-720.01t8.62-21.37T160-750H480q12.75,0 21.37,8.63T510-719.99t-8.62,21.37T480-690H160Z` |
| 62 | `16x16` | `0 0 16 16` | `none/currentColor` | sidebar |  | `M3.7 5.2L6.7 8L3.7 10.8` |
| 63 | `16x16` | `0 0 24 24` | `none/-` | sidebar | sidebar-add-project-button | `M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z` |
| 64 | `16x16` | `0 -960 960 960` | `currentColor/-` | ssh_footer | Good response | `M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z` |
| 65 | `16x16` | `0 -960 960 960` | `currentColor/-` | ssh_footer | Bad response | `M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z` |
| 66 | `16x16` | `0 -960 960 960` | `currentColor/-` | ssh_footer |  | `M288.08-220v-60H575.15q62.62,0 107.77-41.35t45.15-102.12T682.92-525.39T575.15-566.54H294.31L405.61-455.23l-42.15,42.15L180-596.54L363.46-780l42.15,42.15L294.31-626.54H575.15q87.77,0 150.34,58.58t62.58,144.5T725.5-278.77T575.15-220H288.08Z` |
| 67 | `16x16` | `0 -960 960 960` | `currentColor/-` | ssh_footer |  | `M450-180V-665.08L222.15-437.23L180-480L480-780L780-480l-42.15,42.77L510-665.08V-180H450Z` |
| 68 | `16x16` | `0 -960 960 960` | `currentColor/-` | ssh_footer |  | `M450-780v485.08L222.15-522.77L180-480L480-180L780-480l-42.15-42.77L510-294.92V-780H450Z` |
| 69 | `16x16` | `0 -960 960 960` | `currentColor/-` | usage | The operation timed out afte | `M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z` |

---

## 5. Complete Menu & Submenu Inventory

### 5.1 Profile Bar & Account Menu (`live_rip/profile_dropdown.html` + `antigravity-patch/live.css`)

- **Sidebar Trigger (`#agy-sidebar-profile-bar`)**:
  - Layout: `display: flex; flex-direction: row; align-items: center; gap: 8px; padding: 6px 10px; min-height: 36px; width: 100%; border-radius: 8px; border: 0; background: transparent;`
  - Signed-in: `Darcy Reed` + ` . Ultra` + right chevron (`14x14` `viewBox="0 0 24 24"` polyline `6 9 12 15 18 9`).
  - Signed-out spec: **`Darcy Reed` + ` . Guest`** (NO `?` badge, NO aggressive `Sign in Guest` CTA button).
- **Account Popover (`#agy-account-menu`, `role="menu"`)**:
  - Geometry: `position: fixed; left: 8px; bottom: 52px; min-width: 248px; max-width: 290px; padding: 6px; border-radius: 10px; z-index: 2147483000; border: 1px solid var(--border); box-shadow: 0 12px 36px rgba(0,0,0,0.34), 0 2px 8px rgba(0,0,0,0.2);`
  - Plan tokens: `--agy-plan-ultra: #c58af9`, `--agy-plan-pro: #8ab4f8`, `--agy-plan-max: #f6ad55`, `--agy-plan-enterprise: #6dd58c`, `--agy-plan-standard: #a8c7fa`. Ring tokens: ok `#34a853`, warn `#f9ab00`, low `#ea4335`.
  - Header (`.agy-menu-compact-head`): `padding: 8px 10px 6px; gap: 6px;` -> `Darcy Reed` + ` . Ultra` (`data-plan="ultra"`).
  - Divider (`.agy-m3-divider`): `height: 1px; margin: 4px 0; background: var(--border);`
  - Group 1 (`.agy-menu-compact-list`): `Accounts`, `View Usage >` (submenu `.agy-menu-usage-submenu`, `data-agy-usage-host="sidebar-menu"`), `Multi-Monitor >` (submenu), `Tabs & Sidebar >` (value `Top` / `Bottom` / `Off`, submenu with `Browser Tabs (Pinned)` check item).
  - Divider.
  - Group 2: `Appearance`, `Settings`, `SSH / Remote`.
  - Item geometry (`.agy-menu-item`): `height: 36px; padding: 0 10px; border-radius: 8px; font-size: 13px; gap: 10px;`. Hover / `[aria-expanded="true"]`: `color-mix(in srgb, var(--agy-theme-fg, #ffffff) 10%, transparent)`.
  - Submenu geometry (`.agy-menu-submenu`): `position: absolute; top: -6px; left: calc(100% + 6px); min-width: 216px; padding: 6px; border-radius: 12px; z-index: 2147483010; box-shadow: 0 12px 32px rgba(0,0,0,0.36);`.

### 5.2 Conversation Context Menu (`live_rip/context_menus.html`)
- Container: `.agy-overlay.surface-glass.bg-card.rounded-[10px].border.border-border.shadow-md.min-w-[160px].p-1.gap-px`
- Item classes: `.agy-overlay-item.text-compact.rounded-md.py-1.px-2.gap-1.5` (with `pl-1.5` when leading icon present). Hover: `data-[highlighted]:bg-secondary data-[highlighted]:text-foreground`.
- Items: `Rename`, `Unpin`, `Mark Unread`, `Open in New Tab`, `Copy >` (`Conversation Name`, `Conversation ID`, `Project Name`), `Fork >` (`Fork in Current Folder`), `Split >` (`Split Right`, `Split Down`), `Stop`, `Archive`, `Delete`.

### 5.3 Titlebar More Menu (`live_rip/titlebar_more_menu.html`)
- Same `.agy-overlay.surface-glass` shell with `min-w-[180px]`.
- Items: `Rename`, `Unpin`, `Mark Unread`, `Archive`, `Split`, `Copy`, `Fork`, `Plugins`.

### 5.4 Sort By / Sidebar Dropdown (`live_rip/dropdowns.html`)
- `.agy-overlay.surface-glass.!w-56`, header `Sort By` (`text-sm px-2 pb-1 text-muted-foreground font-medium`), radio items including `Last Updated`.

### 5.5 Environment Picker Popover (`This Computer` / `Remote`, `live.js:L24340-24535` + screenshot left)
- Trigger: `[data-testid="environment-selector-trigger"]` with monitor+stand icon (`M85.39-150.77...`) + label (`This Computer` / `Local Checkout`) + down chevron.
- Option 1: `This Computer` / subtitle `Runs on this machine` + trailing check icon.
- Option 2: `Remote` / subtitle `Runs in a cloud environment` (cloud icon).
- Divider -> Section `Running Environments` (empty: `Loading...` or `No running environments`).
- Divider -> Section `Profiles` (empty: `Loading...`).
- Divider -> Action `Manage Environments...` (`data-testid="agy-env-picker-manage"`, sliders icon, trailing right chevron).

### 5.6 Composer Menus (`live_rip/composer.html` & `live_rip/slash_menu.html`)
- **Add Context (`+`, `[data-testid="add-context-button"]`)**: Files, folders, `@` mention, `/` actions, web/Drive.
- **Model Picker (`[data-testid="model-selector-trigger"]`)**: Grouped by family + nested **Reasoning Effort** submenu (`data-testid="agy-model-selector-effort-info"`, tooltip `Controls how much thinking the model uses before answering.`).
- **Permissions Preset (`[data-testid="permissions-selector-trigger"]`)**: `Turbo` (current in `live_rip/composer.html`), `Auto`, `Strict`/`Lock` (shield icons).
- **Slash & `@` Typeahead (`[role="listbox" aria-label="Typeahead menu"]`)**: Empty shell in `live_rip/slash_menu.html` (4 matched roots).

### 5.7 App Logo / Window Menu (`app.asar dist/menu.js`)
- Labels observed in `dist/menu.js`: `New Window`, `Zoom In` (with Zoom submenu / roles), `Docs`, `Connect to WSL`, `Reopen Locally`.
- Note: `live_rip/logo_dropdown.html` and `live_rip/browser_tabstrip.html` are 0 bytes (not captured in the 2026-12-25 rip); recapture before claiming pixel parity on those two popups.

---

## 6. Brutally Honest Audit: All 39 `web/ui/` Directories & All 32 `src/uikit/` Directories

### 6.1 `web/ui/` (39 Directories)

| Directory | Code Files | Code Lines | Other Files | Other Lines | WASM/uikit Refs | Honest Verdict | Exact Defects |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- | :--- |
| `accounts` | 8 | 5,434 | 2 | 106 | 3 | **WRONG ICONS / JS-COUPLED** | accounts.js:L804 renders 'Sign in' + 'Guest'; usage_modal.js:L52-59 embeds muddy 5-path rainbow Gemini SVG; 1,584L profile_dropdown.js JS DOM |
| `agents` | 3 | 2,484 | 1 | 43 | 1 | **PARTIAL / JS-COUPLED** | 1,304L agents.js JS DOM; 2 rainbow/Gemini hits in agents.js:L184-192 and index.html:L101,148; not wired to csg_uikit_agents WASM |
| `assets` | 28 | 218,444 | 314 | 42,855 | 4 | **PARTIAL** | 342 files (28 code / 314 data); duplicates compiled_tailwind.css + live.css + jetbox.css across assets/css and assets/css/upstream |
| `automations` | 4 | 3,349 | 1 | 61 | 1 | **JS-COUPLED** | 1,764L automations.js JS DOM; automations.js:L43 duplicates monitor icon path; no WASM link |
| `brand` | 8 | 2,268 | 68 | 4,597 | 1 | **WRONG ICONS** | family-gemini.svg has 5-path rainbow #EA4335/#FBBC04/#34A853/#4285F4; family-aistudio.svg has #4285f4->#9b72cb; brand-sprite.svg bakes rainbow on lines 3,52,56 |
| `browser` | 4 | 2,656 | 1 | 305 | 0 | **JS-COUPLED** | 1,349L browser_actuator.js; standalone surface, no WASM link to csg_uikit_browser.c |
| `chat` | 12 | 41,839 | 1 | 1,298 | 2 | **SHIT / HALF-BAKED** | 6,763L monolithic chat_renderer.js + 3 redundant copied CSS bundles (30,256L); live.css L4146-6556 rainbow rules; minimal wasm client |
| `chrome` | 5 | 2,621 | 1 | 49 | 1 | **PARTIAL** | tabstrip_wincontrols.mjs & threads_ribbon.mjs usable; chrome_controller.js (841L) JS-coupled |
| `composer` | 8 | 37,654 | 1 | 89 | 2 | **WRONG ICONS / JS-COUPLED** | 4,656L monolith composer.js; L2929-2940 constructs muddy 5-path rainbow Gemini SVG; L2971 misnames computer icon as 'branch'; L2980 hand-draws 16x16 circles instead of call_split; 3 copied CSS bundles (30,256L); only snow particle WASM (22 KB) actually ships |
| `dialogs` | 4 | 2,782 | 1 | 52 | 2 | **JS-COUPLED** | dialogs_registry.js (966L) + qr_sync_modal.js (1,051L) JS DOM; no WASM link |
| `editor` | 6 | 2,952 | 0 | 0 | 3 | **JS-COUPLED** | diff_engine.js (1,431L) + editor_renderer.js (1,236L) JS DOM |
| `extracted` | 4 | 1,541 | 0 | 0 | 1 | **PARTIAL** | review_and_aux_tabs.js (974L) + astro_surface_bridge.js (174L); bridge layer only |
| `firejail` | 1 | 2,592 | 0 | 0 | 0 | **SHIT / HALF-BAKED** | 2,592L monolithic firejail_layer.js with no matching src/uikit/firejail/ C11 directory; SSH: devbox uses wrong monitor icon without stand |
| `footer` | 7 | 30,912 | 1 | 48 | 1 | **JS-COUPLED** | footer.js (414L) + 3 redundant copied CSS bundles (30,256L); no WASM link |
| `grid` | 3 | 1,818 | 0 | 0 | 0 | **JS-COUPLED** | grid_tree.js (803L) + grid_append.css (942L); duplicates grid-a/grid-b concepts |
| `grid-a` | 3 | 1,516 | 1 | 53 | 0 | **JS-COUPLED** | 694L grid_a_layout.js; overlapping split-grid prototype |
| `grid-b` | 4 | 1,419 | 1 | 364 | 0 | **JS-COUPLED** | 783L grid_b_runtime.js; overlapping split-grid prototype |
| `header` | 8 | 31,770 | 0 | 0 | 1 | **JS-COUPLED** | header_tabs.js (366L) + ribbon_renderer.mjs (262L) + 3 redundant copied CSS bundles (30,256L) |
| `hot` | 1 | 612 | 0 | 0 | 1 | **PARTIAL** | csg_hot_bridge.js (599L) actually loads dist/web/csg_hot.wasm (53 KB); HMR bridge only |
| `ipc` | 4 | 994 | 1 | 2,319 | 1 | **PARTIAL** | ipc_bridge.js (304L) + 2,319L ipc_channel_table.json; JS side only |
| `kali` | 4 | 493 | 0 | 0 | 0 | **PARTIAL** | Small 493L total surface (kali.js 212L); no WASM link to csg_uikit_kali.c |
| `mcp` | 10 | 35,026 | 0 | 0 | 2 | **WRONG ICONS / JS-COUPLED** | mcp_data.js has 5 rainbow hits (L96,115,134,173,211); 3 redundant copied CSS bundles (30,256L) |
| `menus` | 13 | 36,658 | 25 | 46,558 | 4 | **WRONG ICONS / JS-COUPLED** | menu_icons.js:L35 bakes 5-path rainbow gemini_family; L38 computer path M55.39 differs from live_rip M85.39; context_menus.js:L150-151 color swatches; 3 redundant copied CSS bundles (30,256L) |
| `mobile` | 2 | 2,651 | 0 | 0 | 0 | **SHIT / HALF-BAKED** | 2 files (2,651L); no matching src/uikit/mobile/ C11 directory |
| `modelpop` | 6 | 4,420 | 0 | 0 | 1 | **WRONG ICONS / JS-COUPLED** | brand_family_svgs.js lines 10,15,32,35,39,40 ALL emit 5-path muddy rainbow (even aistudio overwritten!); modelpop.js:L55-59 duplicates rainbow defs; no WASM link |
| `mods` | 5 | 1,232 | 1 | 49 | 2 | **PARTIAL** | 5 files (1,232L); JS glue around mods-port |
| `motion` | 3 | 2,948 | 3 | 6,067 | 0 | **PARTIAL** | holiday_snow.js (1,626L) + motion.css (1,228L); seasonal snow logic coupled in JS |
| `onboarding` | 6 | 31,061 | 0 | 0 | 0 | **JS-COUPLED** | onboarding_flow.js (597L) + 3 redundant copied CSS bundles (30,256L) |
| `orchestrator` | 5 | 1,128 | 1 | 31 | 1 | **PARTIAL** | orchestrator_bridge.js (551L) + compare_devbox_dom.mjs (317L) |
| `ports` | 50 | 17,501 | 9 | 3,809 | 13 | **PARTIAL** | 50 code files (17,501L); most active C11/WASM experiment area (13 files ref wasm/uikit) |
| `pwa` | 6 | 1,182 | 12 | 1,318 | 2 | **PARTIAL** | Small 1,182L code + 12 icon/asset files; manifest + service worker |
| `remote` | 2 | 1,097 | 0 | 0 | 0 | **WRONG ICONS / JS-COUPLED** | remote_surface.js:L19 uses M55.39 computer icon instead of live_rip M85.39; no test in src/uikit/remote |
| `settings` | 8 | 40,614 | 22 | 26,670 | 2 | **SHIT / HALF-BAKED** | 6,339L monolithic settings_modal.js + 1,394L settings_data.js + 3 redundant copied CSS bundles (30,256L) + 22 captures |
| `shell` | 5 | 17,205 | 0 | 0 | 2 | **WRONG ICONS / SHIT / HALF-BAKED** | 13,244L monolithic shell_hydrate.js! build_shell.mjs:L31 bakes 5-path rainbow Gemini SVG; shell_hydrate.js:L2971 bakes rainbow Gemini SVG; L9709,L9718 rewrite 'Sign in'/'Guest' post-paint to Darcy Reed/Ultra (flash of wrong bar!) |
| `shortcuts` | 4 | 2,980 | 3 | 2,379 | 1 | **JS-COUPLED** | 2,348L shortcuts_dispatcher.js; standalone JS dispatcher |
| `sidebar` | 8 | 33,856 | 0 | 0 | 3 | **WRONG ICONS / JS-COUPLED** | 2,578L sidebar.js; L700 falls back to 'Sign in' instead of 'Darcy Reed . Guest'; 3 redundant copied CSS bundles (30,256L) |
| `tabs` | 1 | 853 | 0 | 0 | 0 | **PARTIAL** | Single file tab_prewarm.mjs (853L); no matching src/uikit/tabs/ |
| `terminal` | 13 | 39,501 | 0 | 0 | 5 | **JS-COUPLED** | hotbox_panel.js (3,291L) + overview_panel.js (1,707L) + terminal.js (1,188L) + 3 redundant copied CSS bundles (30,256L) |
| `upstream_host` | 2 | 1,005 | 1 | 49 | 1 | **PARTIAL** | upstream_chat_host.js (953L); proxy host wrapper |
| **TOTAL (39 dirs)** | **278** | **667,068** | **472** | **139,169** | - | - | ~302,560L are duplicated CSS (`compiled_tailwind.css` x12, `live.css` x12, `jetbox.css` x11) |

### 6.2 `src/uikit/` (32 Directories on Disk, 75,916 Total Lines)

| Directory | `.c` Files | `.c` Lines | `.h` Files | `.h` Lines | Test `.c` | Test Lines | Other | CMake | Makefile | Honest Status |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :--- |
| `accounts` | 2 | 1,387 | 2 | 429 | 1 | 397 | 0 | N | N | WRONG DEFAULT (L696 'Sign in'/'Free' not Guest), UNLINKED |
| `agents` | 1 | 775 | 1 | 308 | 1 | 169 | 0 | N | N | WRONG ICONS (L637-639 rainbow Gemini), UNLINKED |
| `assets` | 1 | 113 | 1 | 132 | 1 | 153 | 1 | Y | N | PARTIAL (in CMake, native only - not in WASM) |
| `automations` | 1 | 682 | 1 | 237 | 1 | 116 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `brand` | 1 | 130 | 1 | 121 | 1 | 120 | 1 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `browser` | 2 | 1,105 | 2 | 364 | 2 | 323 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `chat` | 1 | 393 | 1 | 69 | 1 | 100 | 0 | Y | N | PARTIAL (in CMake, native only - not in WASM) |
| `chrome` | 1 | 512 | 1 | 238 | 1 | 135 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `composer` | 2 | 983 | 1 | 221 | 1 | 171 | 1 | Y | Y | PARTIAL (in Makefile/WASM pipeline) |
| `dialogs` | 1 | 548 | 1 | 240 | 1 | 106 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `editor` | 1 | 337 | 1 | 88 | 1 | 115 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `footer` | 1 | 841 | 1 | 223 | 1 | 142 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `grid` | 3 | 2,192 | 3 | 605 | 3 | 537 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `header` | 1 | 408 | 1 | 150 | 1 | 141 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `ipc` | 1 | 482 | 1 | 206 | 1 | 168 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `kali` | 1 | 723 | 1 | 252 | 1 | 214 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `mcp` | 1 | 911 | 1 | 283 | 1 | 157 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `menus` | 3 | 907 | 3 | 259 | 3 | 255 | 0 | Y | N | PARTIAL (in CMake, native only - not in WASM) |
| `modelpop` | 1 | 950 | 1 | 256 | 1 | 200 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `mods` | 1 | 788 | 1 | 196 | 1 | 155 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `motion` | 1 | 171 | 1 | 140 | 1 | 142 | 1 | Y | N | PARTIAL (in CMake, native only - not in WASM) |
| `onboarding` | 1 | 840 | 1 | 301 | 1 | 196 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `orchestrator` | 1 | 80 | 1 | 53 | 1 | 26 | 0 | N | N | TINY (80L), UNLINKED |
| `ports` | 13 | 7,190 | 11 | 2,084 | 11 | 1,625 | 3 | Y | Y | PARTIAL (in Makefile/WASM pipeline) |
| `pwa` | 1 | 165 | 1 | 91 | 1 | 100 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `qr` | 1 | 84 | 1 | 51 | 1 | 21 | 0 | Y | N | TINY (84L), IN CMAKE |
| `remote` | 1 | 87 | 1 | 37 | 0 | 0 | 0 | Y | Y | STUB (87L, no test), IN MAKEFILE |
| `settings` | 1 | 716 | 1 | 294 | 1 | 225 | 0 | Y | N | PARTIAL (in CMake, native only - not in WASM) |
| `shell` | 2 | 1,334 | 2 | 169 | 1 | 88 | 6 | Y | Y | PARTIAL (in Makefile/WASM pipeline) |
| `shortcuts` | 1 | 415 | 1 | 163 | 1 | 226 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `sidebar` | 1 | 620 | 1 | 240 | 1 | 169 | 0 | N | N | DEAD / UNLINKED C11 (unit-test only) |
| `terminal` | 2 | 1,092 | 2 | 305 | 1 | 264 | 0 | Y | N | PARTIAL (in CMake, native only - not in WASM) |

Built WASM artifacts currently in repo:
- `dist/web/cantseegravity.wasm`: 83,358 bytes
- `dist/web/csg_hot.wasm`: 53,225 bytes
- `dist/web/ui/composer/csg_composer_snow.wasm`: 22,389 bytes (duplicated in `web/ui/composer/`)

---

## 7. File-by-File Decoupling Manifest (`comp-*` Fan-Out Table)

Each unit maps 1-to-1 to a single agent owning one C11 renderer + one thin JS A/B adapter (zero shared-file edits during parallel fan-out).


| Unit | Target C11 Renderer | Thin JS A/B Adapter | A/B Toggle Key | `live_rip` Reference | Icon Dependencies |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `comp-header` | `src/uikit/header/csg_uikit_header.c` | `web/ui/header/header_tabs.js` | `csg.ab.header` | header.html, tabstrip.html | more_vert (#4), puzzle (#5), nav arrows, overview toggle |
| `comp-sidebar` | `src/uikit/sidebar/csg_uikit_sidebar.c` | `web/ui/sidebar/sidebar.js` | `csg.ab.sidebar` | sidebar.html | automations (#3), plugins (#31/#32), customize_sidebar (#61), add_project (#63), chevron (#62) |
| `comp-footer` | `src/uikit/footer/csg_uikit_footer.c` | `web/ui/footer/footer.js` | `csg.ab.footer` | ssh_footer.html, profile_dropdown.html | settings (#59), profile_chevron, monitor+stand (#10) |
| `comp-composer` | `src/uikit/composer/csg_uikit_composer.c` | `web/ui/composer/composer.js` | `csg.ab.composer` | composer.html, slash_menu.html | plus (#2), folder (#8), monitor+stand (#10), call_split, shield (#11), mic, voice_live, send (#12), real Gemini icon |
| `comp-chat` | `src/uikit/chat/csg_uikit_chat.c` | `web/ui/chat/chat_renderer.js` | `csg.ab.chat` | chat_thread.html | thumbs_up (#64), thumbs_down (#65), copy (#25), fork (#26), stop (#19), scroll arrows (#67/#68) |
| `comp-aux` | `src/uikit/terminal/csg_uikit_terminal.c` | `web/ui/terminal/overview_panel.js` | `csg.ab.aux` | aux_panel.html | review (#16), files (#17), terminal (#20), close (#7) |
| `comp-menus` | `src/uikit/menus/csg_uikit_menus.c` | `web/ui/menus/menu_icons.js` | `csg.ab.menus` | context_menus.html, titlebar_more_menu.html, dropdowns.html | rename (#21), unpin (#22), mark_unread (#23), open_new_tab (#24), copy (#25), fork (#26), split (#27), archive (#28), delete (#29), chevron (#18/#57) |
| `comp-modelpop` | `src/uikit/modelpop/csg_uikit_modelpop.c` | `web/ui/modelpop/brand_family_svgs.js` | `csg.ab.modelpop` | composer.html, settings.html | real Gemini icon (replace 5-path rainbow), Claude, OpenAI, DeepSeek, MiniMax, OpenCode, Freebuff, info (#51) |
| `comp-settings` | `src/uikit/settings/csg_uikit_settings.c` | `web/ui/settings/settings_modal.js` | `csg.ab.settings` | settings.html | settings (#59), search (#37), shield (#44), bell (#42), refresh (#48), warning (#56) |
| `comp-firejail` | `src/uikit/firejail/csg_uikit_firejail.c (NEW)` | `web/ui/firejail/firejail_layer.js` | `csg.ab.firejail` | ssh_footer.html + env popover | monitor+stand (#10), cloud, sliders, shield, check, chevron (#57) |
| `comp-remote` | `src/uikit/remote/csg_uikit_remote.c` | `web/ui/remote/remote_surface.js` | `csg.ab.remote` | ssh_footer.html | monitor+stand (#10), cloud, terminal (#20), shield |
| `comp-accounts` | `src/uikit/accounts/csg_uikit_accounts.c` | `web/ui/accounts/accounts.js` | `csg.ab.accounts` | profile_dropdown.html, usage.html | profile_chevron, Darcy Reed . Guest default (no '?'), refresh (#48), usage bars (#43), real Gemini icon |
| `comp-plugins-auto` | `src/uikit/automations/csg_uikit_automations.c + src/uikit/mcp/csg_uikit_mcp.c` | `web/ui/automations/automations.js + web/ui/mcp/mcp_data.js` | `csg.ab.plugins_auto` | automations.html, plugins.html | sparkle (#1), plus (#2), automations (#3), plugins (#31/#32), search |
| `comp-brand` | `src/uikit/brand/csg_uikit_brand.c` | `web/ui/brand/build_brand.mjs` | `csg.ab.brand` | settings.html, usage.html | antigravity-mark-color.svg, real Gemini icon asset, clean family-aistudio.svg |
| `comp-shell` | `src/uikit/shell/csg_uikit_shell.c` | `web/ui/shell/build_shell.mjs + shell_hydrate.js` | `csg.ab.shell` | header.html, sidebar.html, composer.html | orchestrator/Gemini icon, Darcy Reed . Guest SSR byte-1 (eliminate post-paint flash) |

### Prerequisites Before Fan-Out
1. Land the single canonical Gemini logo asset (copy of real Antigravity `gemini-model-icon.png` or pixel-matched gradient) and delete the 5-path `#EA4335/#FBBC04/#34A853/#4285F4` SVG from all 18 files listed in Section 4.1.
2. Deduplicate the 12x copies of `compiled_tailwind.css`, `live.css`, and 11x `jetbox.css` into one canonical stylesheet bundle.
3. Add `src/uikit/firejail/` (currently missing) and wire all 15 `comp-*` C11 modules into the WASM build instead of only `composer`, `ports`, `remote`, and `shell`.
4. Fix the signed-out fallback string from `'Sign in'`/`'Guest'` (with `?` badge) to `'Darcy Reed'` + `' . Guest'` across all 4 files (and eliminate the post-paint mutation in `shell_hydrate.js:L9709-9719`).
5. Capture `logo_dropdown.html` and `browser_tabstrip.html` (both 0 bytes in the 2026-12-25 rip).
