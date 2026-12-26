# CantSeeGravity Multi-Chat Multi-Res Stress Matrix

- Generated: 2026-12-26T01:15:07.386Z
- Target: https://cantseegravity.int.eli.gift
- Total checks: 51 (PASS: 41, FAIL: 10)

## Resolution x Chat Matrix

| Chat | Viewport | overflowX | Composer Fit | Broken Imgs | Zero SVGs | Raw Leaks | Exceptions | Console Errors |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| lil_xan | 1829x983 | 0 | PASS (971/983) | 6 | 31 | 0 | 0 | 0 |
| lil_xan | 1440x900 | 0 | PASS (888/900) | 6 | 31 | 0 | 0 | 0 |
| lil_xan | 1280x720 | 0 | PASS (708/720) | 6 | 31 | 0 | 0 | 0 |
| lil_xan | 390x844 | 0 | PASS (832/844) | 6 | 31 | 0 | 0 | 0 |
| cantseegravity | 1829x983 | 0 | PASS (971/983) | 0 | 41 | 0 | 0 | 0 |
| cantseegravity | 1440x900 | 0 | PASS (888/900) | 0 | 41 | 0 | 0 | 0 |
| cantseegravity | 1280x720 | 0 | PASS (708/720) | 0 | 41 | 0 | 0 | 0 |
| cantseegravity | 390x844 | 0 | PASS (832/844) | 0 | 40 | 0 | 0 | 0 |
| new_conv | 1829x983 | 0 | PASS (971/983) | 0 | 41 | 0 | 0 | 0 |
| new_conv | 1440x900 | 0 | PASS (888/900) | 0 | 41 | 0 | 0 | 0 |
| new_conv | 1280x720 | 0 | PASS (708/720) | 0 | 41 | 0 | 0 | 0 |
| new_conv | 390x844 | 0 | PASS (832/844) | 0 | 41 | 0 | 0 | 0 |

## Results Grouped by Owning Worker

### @ui-shell (28/29 PASS, 1 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| PASS | matrix | lil_xan@1829x983: overflowX==0 | `overflowX=0` |
| PASS | matrix | lil_xan@1829x983: composer in viewport | `boxBottom=971 innerH=983` |
| PASS | matrix | lil_xan@1440x900: overflowX==0 | `overflowX=0` |
| PASS | matrix | lil_xan@1440x900: composer in viewport | `boxBottom=888 innerH=900` |
| PASS | matrix | lil_xan@1280x720: overflowX==0 | `overflowX=0` |
| PASS | matrix | lil_xan@1280x720: composer in viewport | `boxBottom=708 innerH=720` |
| PASS | matrix | lil_xan@390x844: overflowX==0 | `overflowX=0` |
| PASS | matrix | lil_xan@390x844: composer in viewport | `boxBottom=832 innerH=844` |
| PASS | matrix | lil_xan: zero page exceptions & console errors | `exc=0 err=0` |
| PASS | matrix | cantseegravity@1829x983: overflowX==0 | `overflowX=0` |
| PASS | matrix | cantseegravity@1829x983: composer in viewport | `boxBottom=971 innerH=983` |
| PASS | matrix | cantseegravity@1440x900: overflowX==0 | `overflowX=0` |
| PASS | matrix | cantseegravity@1440x900: composer in viewport | `boxBottom=888 innerH=900` |
| PASS | matrix | cantseegravity@1280x720: overflowX==0 | `overflowX=0` |
| PASS | matrix | cantseegravity@1280x720: composer in viewport | `boxBottom=708 innerH=720` |
| PASS | matrix | cantseegravity@390x844: overflowX==0 | `overflowX=0` |
| PASS | matrix | cantseegravity@390x844: composer in viewport | `boxBottom=832 innerH=844` |
| PASS | matrix | cantseegravity: zero page exceptions & console errors | `exc=0 err=0` |
| PASS | matrix | new_conv@1829x983: overflowX==0 | `overflowX=0` |
| PASS | matrix | new_conv@1829x983: composer in viewport | `boxBottom=971 innerH=983` |
| PASS | matrix | new_conv@1440x900: overflowX==0 | `overflowX=0` |
| PASS | matrix | new_conv@1440x900: composer in viewport | `boxBottom=888 innerH=900` |
| PASS | matrix | new_conv@1280x720: overflowX==0 | `overflowX=0` |
| PASS | matrix | new_conv@1280x720: composer in viewport | `boxBottom=708 innerH=720` |
| PASS | matrix | new_conv@390x844: overflowX==0 | `overflowX=0` |
| PASS | matrix | new_conv@390x844: composer in viewport | `boxBottom=832 innerH=844` |
| PASS | matrix | new_conv: zero page exceptions & console errors | `exc=0 err=0` |
| PASS | stress | Tab-switch lands at bottom of thread | `{"distTab1":0,"distTab0":0,"lockedBottom":true}` |
| FAIL | stress | Aux panel opens with tabs | `{"auxWidth":1,"tabLabels":["Review","Open File","Terminal","Side Question","Plugins","See all","Swarm Worker (verify-a)running","Swarm Worker (chat-runtime)running","Swarm Worker (w8-theme-and-shell)running"]}` |

