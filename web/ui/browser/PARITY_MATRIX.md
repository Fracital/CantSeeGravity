# Browser, Webview & Computer Actuator Parity Matrix (283 Rows)

Grounded in `/home/dev/src/cantseegravity/docs/checklist/feature_parity.json` (`surface == "Browser, Webview & Computer Actuator"`).

## Real vs DESIGN Summary

- **Real (Webview/DOM/Protocol implemented in `web/ui/browser/` + `src/uikit/browser/`):**
  - All 26 `wcv:*` webview channels (`wcv:navigate`, `wcv:control`, `wcv:send-mouse` click/move/wheel-scroll, `wcv:send-key`, `wcv:insert-text`, `wcv:capture-page`, `wcv:find`/`wcv:stop-find`, `wcv:acquire`/`show`/`hide`/`dispose`/`set-bounds-sync`/`set-viewport-size`, `wcv:push-cursor-state`, `wcv:remote-control-command*`, `wcv:reclaim-remote-control`): driven against the live sandboxed `<iframe>` (synthetic DOM `MouseEvent`/`WheelEvent`/`KeyboardEvent`/`InputEvent` + SVG-foreignObject canvas PNG capture for same-origin, or forwarded via `postMessage`/CDP bridge when Electron/CDP is attached).
  - `window.agyComputerPreview` preload bridge API shape + `script-jail:{run,abort,warm}` Web Worker lockdown runner.
  - 5 actuator verbs with real webview-iframe dispatch (`mouse`, `key`, `text`, `axScroll`, `windowScreenshot`) + all 5 resolved-app outcome enums (`found`, `denied`, `blocked_by_user`, `hosted_by_denied`, `not_found`).
  - 7 of 8 security/policy modules (`scriptJail`, `scriptJailLockdown`, `guestPermissionPolicy`, `webviewDownloadRouting`, `webviewPopupSecurity`, `webviewSecurityState`, `webviewUploadValidation`).
  - All 154 `data-testid` UI anchors from `parity/reverse/bundles/main.js` indexed in `src/uikit/browser/csg_uikit_browser.c` and rendered in `web/ui/browser/index.html` + `browser.css`.
- **DESIGN (Requires native OS accessibility/window capture, Electron net stack, or Language Server gRPC):**
  - 10 native OS accessibility/process computer actuator verbs (`axPress`, `axSetValue`, `axSelect`, `axKey`, `axType`, `axMenu`, `focusApp`, `bindApp`, `openFile`, `axSnapshot`): require macOS AXUIElement/CGEvent or Linux AT-SPI/X11/Wayland Layer 3 `ComputerSurfaceDriver`. Return honest `{ status: "DESIGN" }` when no native driver is attached.
  - `computer-permissions:*` (11 IPC channels) & `computer-preview:*` (21 IPC channels) native desktop streaming/permission host handlers: exposed on `window.agyComputerPreview` with typed state & honest `DESIGN` fallback when no native host is attached.
  - 14 Language Server gRPC endpoints (`BrowserViewerService/*` and `ComputerViewerService/*`): cataloged in C and JS client with `DESIGN` transport stub pending LS gRPC wiring.
  - `guestNetworkSanitizer.js`: Electron `session.webRequest` header/body sanitizer requires native HTTP stack (`DESIGN` in browser-only context).

## Complete 283-Row Traceability Table

