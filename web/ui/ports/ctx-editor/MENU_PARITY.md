# ctx-editor Context Menu Parity Diff & Inventory

Surface ID: `CSG_SURF_ID_CTX_EDITOR` (`14`), reserved event range `2500..2599`.
Baseline compared against: `@ui-menus #419` (`src/uikit/menus/csg_uikit_context_menus.c`, `web/ui/menus/context_menus.js`).
Reference sources: `parity/reverse/bundles/main.js`, `parity/reverse/asar/dist/menu.js`, `parity/dom/menus/`, `parity/dom/live_dom.json`.

## Summary vs Baseline (`@ui-menus #419`)

- Total menus ported: **9** (8 root right-click targets + 1 nested submenu `editor_view_options_sub`).
- Total items: **96** (**77** actionable items, **19** separators, **1** submenu link, **0** no-ops).
- Gaps closed against `@ui-menus #419`:
  - `editor_code_context`: added Undo, Redo, Cut, Paste, Select All, Find References, Comment, Copy File Path, Copy File Name, and `View Options` submenu (`Search`, `Refresh`, `Copy Content`, `Download File`, `View Diff`, `Switch to RTL text direction`).
  - `diff_view_context`: added Comment, Expand Diffs, Hide Whitespace Changes, Stage change, Unstage change, Copy Path.
  - `terminal_viewport_context`: added `Terminal: Add to Chat`.
  - Added 4 missing editing-surface menus absent from `@ui-menus #419`: `editor_tab_context` (8 actions), `terminal_session_context` (4 actions), `output_panel_context` (6 actions), `file_row_context` (10 actions), `editable_input_context` (7 actions).

## Full Menu Table (Reference -> C11 -> JS -> Fired Action)

