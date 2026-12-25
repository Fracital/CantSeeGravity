# Settings & Unified Modals Parity Audit

Summary: total=5 pass=3 fail=2

| Check | Seat | Status | Detail |
|---|---|---|---|
| settings_responsive_flex_zero_overlap | @ui-settings | FAIL | dlgRect=[403,99,1024,786] pos=relative sb=flex/column rows=20 overlaps=[["cantseegravity","csg-btn-account",10],["vibeos","csg-btn-account",32],["holyWisp","csg-btn-account",6]] fixedRows=[] |
| settings_projects_rows_32px_radius_icon | @ui-settings | PASS | navHeights=[32,32,32,32,32] projCount=3 projSample=[{"id":"cantseegravity","pos":"static","top":797.5,"bottom":829.5,"left":419.5,"right":604.5,"w":185,"h":32,"rad":"8px","isProj":true,"hasSvg":true},{"id":"vibeos","pos":"static","top":831.5,"bottom":863.5,"left":419.5,"right":604.5,"w":185,"h":32,"rad":"8px","isProj":true,"hasSvg":true}] |
| settings_darcy_avatar_footer | @ui-settings | PASS | found=true hasImg=true text="Darcy Reed darcy@cantseegravity.dev" |
| settings_circular_32px_close_button | @ui-settings | PASS | closeRect=[32,32] radius=9999px |
| unified_frosted_modal_chrome | @ui-settings @ui-dialogs @ui-shell | FAIL | settings=(rad=12px,blur=blur(10px)) qr=null remote={"rect":[625,288,580,407],"rad":"12px","bg":"color(srgb 0.0470588 0.121569 0.0901961 / 0.74)","blur":"blur(10px)","bd":"1px rgba(255, 255, 255, 0.08)"} exc=0 |
