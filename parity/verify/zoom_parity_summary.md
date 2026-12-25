# Workbench Zoom Parity Audit (https://cantseegravity.int.eli.gift/)

Reference: parity/reverse/asar/dist/hubZoom.js:9-83 + ipcHandlers.js:622-629 + utils.js:1324-1359
Summary: total=5 pass=2 fail=3

| Check | Seat | Status | Detail |
|---|---|---|---|
| zoom_default_no_transform | @ui-grid @ui-shell | PASS | rootFs=16px bodyFs=14px promptFs=14px stripH=36 winBtn=28x24 rootTf=none |
| zoom_out_shortcut_and_chrome_unscaled | @ui-grid @ui-shortcuts @ui-shell | FAIL | zoomLevelLs=null cssLevel= factor= appFontScale= stripH=36 winBtn=28x24 |
| zoom_reset_shortcut | @ui-grid @ui-shortcuts @ui-shell | PASS | zoomLevelLs=null cssLevel= factor= |
| zoom_in_shortcut_and_chrome_unscaled | @ui-grid @ui-shortcuts @ui-shell | FAIL | zoomLevelLs=null cssLevel= factor= appFontScale= stripH=54 winBtn=42x36 |
| zoom_persists_across_reload | @ui-grid @ui-shell | FAIL | beforeReload=0 afterReload=0 zoomLevelLs=null factor= |
