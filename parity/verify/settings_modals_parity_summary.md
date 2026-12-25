# Settings & Unified Modals Parity Audit

Summary: total=5 pass=2 fail=3

| Check | Seat | Status | Detail |
|---|---|---|---|
| settings_responsive_flex_zero_overlap | @ui-settings | FAIL | dlgRect=[403,99,1024,786] pos=relative sb=flex/column rows=20 overlaps=[["holyWisp","csg-btn-account",20]] fixedRows=[] |
| settings_projects_rows_32px_radius_icon | @ui-settings | FAIL | navHeights=[28,28,28,28,28] projCount=3 projSample=[{"id":"cantseegravity","pos":"static","top":739.5,"bottom":771.5,"left":419.5,"right":604.5,"w":185,"h":32,"rad":"8px","isProj":true,"hasSvg":true},{"id":"vibeos","pos":"static","top":773.5,"bottom":805.5,"left":419.5,"right":604.5,"w":185,"h":32,"rad":"8px","isProj":true,"hasSvg":true}] |
| settings_darcy_avatar_footer | @ui-settings | PASS | found=true hasImg=true text="Darcy Reed darcy@cantseegravity.dev" |
| settings_circular_32px_close_button | @ui-settings | PASS | closeRect=[32,32] radius=9999px |
| unified_frosted_modal_chrome | @ui-settings @ui-dialogs @ui-shell | FAIL | settings=(rad=12px,blur=blur(10px)) qr={"rect":[635,162,560,660],"rad":"16px","bg":"color(srgb 0.0470588 0.121569 0.0901961 / 0.74)","blur":"blur(10px)","bd":"1px rgb(48, 63, 54)"} remote=null exc=0 |