### @chat-runtime (10/14 PASS, 4 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| FAIL | matrix | lil_xan@1829x983: zero broken imgs & raw markdown | `brokenImgs=6 rawLeaks=0` |
| FAIL | matrix | lil_xan@1440x900: zero broken imgs & raw markdown | `brokenImgs=6 rawLeaks=0` |
| FAIL | matrix | lil_xan@1280x720: zero broken imgs & raw markdown | `brokenImgs=6 rawLeaks=0` |
| FAIL | matrix | lil_xan@390x844: zero broken imgs & raw markdown | `brokenImgs=6 rawLeaks=0` |
| PASS | matrix | cantseegravity@1829x983: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | cantseegravity@1440x900: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | cantseegravity@1280x720: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | cantseegravity@390x844: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | new_conv@1829x983: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | new_conv@1440x900: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | new_conv@1280x720: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | matrix | new_conv@390x844: zero broken imgs & raw markdown | `brokenImgs=0 rawLeaks=0` |
| PASS | stress | Scroll-to-bottom hidden at bottom, visible when scrolled up | `{"pillFound":true,"visAtBottom":false,"visWhenUp":true}` |
| PASS | stress | Thread chrome (worked-for + status pill) | `{"wfCount":2,"hasStatusPill":true}` |

### @ui-composer (1/3 PASS, 2 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| FAIL | stress | Slash popout opens & anchors ABOVE #agent-input-box | `{"popOpen":false,"anchoredAbove":false,"popBottom":null,"boxTop":885,"swCount":0,"chipPresent":false}` |
| FAIL | stress | Model picker (Orchestrator + Gemini Neon, zero dupes) | `{"err":"no_model_btn"}` |
| PASS | stress | Snow ridge pointer-events:none & error banner outside input | `{"ridgeFound":true,"pointerEvents":"none","errInsideInput":false}` |

### @ui-sidebar (0/1 PASS, 1 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| FAIL | stress | Ctrl+B collapses & restores sidebar | `sb0=0 sb1=0 sb2=0` |

### @ui-settings (0/1 PASS, 1 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| FAIL | stress | Ctrl+, opens Settings & Appearance Browser Tabs | `{"opened":true,"hasShowTab":false,"hasMoveFirst":false}` |

### @ui-accounts (0/1 PASS, 1 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| FAIL | stress | Profile dropdown + View Usage live rows | `{"menuOpen":true,"usageRows":0}` |

### @ui-menus (2/2 PASS, 0 FAIL)

| Status | Category | Check | Detail |
| --- | --- | --- | --- |
| PASS | stress | Ctrl+P opens & focuses search palette | `{"tag":"INPUT","placeholder":"Search tabs, files and more"}` |
| PASS | stress | Tabstrip context menu has Move Active Session First on Type | `{"count":10,"hasMoveFirst":true}` |

