# Reference-Truth Audit (Shipped dist/web/index.html vs Captured Antigravity)

Viewport: 1829x983
Result: total=14 pass=14 fail=0

| Check | Seat | Reference Anchor | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- |
| html_glass_classes | @Main Worker @ui-shell | parity/css/stylesheets/live.css:2252-2285 | html.agy-bg-active.agy-bg-glass | dark agy-bg-active agy-bg-glass agy-custom-theme-active | PASS |
| sidebar_frosted_glass | @Main Worker @ui-assets @ui-shell | parity/css/stylesheets/live.css:2252-2257 | backdrop-filter contains blur( | blur(12px) saturate(1.25) | PASS |
| composer_frosted_glass | @Main Worker @ui-assets @ui-composer | parity/css/stylesheets/live.css:2273-2285 | backdrop-filter contains blur( | blur(10px) | PASS |
| tabstrip_frosted_glass | @tabstrip-port @ui-chrome | parity/css/stylesheets/live.css:4680-4681 | blur(22px) saturate(145%) | blur(22px) saturate(1.45) | PASS |
| tabstrip_real_classes | @tabstrip-port @ui-shell @ui-header | parity/css/stylesheets/live.css:4686-4725 | agy-tabstrip--top=true, .agy-tab>0, .csg-tab-pill=0 | top=true agy-tab=1 invented-pill=0 | PASS |
| tab_shape_not_pill | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4644-5359 + ref screenshot | border-radius <= 10px, height <= 26px | radius=6px height=24px | PASS |
| tab_close_buttons | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4711 + ref screenshot | .agy-tab-close count > 0 | count=1 | PASS |
| sidebar_text_coloring | @Main Worker @ui-shell @ui-assets | parity/css/computed_styles.json[14,27] + ref screenshot | no invented .csg-nav-accent / raw rgb(226, 58, 58) on nav buttons | newConv=rgb(251, 243, 228) plugins=rgb(251, 243, 228) .csg-nav-accent=0 | PASS |
| agy_theme_css_vars | @Main Worker @ui-assets | parity/css/stylesheets/live.css:109-260,2240-2285 | --agy-theme-bg, --agy-theme-fg, --agy-theme-accent all set | {"bg":"#0c1f17","fg":"#fbf3e4","accent":"#e23a3a","panelBlur":"10px"} | PASS |
| real_threads_ribbon_canvas | @ui-shell @ui-chrome @ui-motion | parity/css/stylesheets/live.css:2078-2230 + antigravity-patch/live.js:2486 | fakeSvg=0, realCanvas>0 | fakeSvg=0 realCanvas=1 | PASS |
| verbatim_joint_icon | @ui-brand @ui-header @ui-shell | parity/dom/live_dom.json (1766,11,18x18) | hasJointSvg=true | hasJointSvg=true | PASS |
| real_nav_arrows | @ui-header @ui-shell | media_1798176094459_39abf7c7.png + parity/reverse/bundles/main.js | hasFakeChevrons=false | hasFakeChevrons=false | PASS |
| no_hardcoded_projects | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedProjectRows=0, bakedProjectHits=[] | rows=0 hits=[] | PASS |
| no_hardcoded_conversations | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedConvHits=[] | hits=[] | PASS |
