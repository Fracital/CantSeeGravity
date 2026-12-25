# Workbench Zoom Parity Audit (https://cantseegravity.int.eli.gift/)

Reference: parity/reverse/asar/dist/hubZoom.js:9-83 + ipcHandlers.js:622-629 + utils.js:1324-1359
Summary: total=5 pass=5 fail=0

| Check | Seat | Status | Detail |
|---|---|---|---|
| zoom_default_no_transform | @ui-grid @ui-shell | PASS | rootFs=16px bodyFs=14px promptFs=14px stripH=36 winBtn=28x24 rootTf=none |
| zoom_out_shortcut_and_chrome_unscaled | @ui-grid @ui-shortcuts @ui-shell | PASS | zoomLevelLs=-1 cssLevel=-0.5 factor=0.9128709291752769 appFontScale=0.8333333333333334 stripH=36 winBtn=28x24 |
| zoom_reset_shortcut | @ui-grid @ui-shortcuts @ui-shell | PASS | zoomLevelLs=0 cssLevel=-0.5 factor=0.9128709291752769 |
| zoom_in_shortcut_and_chrome_unscaled | @ui-grid @ui-shortcuts @ui-shell | PASS | zoomLevelLs=1 cssLevel=-0.5 factor=0.9128709291752769 appFontScale=1.2 stripH=36 winBtn=28x24 |
| zoom_persists_across_reload | @ui-grid @ui-shell | PASS | beforeReload=1 afterReload=1 zoomLevelLs=1 factor=1 |