| ID | Kind | Feature | Artifact | Locator |
| --- | --- | --- | --- | --- |
| `browser-actuator-0001` | REAL | Preload global: window.agyComputerPreview | `parity/reverse/asar/dist/preload.js` | `L2035 (exposeInMainWorld)` |
| `browser-actuator-0002` | DESIGN | IPC channel: computer-permissions:close-guide | `parity/reverse/asar/dist/preload.js` | `L1679` |
| `browser-actuator-0003` | DESIGN | IPC channel: computer-permissions:confirm-parked-op | `parity/reverse/asar/dist/preload.js` | `L1713` |
| `browser-actuator-0004` | DESIGN | IPC channel: computer-permissions:get | `parity/reverse/asar/dist/preload.js` | `L1671` |
| `browser-actuator-0005` | DESIGN | IPC channel: computer-permissions:get-app-consent | `parity/reverse/asar/dist/preload.js` | `L1745` |
| `browser-actuator-0006` | DESIGN | IPC channel: computer-permissions:get-app-policies | `parity/reverse/asar/dist/preload.js` | `L1721` |
| `browser-actuator-0007` | DESIGN | IPC channel: computer-permissions:get-parked-confirmation | `parity/reverse/asar/dist/preload.js` | `L1698` |
| `browser-actuator-0008` | DESIGN | IPC channel: computer-permissions:open-settings | `parity/reverse/asar/dist/preload.js` | `L1676` |
| `browser-actuator-0009` | DESIGN | IPC channel: computer-permissions:relaunch | `parity/reverse/asar/dist/preload.js` | `L1682` |
| `browser-actuator-0010` | DESIGN | IPC channel: computer-permissions:revoke-all-always | `parity/reverse/asar/dist/preload.js` | `L1783` |
| `browser-actuator-0011` | DESIGN | IPC channel: computer-permissions:set-app-policy | `parity/reverse/asar/dist/preload.js` | `L1732` |
| `browser-actuator-0012` | DESIGN | IPC channel: computer-permissions:sync-attention | `parity/reverse/asar/dist/preload.js` | `L1686` |
| `browser-actuator-0013` | DESIGN | IPC channel: computer-preview:active | `parity/reverse/asar/dist/preload.js` | `L1646` |
| `browser-actuator-0014` | DESIGN | IPC channel: computer-preview:active-agent-scopes | `parity/reverse/asar/dist/preload.js` | `L1666` |
| `browser-actuator-0015` | DESIGN | IPC channel: computer-preview:active-agents | `parity/reverse/asar/dist/preload.js` | `L1656` |
| `browser-actuator-0016` | DESIGN | IPC channel: computer-preview:answer | `parity/reverse/asar/dist/preload.js` | `L1634` |
| `browser-actuator-0017` | DESIGN | IPC channel: computer-preview:clear-conversation-final-screenshots | `parity/reverse/asar/dist/preload.js` | `L1882` |
| `browser-actuator-0018` | DESIGN | IPC channel: computer-preview:close | `parity/reverse/asar/dist/preload.js` | `L1639` |
| `browser-actuator-0019` | DESIGN | IPC channel: computer-preview:dismiss-final-screenshots | `parity/reverse/asar/dist/preload.js` | `L1868` |
| `browser-actuator-0020` | DESIGN | IPC channel: computer-preview:final-screenshots | `parity/reverse/asar/dist/preload.js` | `L1855` |
| `browser-actuator-0021` | DESIGN | IPC channel: computer-preview:get-active | `parity/reverse/asar/dist/preload.js` | `L1641` |
| `browser-actuator-0022` | DESIGN | IPC channel: computer-preview:get-active-agent-scopes | `parity/reverse/asar/dist/preload.js` | `L1661` |
| `browser-actuator-0023` | DESIGN | IPC channel: computer-preview:get-active-agents | `parity/reverse/asar/dist/preload.js` | `L1651` |
| `browser-actuator-0024` | DESIGN | IPC channel: computer-preview:get-app-icon | `parity/reverse/asar/dist/preload.js` | `L1756` |
| `browser-actuator-0025` | DESIGN | IPC channel: computer-preview:get-final-screenshots | `parity/reverse/asar/dist/preload.js` | `L1842` |
| `browser-actuator-0026` | DESIGN | IPC channel: computer-preview:open | `parity/reverse/asar/dist/preload.js` | `L1564` |
| `browser-actuator-0027` | DESIGN | IPC channel: computer-preview:open-finished-app | `parity/reverse/asar/dist/preload.js` | `L1901` |
| `browser-actuator-0028` | DESIGN | IPC channel: computer-preview:open-port | `parity/reverse/asar/dist/preload.js` | `L1564` |
| `browser-actuator-0029` | DESIGN | IPC channel: computer-preview:port | `parity/reverse/asar/dist/preload.js` | `L1514` |
| `browser-actuator-0030` | DESIGN | IPC channel: computer-preview:renew | `parity/reverse/asar/dist/preload.js` | `L1636` |
| `browser-actuator-0031` | DESIGN | IPC channel: computer-preview:stop-agent | `parity/reverse/asar/dist/preload.js` | `L1832` |
| `browser-actuator-0032` | DESIGN | IPC channel: computer-preview:stop-all | `parity/reverse/asar/dist/preload.js` | `L1790` |
| `browser-actuator-0033` | DESIGN | IPC channel: computer-preview:stopped-all | `parity/reverse/asar/dist/preload.js` | `L1799` |
| `browser-actuator-0034` | REAL | IPC channel: script-jail:abort | `parity/reverse/asar/dist/preload.js` | `L210` |
| `browser-actuator-0035` | REAL | IPC channel: script-jail:run | `parity/reverse/asar/dist/preload.js` | `L209` |
| `browser-actuator-0036` | REAL | IPC channel: script-jail:warm | `parity/reverse/asar/dist/preload.js` | `L211` |
| `browser-actuator-0037` | REAL | IPC channel: wcv:acquire | `parity/reverse/asar/dist/preload.js` | `L105` |
| `browser-actuator-0038` | REAL | IPC channel: wcv:capture-page | `parity/reverse/asar/dist/preload.js` | `L138` |
| `browser-actuator-0039` | REAL | IPC channel: wcv:control | `parity/reverse/asar/dist/preload.js` | `L131` |
| `browser-actuator-0040` | REAL | IPC channel: wcv:demote | `parity/reverse/asar/dist/preload.js` | `L126` |
| `browser-actuator-0041` | REAL | IPC channel: wcv:dispose | `parity/reverse/asar/dist/preload.js` | `L139` |
| `browser-actuator-0042` | REAL | IPC channel: wcv:find | `parity/reverse/asar/dist/preload.js` | `L127` |
| `browser-actuator-0043` | REAL | IPC channel: wcv:focus-hub | `parity/reverse/asar/dist/preload.js` | `L129` |
| `browser-actuator-0044` | REAL | IPC channel: wcv:hide | `parity/reverse/asar/dist/preload.js` | `L109` |
| `browser-actuator-0045` | REAL | IPC channel: wcv:insert-text | `parity/reverse/asar/dist/preload.js` | `L136` |
| `browser-actuator-0046` | REAL | IPC channel: wcv:navigate | `parity/reverse/asar/dist/preload.js` | `L130` |
| `browser-actuator-0047` | REAL | IPC channel: wcv:push-cursor-state | `parity/reverse/asar/dist/preload.js` | `L144` |
| `browser-actuator-0048` | REAL | IPC channel: wcv:reclaim-remote-control | `parity/reverse/asar/dist/preload.js` | `L148` |
| `browser-actuator-0049` | REAL | IPC channel: wcv:remote-control-command-ack | `parity/reverse/asar/dist/preload.js` | `L146` |
| `browser-actuator-0050` | REAL | IPC channel: wcv:send-key | `parity/reverse/asar/dist/preload.js` | `L135` |
| `browser-actuator-0051` | REAL | IPC channel: wcv:send-mouse | `parity/reverse/asar/dist/preload.js` | `L133` |
| `browser-actuator-0052` | REAL | IPC channel: wcv:set-agent-controlling | `parity/reverse/asar/dist/preload.js` | `L121` |
| `browser-actuator-0053` | REAL | IPC channel: wcv:set-bounds-sync | `parity/reverse/asar/dist/preload.js` | `L112` |
| `browser-actuator-0054` | REAL | IPC channel: wcv:set-drag-over | `parity/reverse/asar/dist/preload.js` | `L125` |
| `browser-actuator-0055` | REAL | IPC channel: wcv:set-overlay-active | `parity/reverse/asar/dist/preload.js` | `L122` |
| `browser-actuator-0056` | REAL | IPC channel: wcv:set-pinned | `parity/reverse/asar/dist/preload.js` | `L120` |
| `browser-actuator-0057` | REAL | IPC channel: wcv:set-portal-overlay-open | `parity/reverse/asar/dist/preload.js` | `L123` |
| `browser-actuator-0058` | REAL | IPC channel: wcv:set-theme-color | `parity/reverse/asar/dist/preload.js` | `L119` |
| `browser-actuator-0059` | REAL | IPC channel: wcv:set-viewport-size | `parity/reverse/asar/dist/preload.js` | `L137` |
| `browser-actuator-0060` | REAL | IPC channel: wcv:show | `parity/reverse/asar/dist/preload.js` | `L107` |
| `browser-actuator-0061` | REAL | IPC channel: wcv:stop-find | `parity/reverse/asar/dist/preload.js` | `L128` |
| `browser-actuator-0062` | REAL | Webview channel: wcv:acquire | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L426` |
| `browser-actuator-0063` | REAL | Webview channel: wcv:capture-page | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L696` |
| `browser-actuator-0064` | REAL | Webview channel: wcv:control | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L435` |
| `browser-actuator-0065` | REAL | Webview channel: wcv:demote | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L556` |
| `browser-actuator-0066` | REAL | Webview channel: wcv:dispose | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L699` |
| `browser-actuator-0067` | REAL | Webview channel: wcv:find | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L560` |
| `browser-actuator-0068` | REAL | Webview channel: wcv:focus-hub | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L577` |
| `browser-actuator-0069` | REAL | Webview channel: wcv:hide | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L468` |
| `browser-actuator-0070` | REAL | Webview channel: wcv:insert-text | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L677` |
| `browser-actuator-0071` | REAL | Webview channel: wcv:navigate | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L589` |
| `browser-actuator-0072` | REAL | Webview channel: wcv:push-cursor-state | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L16` |
| `browser-actuator-0073` | REAL | Webview channel: wcv:reclaim-remote-control | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L19` |
| `browser-actuator-0074` | REAL | Webview channel: wcv:remote-control-command | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L17` |
| `browser-actuator-0075` | REAL | Webview channel: wcv:remote-control-command-ack | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L18` |
| `browser-actuator-0076` | REAL | Webview channel: wcv:send-key | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L671` |
| `browser-actuator-0077` | REAL | Webview channel: wcv:send-mouse | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L665` |
| `browser-actuator-0078` | REAL | Webview channel: wcv:set-agent-controlling | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L420` |
| `browser-actuator-0079` | REAL | Webview channel: wcv:set-bounds-sync | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L474` |
| `browser-actuator-0080` | REAL | Webview channel: wcv:set-drag-over | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L552` |
| `browser-actuator-0081` | REAL | Webview channel: wcv:set-overlay-active | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L540` |
| `browser-actuator-0082` | REAL | Webview channel: wcv:set-pinned | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L518` |
| `browser-actuator-0083` | REAL | Webview channel: wcv:set-portal-overlay-open | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L544` |
| `browser-actuator-0084` | REAL | Webview channel: wcv:set-theme-color | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L507` |
| `browser-actuator-0085` | REAL | Webview channel: wcv:set-viewport-size | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L683` |
| `browser-actuator-0086` | REAL | Webview channel: wcv:show | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L444` |
| `browser-actuator-0087` | REAL | Webview channel: wcv:stop-find | `parity/reverse/asar/dist/wcvIpcHandlers.js` | `L570` |
| `browser-actuator-0088` | DESIGN | Computer actuator verb: axPress | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L62` |
| `browser-actuator-0089` | DESIGN | Computer actuator verb: axSetValue | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L63` |
| `browser-actuator-0090` | DESIGN | Computer actuator verb: axSelect | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L64` |
| `browser-actuator-0091` | DESIGN | Computer actuator verb: axKey | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L65` |
| `browser-actuator-0092` | DESIGN | Computer actuator verb: axType | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L66` |
| `browser-actuator-0093` | DESIGN | Computer actuator verb: axMenu | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L67` |
| `browser-actuator-0094` | REAL | Computer actuator verb: key | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L68` |
| `browser-actuator-0095` | REAL | Computer actuator verb: text | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L69` |
| `browser-actuator-0096` | REAL | Computer actuator verb: mouse | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L71` |
| `browser-actuator-0097` | REAL | Computer actuator outcome: found | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L5124` |
| `browser-actuator-0098` | REAL | Computer actuator outcome: denied | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L448` |
| `browser-actuator-0099` | REAL | Computer actuator outcome: blocked_by_user | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L5128` |
| `browser-actuator-0100` | REAL | Computer actuator outcome: hosted_by_denied | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L5130` |
| `browser-actuator-0101` | REAL | Computer actuator outcome: not_found | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L5132` |
| `browser-actuator-0102` | DESIGN | Computer actuator verb: focusApp | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L6506` |
| `browser-actuator-0103` | DESIGN | Computer actuator verb: bindApp | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L39` |
| `browser-actuator-0104` | DESIGN | Computer actuator verb: openFile | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L6642` |
| `browser-actuator-0105` | DESIGN | Computer actuator verb: axSnapshot | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L40` |
| `browser-actuator-0106` | REAL | Computer actuator verb: axScroll | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L81` |
| `browser-actuator-0107` | REAL | Computer actuator verb: windowScreenshot | `parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js` | `L41` |
| `browser-actuator-0108` | REAL | UI anchor: data-testid="browser-autocomplete-dropdown" | `parity/reverse/bundles/main.js` | `L13252` |
| `browser-actuator-0109` | REAL | UI anchor: data-testid="browser-autocomplete-option" | `parity/reverse/bundles/main.js` | `L13253` |
| `browser-actuator-0110` | REAL | UI anchor: data-testid="browser-cert-advanced-button" | `parity/reverse/bundles/main.js` | `L13630` |
| `browser-actuator-0111` | REAL | UI anchor: data-testid="browser-cert-advanced-panel" | `parity/reverse/bundles/main.js` | `L13631` |
| `browser-actuator-0112` | REAL | UI anchor: data-testid="browser-cert-back-button" | `parity/reverse/bundles/main.js` | `L13631` |
| `browser-actuator-0113` | REAL | UI anchor: data-testid="browser-cert-error-code" | `parity/reverse/bundles/main.js` | `L13630` |
| `browser-actuator-0114` | REAL | UI anchor: data-testid="browser-cert-interstitial" | `parity/reverse/bundles/main.js` | `L13628` |
| `browser-actuator-0115` | REAL | UI anchor: data-testid="browser-cert-proceed-button" | `parity/reverse/bundles/main.js` | `L13632` |
| `browser-actuator-0116` | REAL | UI anchor: data-testid="browser-clear-data-agent-warning" | `parity/reverse/bundles/main.js` | `L14574` |
| `browser-actuator-0117` | REAL | UI anchor: data-testid="browser-clear-data-button" | `parity/reverse/bundles/main.js` | `L14572` |
| `browser-actuator-0118` | REAL | UI anchor: data-testid="browser-clear-data-cancel" | `parity/reverse/bundles/main.js` | `L14575` |
| `browser-actuator-0119` | REAL | UI anchor: data-testid="browser-clear-data-confirm" | `parity/reverse/bundles/main.js` | `L14575` |
| `browser-actuator-0120` | REAL | UI anchor: data-testid="browser-clear-data-error" | `parity/reverse/bundles/main.js` | `L14575` |
| `browser-actuator-0121` | REAL | UI anchor: data-testid="browser-clear-data-history-option" | `parity/reverse/bundles/main.js` | `L14573` |
| `browser-actuator-0122` | REAL | UI anchor: data-testid="browser-clear-data-site-data-option" | `parity/reverse/bundles/main.js` | `L14574` |
| `browser-actuator-0123` | REAL | UI anchor: data-testid="browser-error-open-external-button" | `parity/reverse/bundles/main.js` | `L13919` |
| `browser-actuator-0124` | REAL | UI anchor: data-testid="browser-error-overlay" | `parity/reverse/bundles/main.js` | `L13916` |
| `browser-actuator-0125` | REAL | UI anchor: data-testid="browser-error-retry-button" | `parity/reverse/bundles/main.js` | `L13918` |
| `browser-actuator-0126` | REAL | UI anchor: data-testid="browser-history-delete-item" | `parity/reverse/bundles/main.js` | `L13254` |
| `browser-actuator-0127` | REAL | UI anchor: data-testid="browser-initial-state" | `parity/reverse/bundles/main.js` | `L13154` |
| `browser-actuator-0128` | REAL | UI anchor: data-testid="browser-loopback-loading-state" | `parity/reverse/bundles/main.js` | `L13330` |
| `browser-actuator-0129` | REAL | UI anchor: data-testid="browser-loopback-unavailable-state" | `parity/reverse/bundles/main.js` | `L13160` |
| `browser-actuator-0130` | REAL | UI anchor: data-testid="browser-omnibox-pill" | `parity/reverse/bundles/main.js` | `L13247` |
| `browser-actuator-0131` | REAL | UI anchor: data-testid="browser-site-data-delete" | `parity/reverse/bundles/main.js` | `L14595` |
| `browser-actuator-0132` | REAL | UI anchor: data-testid="browser-site-data-delete-error" | `parity/reverse/bundles/main.js` | `L14595` |
| `browser-actuator-0133` | REAL | UI anchor: data-testid="browser-site-data-dialog" | `parity/reverse/bundles/main.js` | `L14600` |
| `browser-actuator-0134` | REAL | UI anchor: data-testid="browser-site-data-empty" | `parity/reverse/bundles/main.js` | `L14595` |
| `browser-actuator-0135` | REAL | UI anchor: data-testid="browser-site-data-error" | `parity/reverse/bundles/main.js` | `L14594` |
| `browser-actuator-0136` | REAL | UI anchor: data-testid="browser-site-data-list" | `parity/reverse/bundles/main.js` | `L14596` |
| `browser-actuator-0137` | REAL | UI anchor: data-testid="browser-site-data-loading" | `parity/reverse/bundles/main.js` | `L14593` |
| `browser-actuator-0138` | REAL | UI anchor: data-testid="browser-site-data-manage-button" | `parity/reverse/bundles/main.js` | `L14571` |
| `browser-actuator-0139` | REAL | UI anchor: data-testid="browser-site-data-no-match" | `parity/reverse/bundles/main.js` | `L14596` |
| `browser-actuator-0140` | REAL | UI anchor: data-testid="browser-site-data-open-chrome-import" | `parity/reverse/bundles/main.js` | `L14602` |
| `browser-actuator-0141` | REAL | UI anchor: data-testid="browser-site-data-site" | `parity/reverse/bundles/main.js` | `L14596` |
| `browser-actuator-0142` | REAL | UI anchor: data-testid="browser-subagent-open-live" | `parity/reverse/bundles/main.js` | `L17381` |
| `browser-actuator-0143` | REAL | UI anchor: data-testid="browser-subagent-step" | `parity/reverse/bundles/main.js` | `L17352` |
| `browser-actuator-0144` | REAL | UI anchor: data-testid="browser-subagent-step-media" | `parity/reverse/bundles/main.js` | `L17367` |
| `browser-actuator-0145` | REAL | UI anchor: data-testid="browser-subagent-steps" | `parity/reverse/bundles/main.js` | `L17355` |
| `browser-actuator-0146` | REAL | UI anchor: data-testid="browser-subagent-steps-earlier" | `parity/reverse/bundles/main.js` | `L17355` |
| `browser-actuator-0147` | REAL | UI anchor: data-testid="browser-subagent-thinking" | `parity/reverse/bundles/main.js` | `L21859` |
| `browser-actuator-0148` | REAL | UI anchor: data-testid="browser-tab-favicon-agent" | `parity/reverse/bundles/main.js` | `L13131` |
| `browser-actuator-0149` | REAL | UI anchor: data-testid="browser-tab-favicon-agent-cursor" | `parity/reverse/bundles/main.js` | `L13132` |
| `browser-actuator-0150` | REAL | UI anchor: data-testid="browser-tab-favicon-agent-ring" | `parity/reverse/bundles/main.js` | `L13133` |
| `browser-actuator-0151` | REAL | UI anchor: data-testid="browser-unembeddable-open-workspace" | `parity/reverse/bundles/main.js` | `L13163` |
| `browser-actuator-0152` | REAL | UI anchor: data-testid="browser-unembeddable-state" | `parity/reverse/bundles/main.js` | `L13162` |
| `browser-actuator-0153` | REAL | UI anchor: data-testid="browser-url-bar" | `parity/reverse/bundles/main.js` | `L13246` |
| `browser-actuator-0154` | REAL | UI anchor: data-testid="browser-url-dangerous-scheme" | `parity/reverse/bundles/main.js` | `L13250` |
| `browser-actuator-0155` | REAL | UI anchor: data-testid="browser-url-display" | `parity/reverse/bundles/main.js` | `L13250` |
| `browser-actuator-0156` | REAL | UI anchor: data-testid="browser-url-input" | `parity/reverse/bundles/main.js` | `L13250` |
| `browser-actuator-0157` | REAL | UI anchor: data-testid="computer-app-policies" | `parity/reverse/bundles/main.js` | `L1685` |
| `browser-actuator-0158` | REAL | UI anchor: data-testid="computer-app-policies-message" | `parity/reverse/bundles/main.js` | `L30826` |
| `browser-actuator-0159` | REAL | UI anchor: data-testid="computer-app-policies-revoke-all" | `parity/reverse/bundles/main.js` | `L30825` |
| `browser-actuator-0160` | REAL | UI anchor: data-testid="computer-app-policies-status" | `parity/reverse/bundles/main.js` | `L30825` |
| `browser-actuator-0161` | REAL | UI anchor: data-testid="computer-app-policy" | `parity/reverse/bundles/main.js` | `L30656` |
| `browser-actuator-0162` | REAL | UI anchor: data-testid="computer-app-policy-message" | `parity/reverse/bundles/main.js` | `L30665` |
| `browser-actuator-0163` | REAL | UI anchor: data-testid="computer-app-policy-path" | `parity/reverse/bundles/main.js` | `L30660` |
| `browser-actuator-0164` | REAL | UI anchor: data-testid="computer-app-policy-retry" | `parity/reverse/bundles/main.js` | `L30668` |
| `browser-actuator-0165` | REAL | UI anchor: data-testid="computer-app-policy-signer" | `parity/reverse/bundles/main.js` | `L30661` |
| `browser-actuator-0166` | REAL | UI anchor: data-testid="computer-browser-use-dismiss" | `parity/reverse/bundles/main.js` | `L30694` |
| `browser-actuator-0167` | REAL | UI anchor: data-testid="computer-browser-use-primary" | `parity/reverse/bundles/main.js` | `L30694` |
| `browser-actuator-0168` | REAL | UI anchor: data-testid="computer-browser-use-prompt" | `parity/reverse/bundles/main.js` | `L30692` |
| `browser-actuator-0169` | REAL | UI anchor: data-testid="computer-confirmation-agent" | `parity/reverse/bundles/main.js` | `L30777` |
| `browser-actuator-0170` | REAL | UI anchor: data-testid="computer-confirmation-card" | `parity/reverse/bundles/main.js` | `L30775` |
| `browser-actuator-0171` | REAL | UI anchor: data-testid="computer-confirmation-message" | `parity/reverse/bundles/main.js` | `L30777` |
| `browser-actuator-0172` | REAL | UI anchor: data-testid="computer-live-app-icon" | `parity/reverse/bundles/main.js` | `L30306` |
| `browser-actuator-0173` | REAL | UI anchor: data-testid="computer-live-pane" | `parity/reverse/bundles/main.js` | `L30623` |
| `browser-actuator-0174` | REAL | UI anchor: data-testid="computer-live-reconnect-button" | `parity/reverse/bundles/main.js` | `L30620` |
| `browser-actuator-0175` | REAL | UI anchor: data-testid="computer-live-stage" | `parity/reverse/bundles/main.js` | `L30315` |
| `browser-actuator-0176` | REAL | UI anchor: data-testid="computer-live-state-error" | `parity/reverse/bundles/main.js` | `L30620` |
| `browser-actuator-0177` | REAL | UI anchor: data-testid="computer-live-state-idle" | `parity/reverse/bundles/main.js` | `L30548` |
| `browser-actuator-0178` | REAL | UI anchor: data-testid="computer-live-state-locked" | `parity/reverse/bundles/main.js` | `L30618` |
| `browser-actuator-0179` | REAL | UI anchor: data-testid="computer-live-state-minimized" | `parity/reverse/bundles/main.js` | `L30548` |
| `browser-actuator-0180` | REAL | UI anchor: data-testid="computer-live-state-no-preview" | `parity/reverse/bundles/main.js` | `L30619` |
| `browser-actuator-0181` | REAL | UI anchor: data-testid="computer-live-state-redacted" | `parity/reverse/bundles/main.js` | `L30547` |
| `browser-actuator-0182` | REAL | UI anchor: data-testid="computer-live-state-starting" | `parity/reverse/bundles/main.js` | `L30549` |
| `browser-actuator-0183` | REAL | UI anchor: data-testid="computer-live-stop-button" | `parity/reverse/bundles/main.js` | `L30601` |
| `browser-actuator-0184` | REAL | UI anchor: data-testid="computer-live-viewport-ring" | `parity/reverse/bundles/main.js` | `L30317` |
| `browser-actuator-0185` | REAL | UI anchor: data-testid="computer-live-window-clear-all" | `parity/reverse/bundles/main.js` | `L30630` |
| `browser-actuator-0186` | REAL | UI anchor: data-testid="computer-live-window-strip" | `parity/reverse/bundles/main.js` | `L30623` |
| `browser-actuator-0187` | REAL | UI anchor: data-testid="computer-live-window-tab" | `parity/reverse/bundles/main.js` | `L30625` |
| `browser-actuator-0188` | REAL | UI anchor: data-testid="computer-live-window-tab-dismiss" | `parity/reverse/bundles/main.js` | `L30629` |
| `browser-actuator-0189` | REAL | UI anchor: data-testid="computer-permissions-card" | `parity/reverse/bundles/main.js` | `L30795` |
| `browser-actuator-0190` | REAL | UI anchor: data-testid="computer-permissions-continue" | `parity/reverse/bundles/main.js` | `L30797` |
| `browser-actuator-0191` | REAL | UI anchor: data-testid="computer-permissions-relaunch" | `parity/reverse/bundles/main.js` | `L30787` |
| `browser-actuator-0192` | REAL | UI anchor: data-testid="computer-permissions-relaunch-hint" | `parity/reverse/bundles/main.js` | `L30787` |
| `browser-actuator-0193` | REAL | UI anchor: data-testid="computer-stop-all-notice" | `parity/reverse/bundles/main.js` | `L30597` |
| `browser-actuator-0194` | REAL | UI anchor: data-testid="computer-stop-all-notice-dismiss" | `parity/reverse/bundles/main.js` | `L30598` |
| `browser-actuator-0195` | REAL | UI anchor: data-testid="computer-stop-all-notice-manage" | `parity/reverse/bundles/main.js` | `L30598` |
| `browser-actuator-0196` | REAL | UI anchor: data-testid="computer-subagent-app-group" | `parity/reverse/bundles/main.js` | `L30127` |
| `browser-actuator-0197` | REAL | UI anchor: data-testid="computer-subagent-app-group-dot" | `parity/reverse/bundles/main.js` | `L30128` |
| `browser-actuator-0198` | REAL | UI anchor: data-testid="computer-subagent-app-group-toggle" | `parity/reverse/bundles/main.js` | `L30127` |
| `browser-actuator-0199` | REAL | UI anchor: data-testid="computer-subagent-label" | `parity/reverse/bundles/main.js` | `L30160` |
| `browser-actuator-0200` | REAL | UI anchor: data-testid="computer-subagent-open-live" | `parity/reverse/bundles/main.js` | `L30160` |
| `browser-actuator-0201` | REAL | UI anchor: data-testid="computer-subagent-step" | `parity/reverse/bundles/main.js` | `L21856` |
| `browser-actuator-0202` | REAL | UI anchor: data-testid="computer-subagent-step-icon" | `parity/reverse/bundles/main.js` | `L21856` |
| `browser-actuator-0203` | REAL | UI anchor: data-testid="computer-subagent-step-media" | `parity/reverse/bundles/main.js` | `L30140` |
| `browser-actuator-0204` | REAL | UI anchor: data-testid="computer-subagent-steps" | `parity/reverse/bundles/main.js` | `L30139` |
| `browser-actuator-0205` | REAL | UI anchor: data-testid="computer-subagent-steps-earlier" | `parity/reverse/bundles/main.js` | `L30139` |
| `browser-actuator-0206` | REAL | UI anchor: data-testid="computer-subagent-thinking" | `parity/reverse/bundles/main.js` | `L21860` |
| `browser-actuator-0207` | REAL | UI anchor: data-testid="computer-subagent-watch-live" | `parity/reverse/bundles/main.js` | `L30161` |
| `browser-actuator-0208` | REAL | UI anchor: data-testid="webview-agent-cursor-arrow" | `parity/reverse/bundles/main.js` | `L13460` |
| `browser-actuator-0209` | REAL | UI anchor: data-testid="webview-agent-cursor-disc" | `parity/reverse/bundles/main.js` | `L13459` |
| `browser-actuator-0210` | REAL | UI anchor: data-testid="webview-agent-cursor-grid" | `parity/reverse/bundles/main.js` | `L13461` |
| `browser-actuator-0211` | REAL | UI anchor: data-testid="webview-agent-cursor-keyboard" | `parity/reverse/bundles/main.js` | `L13462` |
| `browser-actuator-0212` | REAL | UI anchor: data-testid="webview-agent-cursor-overlay" | `parity/reverse/bundles/main.js` | `L13456` |
| `browser-actuator-0213` | REAL | UI anchor: data-testid="webview-agent-cursor-pill" | `parity/reverse/bundles/main.js` | `L13463` |
| `browser-actuator-0214` | REAL | UI anchor: data-testid="webview-agent-cursor-pill-label" | `parity/reverse/bundles/main.js` | `L13463` |
| `browser-actuator-0215` | REAL | UI anchor: data-testid="webview-agent-cursor-pointer" | `parity/reverse/bundles/main.js` | `L13458` |
| `browser-actuator-0216` | REAL | UI anchor: data-testid="webview-agent-cursor-press" | `parity/reverse/bundles/main.js` | `L13460` |
| `browser-actuator-0217` | REAL | UI anchor: data-testid="webview-agent-cursor-ripple" | `parity/reverse/bundles/main.js` | `L13459` |
| `browser-actuator-0218` | REAL | UI anchor: data-testid="webview-agent-cursor-ripple2" | `parity/reverse/bundles/main.js` | `L13460` |
| `browser-actuator-0219` | REAL | UI anchor: data-testid="webview-agent-cursor-scroll" | `parity/reverse/bundles/main.js` | `L13461` |
| `browser-actuator-0220` | REAL | UI anchor: data-testid="webview-agent-cursor-stop-button" | `parity/reverse/bundles/main.js` | `L13457` |
| `browser-actuator-0221` | REAL | UI anchor: data-testid="webview-agent-cursor-stop-container" | `parity/reverse/bundles/main.js` | `L12437` |
| `browser-actuator-0222` | REAL | UI anchor: data-testid="webview-agent-cursor-stop-icon" | `parity/reverse/bundles/main.js` | `L13457` |
| `browser-actuator-0223` | REAL | UI anchor: data-testid="webview-agent-cursor-svg" | `parity/reverse/bundles/main.js` | `L13460` |
| `browser-actuator-0224` | REAL | UI anchor: data-testid="webview-device-chooser-bubble" | `parity/reverse/bundles/main.js` | `L13745` |
| `browser-actuator-0225` | REAL | UI anchor: data-testid="webview-device-chooser-cancel" | `parity/reverse/bundles/main.js` | `L13749` |
| `browser-actuator-0226` | REAL | UI anchor: data-testid="webview-device-chooser-connect" | `parity/reverse/bundles/main.js` | `L13750` |
| `browser-actuator-0227` | REAL | UI anchor: data-testid="webview-device-chooser-empty" | `parity/reverse/bundles/main.js` | `L13748` |
| `browser-actuator-0228` | REAL | UI anchor: data-testid="webview-device-chooser-heading" | `parity/reverse/bundles/main.js` | `L13747` |
| `browser-actuator-0229` | REAL | UI anchor: data-testid="webview-device-chooser-list" | `parity/reverse/bundles/main.js` | `L13747` |
| `browser-actuator-0230` | REAL | UI anchor: data-testid="webview-device-chooser-option" | `parity/reverse/bundles/main.js` | `L13748` |
| `browser-actuator-0231` | REAL | UI anchor: data-testid="webview-download-agent-badge" | `parity/reverse/bundles/main.js` | `L13592` |
| `browser-actuator-0232` | REAL | UI anchor: data-testid="webview-download-cancel" | `parity/reverse/bundles/main.js` | `L13594` |
| `browser-actuator-0233` | REAL | UI anchor: data-testid="webview-download-drawer" | `parity/reverse/bundles/main.js` | `L13586` |
| `browser-actuator-0234` | REAL | UI anchor: data-testid="webview-download-filename" | `parity/reverse/bundles/main.js` | `L13591` |
| `browser-actuator-0235` | REAL | UI anchor: data-testid="webview-download-item" | `parity/reverse/bundles/main.js` | `L13590` |
| `browser-actuator-0236` | REAL | UI anchor: data-testid="webview-download-open" | `parity/reverse/bundles/main.js` | `L13591` |
| `browser-actuator-0237` | REAL | UI anchor: data-testid="webview-download-remove" | `parity/reverse/bundles/main.js` | `L13595` |
| `browser-actuator-0238` | REAL | UI anchor: data-testid="webview-download-show-in-folder" | `parity/reverse/bundles/main.js` | `L13594` |
| `browser-actuator-0239` | REAL | UI anchor: data-testid="webview-download-status" | `parity/reverse/bundles/main.js` | `L13592` |
| `browser-actuator-0240` | REAL | UI anchor: data-testid="webview-downloads-active-badge" | `parity/reverse/bundles/main.js` | `L13573` |
| `browser-actuator-0241` | REAL | UI anchor: data-testid="webview-downloads-clear-all" | `parity/reverse/bundles/main.js` | `L13587` |
| `browser-actuator-0242` | REAL | UI anchor: data-testid="webview-downloads-close" | `parity/reverse/bundles/main.js` | `L13588` |
| `browser-actuator-0243` | REAL | UI anchor: data-testid="webview-downloads-empty" | `parity/reverse/bundles/main.js` | `L13588` |
| `browser-actuator-0244` | REAL | UI anchor: data-testid="webview-downloads-start-halo" | `parity/reverse/bundles/main.js` | `L13585` |
| `browser-actuator-0245` | REAL | UI anchor: data-testid="webview-downloads-unread-badge" | `parity/reverse/bundles/main.js` | `L13586` |
| `browser-actuator-0246` | REAL | UI anchor: data-testid="webview-picked-element-actions" | `parity/reverse/bundles/main.js` | `L13665` |
| `browser-actuator-0247` | REAL | UI anchor: data-testid="webview-picked-element-add-to-chat" | `parity/reverse/bundles/main.js` | `L13666` |
| `browser-actuator-0248` | REAL | UI anchor: data-testid="webview-picked-element-comment" | `parity/reverse/bundles/main.js` | `L13666` |
| `browser-actuator-0249` | REAL | UI anchor: data-testid="webview-prompt-cancel" | `parity/reverse/bundles/main.js` | `L13757` |
| `browser-actuator-0250` | REAL | UI anchor: data-testid="webview-prompt-card" | `parity/reverse/bundles/main.js` | `L13755` |
| `browser-actuator-0251` | REAL | UI anchor: data-testid="webview-prompt-input" | `parity/reverse/bundles/main.js` | `L13756` |
| `browser-actuator-0252` | REAL | UI anchor: data-testid="webview-prompt-message" | `parity/reverse/bundles/main.js` | `L13756` |
| `browser-actuator-0253` | REAL | UI anchor: data-testid="webview-prompt-ok" | `parity/reverse/bundles/main.js` | `L13757` |
| `browser-actuator-0254` | REAL | UI anchor: data-testid="webview-prompt-origin" | `parity/reverse/bundles/main.js` | `L13756` |
| `browser-actuator-0255` | REAL | UI anchor: data-testid="webview-url-bar-downloads" | `parity/reverse/bundles/main.js` | `L13585` |
| `browser-actuator-0256` | REAL | UI anchor: data-testid="webview-url-bar-draft-capsule" | `parity/reverse/bundles/main.js` | `L13600` |
| `browser-actuator-0257` | REAL | UI anchor: data-testid="webview-url-bar-draft-discard" | `parity/reverse/bundles/main.js` | `L13601` |
| `browser-actuator-0258` | REAL | UI anchor: data-testid="webview-url-bar-draft-reopen" | `parity/reverse/bundles/main.js` | `L13600` |
| `browser-actuator-0259` | REAL | UI anchor: data-testid="webview-url-bar-inspect-button" | `parity/reverse/bundles/main.js` | `L13602` |
| `browser-actuator-0260` | REAL | UI anchor: data-testid="webview-url-bar-open-external" | `parity/reverse/bundles/main.js` | `L13603` |
| `browser-actuator-0261` | REAL | UI anchor: data-testid="webview-url-bar-screenshot" | `parity/reverse/bundles/main.js` | `L13603` |
| `browser-actuator-0262` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/CloseBrowserView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0263` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/ControlBrowserTab | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0264` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/ListBrowserTabs | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0265` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/OpenBrowserView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0266` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/PrepareBrowserView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0267` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/ReadBrowserFrame | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0268` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/ReleaseBrowserControl | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0269` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/RenewBrowserView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0270` | DESIGN | RPC: /exa.browser_viewer_pb.BrowserViewerService/TakeBrowserControl | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.browser_viewer_pb.BrowserViewerService)` |
| `browser-actuator-0271` | DESIGN | RPC: /exa.computer_viewer_pb.ComputerViewerService/CloseView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.computer_viewer_pb.ComputerViewerService)` |
| `browser-actuator-0272` | DESIGN | RPC: /exa.computer_viewer_pb.ComputerViewerService/ListDesktops | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.computer_viewer_pb.ComputerViewerService)` |
| `browser-actuator-0273` | DESIGN | RPC: /exa.computer_viewer_pb.ComputerViewerService/OpenView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.computer_viewer_pb.ComputerViewerService)` |
| `browser-actuator-0274` | DESIGN | RPC: /exa.computer_viewer_pb.ComputerViewerService/RenewView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.computer_viewer_pb.ComputerViewerService)` |
| `browser-actuator-0275` | DESIGN | RPC: /exa.computer_viewer_pb.ComputerViewerService/WatchView | `parity/reverse/language_server/rpc_paths.json` | `proto-verified (exa.computer_viewer_pb.ComputerViewerService)` |
| `browser-actuator-0276` | REAL | Script jail sandbox runner | `parity/reverse/asar/dist/scriptJail.js` | `module root` |
| `browser-actuator-0277` | REAL | Script jail lockdown policy | `parity/reverse/asar/dist/scriptJailLockdown.js` | `module root` |
| `browser-actuator-0278` | REAL | Guest webview permission policy | `parity/reverse/asar/dist/guestPermissionPolicy.js` | `module root` |
| `browser-actuator-0279` | DESIGN | Guest network header/body sanitizer | `parity/reverse/asar/dist/guestNetworkSanitizer.js` | `module root` |
| `browser-actuator-0280` | REAL | Webview download routing policy | `parity/reverse/asar/dist/webviewDownloadRouting.js` | `module root` |
| `browser-actuator-0281` | REAL | Webview popup security guard | `parity/reverse/asar/dist/webviewPopupSecurity.js` | `module root` |
| `browser-actuator-0282` | REAL | Webview TLS/security state tracker | `parity/reverse/asar/dist/webviewSecurityState.js` | `module root` |
| `browser-actuator-0283` | REAL | Webview upload validation gate | `parity/reverse/asar/dist/webviewUploadValidation.js` | `module root` |
