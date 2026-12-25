# Reference-Truth Audit (Shipped dist/web/index.html vs Captured Antigravity)

Viewport: 1829x983
Result: total=27 pass=27 fail=0

| Check | Seat | Reference Anchor | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- |
| html_glass_classes | @Main Worker @ui-shell | parity/css/stylesheets/live.css:2252-2285 | html.agy-bg-active.agy-bg-glass | dark agy-bg-active agy-bg-glass agy-custom-theme-active | PASS |
| sidebar_frosted_glass | @Main Worker @ui-assets @ui-shell | parity/css/stylesheets/live.css:2252-2257 | backdrop-filter contains blur( | blur(12px) saturate(1.25) | PASS |
| composer_frosted_glass | @Main Worker @ui-assets @ui-composer | parity/css/stylesheets/live.css:2273-2285 | backdrop-filter contains blur( | blur(10px) | PASS |
| tabstrip_frosted_glass | @tabstrip-port @ui-chrome | parity/css/stylesheets/live.css:4680-4681 | blur(22px) saturate(145%) | blur(22px) saturate(1.45) | PASS |
| tabstrip_real_classes | @tabstrip-port @ui-shell @ui-header | parity/css/stylesheets/live.css:4686-4725 | agy-tabstrip--top=true, .agy-tab>0, .csg-tab-pill=0 | top=true agy-tab=1 invented-pill=0 | PASS |
| tab_shape_not_pill | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4644-5359 + ref screenshot | border-radius <= 10px, height <= 26px | radius=6px height=24px | PASS |
| tab_close_buttons | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:4711 + ref screenshot | .agy-tab-close count > 0 | count=1 | PASS |
| sidebar_text_coloring | @Main Worker @ui-shell @ui-assets | media_1798176681725_5f272aaf.png (RIGHT=real app, #735 PIL sample) + live.css | <a> newConv/plugins coral #d8716c [216,113,108] (d<=35), <button> automations cream [251,243,228] (d<=20) | newConv=216,113,108 (d=0) plugins=216,113,108 (d=0) auto=251,243,228 (d=0) | PASS |
| agy_theme_css_vars | @Main Worker @ui-assets | parity/css/stylesheets/live.css:109-260,2240-2285 | --agy-theme-bg, --agy-theme-fg, --agy-theme-accent all set | {"bg":"#0c1f17","fg":"#fbf3e4","accent":"#e23a3a","panelBlur":"10px"} | PASS |
| real_threads_ribbon_canvas | @ui-shell @ui-chrome @ui-motion | parity/css/stylesheets/live.css:2078-2230 + antigravity-patch/live.js:2486 | fakeSvg=0, realCanvas>0 | fakeSvg=0 realCanvas=1 | PASS |
| verbatim_joint_icon | @ui-brand @ui-header @ui-shell | parity/dom/live_dom.json (1766,11,18x18) | hasJointSvg=true | hasJointSvg=true | PASS |
| real_nav_arrows | @ui-header @ui-shell | media_1798176094459_39abf7c7.png + parity/reverse/bundles/main.js | hasFakeChevrons=false | hasFakeChevrons=false | PASS |
| no_hardcoded_projects | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedProjectRows=0, bakedProjectHits=[] | rows=0 hits=[] | PASS |
| no_hardcoded_conversations | @ui-shell @ui-sidebar | master #659 no-hardcoding rule | bakedConvHits=[] | hits=[] | PASS |
| focused_tab_active_style | @tabstrip-port @ui-header @ui-shell | media_1798176681725_5f272aaf.png (#735 PIL sample) + live.js:1580 + live.css:4649,5331-5336 | tabBg=#33241d[51,36,29](d<=20) border=#90423e[144,66,62] stripBg=#0c1c17[12,28,23](d<=25) sidebarBg=#0b1d15[11,29,21](d<=20) shadow!=none | tabBg=51,36,29(d=0) border=144,66,62(d=0) stripBg=12,31,23(d=3) sidebarBg=22,39,31(d=11) shadow=true | PASS |
| focused_tab_geometry | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:5271-5276 | pad=0px 22px 0px 8px max-w=132px gap=4px | pad=0px 22px 0px 8px max-w=132px gap=4px | PASS |
| focused_tab_close_state | @tabstrip-port @ui-motion | parity/css/stylesheets/live.css:5504-5538 | 16pxx16px opacity>=0.85 pointer-events=auto | size=16pxx16px opacity=0.85 pe=auto | PASS |
| focused_tab_title_truncation | @tabstrip-port @ui-header | parity/css/stylesheets/live.css:5423-5435 | 12px ellipsis nowrap | 12px ellipsis nowrap | PASS |
| tabstrip_container_and_states | @tabstrip-port @ui-motion | parity/css/stylesheets/live.css:4669-4694,5459-5502 | h=36px pad=5px/10px gap=8px spin=true age=true | h=36px pad=5px/10px gap=8px spin=true age=true | PASS |
| composer_click_to_focus | @ui-composer @ui-shell | parity/css/stylesheets/live.css:2262-2318 + master #759 | hitIsInput=true activeElement=composer input | found=true pt=(780,893) hit=input#csg-shell-prompt hitIsInput=true active=input#csg-shell-prompt activeIsInput=true stack=[input#csg-shell-prompt.csg-composer-input.no-focus-ring(pe=auto,z=1),div#agent-input-box.surface-composer-card.csg-composer-frame(pe=auto,z=auto),div#antigravity.agentSidePanelInputBox.relative.w-full(pe=auto,z=auto)] | PASS |
| composer_focus_ring | @ui-composer @ui-assets @ui-motion | parity/css/stylesheets/live.css:2262-2318 + compiled_tailwind.css:14131-14134 | input(outline=none border=0px shadow=none) card(outline=none border=1px) outer(outline=none border=0px shadow=none) ringToken!=red | input(ol=none/3px bd=0px sh=none) card(ol=none/3px bd=1px/rgb(48, 63, 54) sh=rgba(255, 255, 255, 0.086) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.16) 0px 8px 28px 0px) outer(ol=none/3px bd=0px sh=none) ring=(rgb(255 255 255 / 0.10) / rgb(255 255 255 / 0.25)) | PASS |
| snow_hover_dismiss | @ui-motion @ui-shell | parity/css/stylesheets/live.css:2110-2115 + master #786 item 1 | btn found, pe=auto, hitIsBtn=true, click dismisses snow | found=true pe=auto hitIsBtn=true dismissed=true | PASS |
| pfp_dropdown_open_switch | @ui-sidebar @ui-accounts | parity/css/stylesheets/live.css:245-305,4011-4015 + master #786 item 2 | menu open=true radios=5 | pfpFound=true open=true id=agy-account-menu radios=5 totalItems=7 size=290x338 | PASS |
| menu_dropdown_thickness | @ui-menus | parity/css/stylesheets/live.css:245-261 | border=1px pad=4-6px radius=8-12px shadow!=none | open=true bd=1px pad=6px rad=12px itemH=42px shadow=true | PASS |
| pwa_manifest_and_sw | @ui-brand @web | master #786 item 5 | manifest=200 standalone=true 192+512+maskable iconsOk=true appleIcon=true sw>=1 | link=true status=200 standalone=true 192=true 512=true maskable=true iconsOk=true apple=true sw=1 | PASS |
| header_install_download_icon | @ui-chrome @ui-brand @web | master #786 item 6 | found=true hasSvg=true leftOfWinBtns=true | found=true id=csg-pwa-install-btn rect=[1683,3,30,30] hasSvg=true leftOfWin=true | PASS |
| icon_buttons_circular | @ui-assets @ui-brand @ui-composer @ui-menus | parity/css/stylesheets/compiled_tailwind.css:15047-15048 + master #786 item 7 | squareIconBtns=0 (radius>=12px) | total=8 square=0 [] | PASS |