| Menu | Item ID | Label | Shortcut | Event ID | Reference Anchor | C11 Anchor | JS Anchor | Fired Action | Baseline Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `editor_code_context` | `editor_undo` | Undo | `Ctrl+Z` | `2500` | `menu.js:85` | `csg_uikit_ctx_editor.c:15` | `ctx_editor_registry.js:90` | `editor:undo` | missing in #419, closed |
| `editor_code_context` | `editor_redo` | Redo | `Ctrl+Shift+Z` | `2501` | `menu.js:86` | `csg_uikit_ctx_editor.c:21` | `ctx_editor_registry.js:91` | `editor:redo` | missing in #419, closed |
| `editor_code_context` | `editor_cut` | Cut | `Ctrl+X` | `2502` | `main.js:8217` | `csg_uikit_ctx_editor.c:32` | `ctx_editor_registry.js:93` | `editor:cut` | missing in #419, closed |
| `editor_code_context` | `editor_copy` | Copy | `Ctrl+C` | `2503` | `main.js:7253` | `csg_uikit_ctx_editor.c:38` | `ctx_editor_registry.js:94` | `editor:copy` | parity with #419 |
| `editor_code_context` | `editor_paste` | Paste | `Ctrl+V` | `2504` | `main.js:8217` | `csg_uikit_ctx_editor.c:44` | `ctx_editor_registry.js:95` | `editor:paste` | missing in #419, closed |
| `editor_code_context` | `editor_select_all` | Select All | `Ctrl+A` | `2505` | `main.js:8275` | `csg_uikit_ctx_editor.c:50` | `ctx_editor_registry.js:96` | `editor:select-all` | missing in #419, closed |
| `editor_code_context` | `editor_find_refs` | Find References | `Shift+F12` | `2506` | `main.js:18758` | `csg_uikit_ctx_editor.c:61` | `ctx_editor_registry.js:98` | `editor:find-references` | missing in #419, closed |
| `editor_code_context` | `editor_add_to_chat` | Ask Agent About Selection | `Ctrl+L` | `2507` | `main.js:18758` | `csg_uikit_ctx_editor.c:67` | `ctx_editor_registry.js:99` | `editor:ask_agent` | parity with #419 |
| `editor_code_context` | `editor_add_comment` | Comment | `Ctrl+Shift+M` | `2508` | `main.js:13705` | `csg_uikit_ctx_editor.c:73` | `ctx_editor_registry.js:100` | `editor:add-comment` | missing in #419, closed |
| `editor_code_context` | `editor_copy_line_link` | Copy Line Link | - | `2509` | `main.js:17027` | `csg_uikit_ctx_editor.c:84` | `ctx_editor_registry.js:102` | `editor:copy_line_link` | parity with #419 |
| `editor_code_context` | `editor_copy_path` | Copy File Path | - | `2510` | `main.js:18758` | `csg_uikit_ctx_editor.c:90` | `ctx_editor_registry.js:103` | `editor:copy-file-path` | missing in #419, closed |
| `editor_code_context` | `editor_copy_rel_path` | Copy Relative Path | - | `2511` | `main.js:17027` | `csg_uikit_ctx_editor.c:96` | `ctx_editor_registry.js:104` | `editor:copy_rel_path` | parity with #419 |
| `editor_code_context` | `editor_copy_name` | Copy File Name | - | `2512` | `main.js:18759` | `csg_uikit_ctx_editor.c:102` | `ctx_editor_registry.js:105` | `editor:copy-file-name` | missing in #419, closed |
| `editor_code_context` | `editor_open_ext` | Open in External Editor | - | `2513` | `main.js:18782` | `csg_uikit_ctx_editor.c:113` | `ctx_editor_registry.js:107` | `ipc:shell.openEditor` | parity with #419 |
| `editor_code_context` | `editor_reveal` | Reveal in File Manager | - | `2514` | `main.js:3035` | `csg_uikit_ctx_editor.c:119` | `ctx_editor_registry.js:108` | `ipc:shell.reveal` | parity with #419 |
| `editor_code_context` | `editor_toggle_wrap` | Toggle Word Wrap | `Alt+Z` | `2515` | `main.js:18777` | `csg_uikit_ctx_editor.c:125` | `ctx_editor_registry.js:109` | `editor:toggle_wrap` | parity with #419 |
| `editor_code_context` | `editor_view_submenu` | View Options | - | `2516` | `main.js:18775` | `csg_uikit_ctx_editor.c:131` | `ctx_editor_registry.js:110` | `submenu:editor_view_options_sub` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_find` | Search | `Ctrl+F` | `2517` | `main.js:18779` | `csg_uikit_ctx_editor.c:145` | `ctx_editor_registry.js:123` | `editor:toggle-find` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_refresh` | Refresh | - | `2518` | `main.js:18778` | `csg_uikit_ctx_editor.c:151` | `ctx_editor_registry.js:124` | `editor:refresh-file` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_copy_content` | Copy Content | - | `2519` | `main.js:18778` | `csg_uikit_ctx_editor.c:157` | `ctx_editor_registry.js:125` | `editor:copy-content` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_download` | Download File | - | `2520` | `main.js:18778` | `csg_uikit_ctx_editor.c:163` | `ctx_editor_registry.js:126` | `editor:download-file` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_view_diff` | View Diff | - | `2521` | `main.js:18775` | `csg_uikit_ctx_editor.c:169` | `ctx_editor_registry.js:127` | `editor:toggle-diff` | missing in #419, closed |
| `editor_view_options_sub` | `editor_sub_rtl` | Switch to RTL text direction | - | `2522` | `main.js:18780` | `csg_uikit_ctx_editor.c:175` | `ctx_editor_registry.js:128` | `editor:toggle-rtl` | missing in #419, closed |
| `editor_tab_context` | `tab_keep_open` | Keep Open | - | `2523` | `main.js:23357` | `csg_uikit_ctx_editor.c:187` | `ctx_editor_registry.js:141` | `tab:keep-open` | missing menu, closed |
| `editor_tab_context` | `tab_pin` | Pin Tab | - | `2524` | `main.js:23358` | `csg_uikit_ctx_editor.c:193` | `ctx_editor_registry.js:142` | `tab:toggle-pin` | missing menu, closed |
| `editor_tab_context` | `tab_open_new` | Open in New Tab | - | `2525` | `main.js:6181` | `csg_uikit_ctx_editor.c:204` | `ctx_editor_registry.js:144` | `tab:open-in-new-tab` | missing menu, closed |
| `editor_tab_context` | `tab_copy_path` | Copy Path | - | `2526` | `main.js:18766` | `csg_uikit_ctx_editor.c:210` | `ctx_editor_registry.js:145` | `tab:copy-path` | missing menu, closed |
| `editor_tab_context` | `tab_close` | Close Tab | `Ctrl+W` | `2527` | `main.js:23358` | `csg_uikit_ctx_editor.c:221` | `ctx_editor_registry.js:147` | `tab:close` | missing menu, closed |
| `editor_tab_context` | `tab_close_others` | Close Other Tabs | - | `2528` | `main.js:23358` | `csg_uikit_ctx_editor.c:227` | `ctx_editor_registry.js:148` | `tab:close-others` | missing menu, closed |
| `editor_tab_context` | `tab_close_left` | Close Tabs to the Left | - | `2529` | `main.js:23358` | `csg_uikit_ctx_editor.c:233` | `ctx_editor_registry.js:149` | `tab:close-left` | missing menu, closed |
| `editor_tab_context` | `tab_close_right` | Close Tabs to the Right | - | `2530` | `main.js:23359` | `csg_uikit_ctx_editor.c:239` | `ctx_editor_registry.js:150` | `tab:close-right` | missing menu, closed |
| `diff_view_context` | `diff_copy` | Copy Selected Lines | `Ctrl+C` | `2531` | `main.js:7253` | `csg_uikit_ctx_editor.c:251` | `ctx_editor_registry.js:163` | `diff:copy_lines` | parity with #419 |
| `diff_view_context` | `diff_accept` | Accept Hunk | - | `2532` | `main.js:18935` | `csg_uikit_ctx_editor.c:257` | `ctx_editor_registry.js:164` | `diff:accept_hunk` | parity with #419 |
| `diff_view_context` | `diff_revert` | Revert Hunk | - | `2533` | `main.js:23457` | `csg_uikit_ctx_editor.c:263` | `ctx_editor_registry.js:165` | `diff:revert_hunk` | parity with #419 |
| `diff_view_context` | `diff_add_comment` | Comment | `Ctrl+Shift+M` | `2534` | `main.js:13705` | `csg_uikit_ctx_editor.c:274` | `ctx_editor_registry.js:167` | `diff:add-line-comment` | missing in #419, closed |
| `diff_view_context` | `diff_ask_agent` | Ask Agent About Diff | `Ctrl+L` | `2535` | `main.js:18758` | `csg_uikit_ctx_editor.c:280` | `ctx_editor_registry.js:168` | `diff:ask_agent` | parity with #419 |
| `diff_view_context` | `diff_open_file` | Open File at Line | - | `2536` | `main.js:18775` | `csg_uikit_ctx_editor.c:286` | `ctx_editor_registry.js:169` | `diff:open_file` | parity with #419 |
| `diff_view_context` | `diff_toggle_split` | Side-by-Side Diff | - | `2537` | `main.js:18774` | `csg_uikit_ctx_editor.c:297` | `ctx_editor_registry.js:171` | `diff:toggle_split` | parity with #419 |
| `diff_view_context` | `diff_toggle_expand` | Expand Diffs | - | `2538` | `main.js:18774` | `csg_uikit_ctx_editor.c:303` | `ctx_editor_registry.js:172` | `diff:toggle-expand-all` | missing in #419, closed |
| `diff_view_context` | `diff_toggle_ws` | Hide Whitespace Changes | - | `2539` | `main.js:18775` | `csg_uikit_ctx_editor.c:309` | `ctx_editor_registry.js:173` | `diff:toggle-whitespace` | missing in #419, closed |
| `diff_view_context` | `diff_stage` | Stage change | - | `2540` | `main.js:30076` | `csg_uikit_ctx_editor.c:320` | `ctx_editor_registry.js:175` | `diff:stage-change` | missing in #419, closed |
| `diff_view_context` | `diff_unstage` | Unstage change | - | `2541` | `main.js:30076` | `csg_uikit_ctx_editor.c:326` | `ctx_editor_registry.js:176` | `diff:unstage-change` | missing in #419, closed |
| `diff_view_context` | `diff_copy_path` | Copy Path | - | `2542` | `main.js:18766` | `csg_uikit_ctx_editor.c:332` | `ctx_editor_registry.js:177` | `diff:copy-path` | missing in #419, closed |
| `terminal_viewport_context` | `term_copy` | Copy | `Ctrl+Shift+C` | `2543` | `main.js:23036` | `csg_uikit_ctx_editor.c:345` | `ctx_editor_registry.js:190` | `terminal:copy` | parity with #419 |
| `terminal_viewport_context` | `term_paste` | Paste | `Ctrl+Shift+V` | `2544` | `main.js:23036` | `csg_uikit_ctx_editor.c:351` | `ctx_editor_registry.js:191` | `terminal:paste` | parity with #419 |
| `terminal_viewport_context` | `term_select_all` | Select All | `Ctrl+Shift+A` | `2545` | `main.js:15122` | `csg_uikit_ctx_editor.c:357` | `ctx_editor_registry.js:192` | `terminal:select_all` | parity with #419 |
| `terminal_viewport_context` | `term_add_to_chat` | Terminal: Add to Chat | `Ctrl+L` | `2546` | `main.js:1781` | `csg_uikit_ctx_editor.c:368` | `ctx_editor_registry.js:194` | `terminal:add-to-chat` | missing in #419, closed |
| `terminal_viewport_context` | `term_clear` | Clear Terminal | `Ctrl+K` | `2547` | `main.js:22923` | `csg_uikit_ctx_editor.c:374` | `ctx_editor_registry.js:195` | `terminal:clear` | parity with #419 |
| `terminal_viewport_context` | `term_split` | Split Terminal | `Ctrl+Shift+5` | `2548` | `main.js:22925` | `csg_uikit_ctx_editor.c:385` | `ctx_editor_registry.js:197` | `terminal:split` | parity with #419 |
| `terminal_viewport_context` | `term_kill` | Kill Terminal | - | `2549` | `main.js:22924` | `csg_uikit_ctx_editor.c:391` | `ctx_editor_registry.js:198` | `terminal:kill` | parity with #419 |
| `terminal_session_context` | `term_row_split` | Split Terminal | - | `2550` | `main.js:22923` | `csg_uikit_ctx_editor.c:403` | `ctx_editor_registry.js:211` | `terminal:split-session` | missing menu, closed |
| `terminal_session_context` | `term_row_new` | New Terminal | `Ctrl+Shift+` | `2551` | `main.js:22924` | `csg_uikit_ctx_editor.c:409` | `ctx_editor_registry.js:212` | `terminal:new-session` | missing menu, closed |
| `terminal_session_context` | `term_row_clear` | Clear Terminal | - | `2552` | `main.js:22923` | `csg_uikit_ctx_editor.c:415` | `ctx_editor_registry.js:213` | `terminal:clear-session` | missing menu, closed |
| `terminal_session_context` | `term_row_kill` | Kill Terminal | - | `2553` | `main.js:22923` | `csg_uikit_ctx_editor.c:426` | `ctx_editor_registry.js:215` | `terminal:kill-session` | missing menu, closed |
| `output_panel_context` | `out_copy` | Copy | `Ctrl+C` | `2554` | `main.js:7253` | `csg_uikit_ctx_editor.c:438` | `ctx_editor_registry.js:228` | `output:copy-selection` | missing menu, closed |
| `output_panel_context` | `out_copy_all` | Copy Content | - | `2555` | `main.js:18778` | `csg_uikit_ctx_editor.c:444` | `ctx_editor_registry.js:229` | `output:copy-all` | missing menu, closed |
| `output_panel_context` | `out_select_all` | Select All | `Ctrl+A` | `2556` | `main.js:8275` | `csg_uikit_ctx_editor.c:450` | `ctx_editor_registry.js:230` | `output:select-all` | missing menu, closed |
| `output_panel_context` | `out_add_to_chat` | Attach terminal output | - | `2557` | `main.js:23264` | `csg_uikit_ctx_editor.c:461` | `ctx_editor_registry.js:232` | `output:attach-to-chat` | missing menu, closed |
| `output_panel_context` | `out_toggle_wrap` | Toggle Word Wrap | `Alt+Z` | `2558` | `main.js:18777` | `csg_uikit_ctx_editor.c:467` | `ctx_editor_registry.js:233` | `output:toggle-word-wrap` | missing menu, closed |
| `output_panel_context` | `out_clear` | Clear | - | `2559` | `main.js:19109` | `csg_uikit_ctx_editor.c:479` | `ctx_editor_registry.js:235` | `output:clear` | missing menu, closed |
| `file_row_context` | `file_open_new_tab` | Open in New Tab | `Ctrl+Enter` | `2560` | `main.js:6181` | `csg_uikit_ctx_editor.c:491` | `ctx_editor_registry.js:248` | `file:open-in-new-tab` | missing menu, closed |
| `file_row_context` | `file_view_diff` | View Diff | - | `2561` | `main.js:18775` | `csg_uikit_ctx_editor.c:497` | `ctx_editor_registry.js:249` | `file:view-diff` | missing menu, closed |
| `file_row_context` | `file_reveal` | Show in File Explorer | - | `2562` | `main.js:3035` | `csg_uikit_ctx_editor.c:503` | `ctx_editor_registry.js:250` | `ipc:shell.reveal` | missing menu, closed |
| `file_row_context` | `file_copy_path` | Copy Path | `Alt+Ctrl+C` | `2563` | `main.js:18766` | `csg_uikit_ctx_editor.c:514` | `ctx_editor_registry.js:252` | `file:copy-path` | missing menu, closed |
| `file_row_context` | `file_copy_rel` | Copy Relative Path | `Alt+Shift+Ctrl+C` | `2564` | `main.js:18759` | `csg_uikit_ctx_editor.c:520` | `ctx_editor_registry.js:253` | `file:copy-relative-path` | missing menu, closed |
| `file_row_context` | `file_add_to_chat` | Add to Chat | - | `2565` | `main.js:18758` | `csg_uikit_ctx_editor.c:526` | `ctx_editor_registry.js:254` | `file:add-to-chat` | missing menu, closed |
| `file_row_context` | `file_stage` | Stage change | - | `2566` | `main.js:30076` | `csg_uikit_ctx_editor.c:537` | `ctx_editor_registry.js:256` | `file:stage` | missing menu, closed |
| `file_row_context` | `file_unstage` | Unstage change | - | `2567` | `main.js:30076` | `csg_uikit_ctx_editor.c:543` | `ctx_editor_registry.js:257` | `file:unstage` | missing menu, closed |
| `file_row_context` | `file_revert` | Discard unstaged changes | - | `2568` | `main.js:30076` | `csg_uikit_ctx_editor.c:549` | `ctx_editor_registry.js:258` | `file:revert` | missing menu, closed |
| `file_row_context` | `file_refresh` | Refresh | - | `2569` | `main.js:18784` | `csg_uikit_ctx_editor.c:560` | `ctx_editor_registry.js:260` | `file:refresh` | missing menu, closed |
| `editable_input_context` | `edit_undo` | Undo | `Ctrl+Z` | `2570` | `menu.js:85` | `csg_uikit_ctx_editor.c:572` | `ctx_editor_registry.js:274` | `page:undo` | missing menu, closed |
| `editable_input_context` | `edit_redo` | Redo | `Ctrl+Shift+Z` | `2571` | `menu.js:86` | `csg_uikit_ctx_editor.c:578` | `ctx_editor_registry.js:275` | `page:redo` | missing menu, closed |
| `editable_input_context` | `edit_cut` | Cut | `Ctrl+X` | `2572` | `main.js:8217` | `csg_uikit_ctx_editor.c:589` | `ctx_editor_registry.js:277` | `page:cut` | missing menu, closed |
| `editable_input_context` | `edit_copy` | Copy | `Ctrl+C` | `2573` | `main.js:7253` | `csg_uikit_ctx_editor.c:595` | `ctx_editor_registry.js:278` | `page:copy` | missing menu, closed |
| `editable_input_context` | `edit_paste` | Paste | `Ctrl+V` | `2574` | `main.js:8217` | `csg_uikit_ctx_editor.c:601` | `ctx_editor_registry.js:279` | `page:paste` | missing menu, closed |
| `editable_input_context` | `edit_delete` | Delete | - | `2575` | `menu.js:91` | `csg_uikit_ctx_editor.c:607` | `ctx_editor_registry.js:280` | `page:delete` | missing menu, closed |
| `editable_input_context` | `edit_select_all` | Select All | `Ctrl+A` | `2576` | `main.js:8275` | `csg_uikit_ctx_editor.c:618` | `ctx_editor_registry.js:282` | `page:selectAll` | missing menu, closed |
