# Reference-Truth Audit (Shipped dist/web/index.html vs Captured Antigravity)

Viewport: 1829x983
Result: total=19 pass=19 fail=0

| Check | Seat | Reference Anchor | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- |
| html_glass_classes | @Main Worker @ui-shell | parity/css/stylesheets/live.css:2252-2285 | html.agy-bg-active.agy-bg-glass | dark agy-bg-active agy-bg-glass agy-custom-theme-active | PASS |
| sidebar_frosted_glass | @Main Worker @ui-assets @ui-shell | parity/css/stylesheets/live.css:2252-2257 | backdrop-filter contains blur( | blur(12px) saturate(1.25) | PASS |
| composer_frosted_glass | @Main Worker @ui-assets @ui-composer | parity/css/stylesheets/live.css:2273-2285 | backdrop-filter contains blur( | blur(10px) | PASS |
| tabstrip_frosted_glass | @tabstrip-port @ui-chrome | parity/css/stylesheets/live.css:4680-4681 | blur(22px) saturate(145%) | blur(22px) saturate(1.45) | PASS |
| tabstrip_real_classes | @tabstrip-port @ui-shell @ui-header | parity/css/stylesheets/live.css:4686-4725 | agy-tabstrip--top=true, .agy-tab>0, .csg-tab-pill=0 | top=true agy-tab=1 invented-pill=0 | PASS |
| tab_shape_not_pill | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4644-5359 + ref screenshot | border-radius <= 10px, height <= 26px | radius=6px height=24px | PASS |
| tab_close_buttons | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4711 + ref screenshot | .agy-tab-close count > 0 | count=1 | PASS |
| sidebar_text_coloring | @Main Worker @ui-shell @ui-assets | media_1798176681725_5f272aaf.png (RIGHT=real app) + live.css | <a> newConv & plugins = soft coral-red (R>=180, G=80..155), <button> automations = warm cream (R,G,B>=210) | newConv=234,120,115 auto=251,243,228 plugins=234,120,115 | PASS |
| agy_theme_css_vars | @Main Worker @ui-assets | parity/css/stylesheets/live.css:109-260,2240-2285 | --agy-theme-bg, --agy-theme-fg, --agy-theme-accent all set | {"bg":"#0c1f17","fg":"#fbf3e4","accent":"#e23a3a","panelBlur":"10px"} | PASS |
| real_threads_ribbon_canvas | @ui-shell @ui-chrome @ui-motion | parity/css/stylesheets/live.css:2078-2230 + antigravity-patch/live.js:2486 | fakeSvg=0, realCanvas>0 | fakeSvg=0 realCanvas=1 | PASS |
| verbatim_joint_icon | @ui-brand @ui-header @ui-shell | parity/dom/live_dom.json (1766,11,18x18) | hasJointSvg=true | hasJointSvg=true | PASS |
| real_nav_arrows | @ui-header @ui-shell | media_1798176094459_39abf7c7.png + parity/reverse/bundles/main.js | hasFakeChevrons=false | hasFakeChevrons=false | PASS |
| no_hardcoded_projects | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedProjectRows=0, bakedProjectHits=[] | rows=0 hits=[] | PASS |
| no_hardcoded_conversations | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedConvHits=[] | hits=[] | PASS |
| focused_tab_active_style | @tabstrip-port @ui-header @ui-shell | media_1798176681725_5f272aaf.png (RIGHT=real app) + live.js:1580 + live.css:5331-5336 | warm reddish-brown tinted fill (R>G+8) + accent border + box-shadow | bg=59,32,30 border=color(srgb 0.899496 0.317265 0.317265 / 0.622353) shadow=rgba(0, 0, 0, 0.22) 0px 1px 6px 0px | PASS |
| focused_tab_geometry | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:5271-5276 | pad=0px 22px 0px 8px max-w=132px gap=4px | pad=0px 22px 0px 8px max-w=132px gap=4px | PASS |
| focused_tab_close_state | @tabstrip-port @ui-motion | parity/css/stylesheets/live.css:5504-5538 | 16pxx16px opacity>=0.85 pointer-events=auto | size=16pxx16px opacity=0.85 pe=auto | PASS |
| focused_tab_title_truncation | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:5423-5435 | 12px ellipsis nowrap | 12px ellipsis nowrap | PASS |
| tabstrip_container_and_states | @tabstrip-port @ui-motion | parity/css/stylesheets/live.css:4669-4694,5459-5502 | h=36px pad=5px/10px gap=8px spin=true age=true | h=36px pad=5px/10px gap=8px spin=true age=true | PASS |
