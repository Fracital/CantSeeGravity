# Responsive Scaling & Zoom Audit

Summary: total=5 pass=5 fail=0

| Check | Seat | Status | Detail |
|---|---|---|---|
| viewport_1280x720_zero_overflow_overlap | @ui-shell @ui-composer | PASS | clientW=1280 scrollW=1280 overflowX=0 headerOverlaps=[] sidebarOverlaps=[] composer=[381,614,766,82] |
| viewport_1440x900_zero_overflow_overlap | @ui-shell @ui-composer | PASS | clientW=1440 scrollW=1440 overflowX=0 headerOverlaps=[] sidebarOverlaps=[] composer=[461,794,766,82] |
| viewport_1829x983_zero_overflow_overlap | @ui-shell @ui-composer | PASS | clientW=1829 scrollW=1829 overflowX=0 headerOverlaps=[] sidebarOverlaps=[] composer=[656,877,766,82] |
| true_layout_reflow_style_zoom | @ui-shell @shortcut-runtime @web | PASS | z(-2)=0.833333 z(0)="" z(+1)=1.09545 z(+2)=1.2 fontScale=1 |
| zoom_sweep_zero_overflow_and_exceptions | @ui-shell @shortcut-runtime | PASS | overflowX=[0,0,0,0] exc=0 |
