# Full Computed Box & Style Audit (https://cantseegravity.int.eli.gift/)

Visible live nodes: 154 | Matched vs parity/css/computed_styles.json: 81
Result: pass=69 theme_diff=7 fail=5

| Node | Match | Cap idx | Icon | Status | Real Diffs | Theme Diffs |
| --- | --- | ---: | --- | --- | --- | --- |
| #root | id+rect | 0 | - | PASS | 0 | - |
| #csg-viewport | id+rect | 1 | - | PASS | 0 | - |
| div("Antigravity New Conversa") | tag+rect | 2 | - | PASS | 0 | - |
| #csg-theme-root | id+rect | 3 | - | PASS | 0 | - |
| #agy-shell | id+rect | 4 | - | PASS | 0 | - |
| #agy-inset-shell | id+rect | 5 | - | THEME_DIFF | 0 | bg-alpha(shell_transparent_for_webgl_ribbons(parity/css/stylesheets/live.css:2078-2230)) |
| svg("") | tag+rect | 17 | - | PASS | 0 | - |
| #sidebar-toggle | aria | 899 | 17x17 | PASS | 0 | - |
| svg("") | tag+rect | 902 | - | PASS | 0 | - |
| svg("") | tag+rect | 907 | - | PASS | 0 | - |
| #sidebar-search-button | aria | 904 | 18x18 | PASS | 0 | - |
| #sidebar-split | id+rect | 6 | - | THEME_DIFF | 0 | bg-alpha(shell_transparent_for_webgl_ribbons(parity/css/stylesheets/live.css:2078-2230)) |
| #sidebar-pane-wrap | id+rect | 8 | - | PASS | 0 | - |
| #sidebar-pane | aria | 10 | - | THEME_DIFF | 0 | bg-alpha(sidebar_frosted_glass(parity/css/stylesheets/live.css:2252-2257)) |
| #sidebar-top-spacer | tag+text | 894 | - | PASS | 0 | - |
| #sidebar-header-wordmark | tag+text | 896 | - | PASS | 0 | - |
| div("New Conversation Ctrl+Sh") | tag+rect | 12 | - | PASS | 0 | - |
| #new-conversation-button | id+rect | 14 | 16x16 | THEME_DIFF | 0 | bg-alpha(nav_link_transparent_over_glass(parity/css/stylesheets/live.css:2252-2257 + media_1798176681725_5f272aaf.png)) |
| span("") | tag+rect | 15 | 16x16 | PASS | 0 | - |
| svg("") | tag+rect | 23 | - | PASS | 0 | - |
| span("New Conversation") | tag+text | 19 | - | PASS | 0 | - |
| #automations-button | tag+text | 20 | 16x16 | PASS | 0 | - |
| span("") | tag+rect | 21 | 16x16 | PASS | 0 | - |
| svg("") | tag+rect | 30 | - | PASS | 0 | - |
| span("Automations") | tag+text | 25 | - | PASS | 0 | - |
| #plugins-button | tag+text | 27 | 16x16 | PASS | 0 | - |
| span("") | tag+rect | 28 | 16x16 | PASS | 0 | - |
| span("Plugins") | tag+text | 32 | - | PASS | 0 | - |
| #sidebar-divider | id+rect | 33 | - | PASS | 0 | - |
| div("Pinned Unread Projects C") | tag+rect | 34 | - | PASS | 0 | - |
| #conversation-list-sidebar | id+rect | 35 | - | PASS | 0 | - |
| span("Pinned") | tag+text | 47 | - | FAIL | line-height: 20px vs 16px; overflow-x: visible vs hidden; overflow-y: visible vs hidden | - |
| span("Unread") | tag+text | 336 | - | FAIL | line-height: 20px vs 16px; overflow-x: visible vs hidden; overflow-y: visible vs hidden | - |
| div("Projects") | tag+rect | 39 | - | THEME_DIFF | 0 | bg-alpha(sidebar_section_header_glass(parity/css/stylesheets/live.css:2252-2257 (bg-sidebar translucent in Christmas glass))) |
| #projects-section-header | id+rect | 45 | - | PASS | 0 | - |
| [data-testid="sidebar-add-project-button"] | aria | 342 | 14x14 | PASS | 0 | - |
| svg("") | tag+rect | 56 | - | PASS | 0 | - |
| #csg-projects-list | id+rect | 58 | - | PASS | 0 | - |
| #csg-conversations-list | id+rect | 78 | - | PASS | 0 | - |
| #sidebar-footer | id+rect | 743 | - | PASS | 0 | - |
| #sidebar-sash | id+rect | 752 | - | PASS | 0 | - |
| div("") | tag+rect | 750 | - | PASS | 0 | - |
| #aux-pane-split | id+rect | 755 | - | PASS | 0 | - |
| #main-sheet | anchor | 756 | - | PASS | 0 | - |
| div("") | tag+rect | 761 | - | PASS | 0 | - |
| #pane-titlebar-toolbar | anchor | 765 | - | PASS | 0 | - |
| #titlebar-more-actions | aria | 767 | 17x17 | PASS | 0 | - |
| #titlebar-edit-button | aria | 772 | 18x18 | PASS | 0 | - |
| svg("") | tag+rect | 770 | - | PASS | 0 | - |
| #toggle-aux-sidebar | aria | 911 | 17x17 | PASS | 0 | - |
| svg("") | tag+rect | 914 | - | PASS | 0 | - |
| #home-scroll | id+rect | 786 | - | PASS | 0 | - |
| #csg-slot-composer | id+rect | 795 | - | PASS | 0 | - |
| div("cantseegravity main This") | tag+rect | 796 | - | PASS | 0 | - |
| #csg-composer-workspace-bar | id+rect | 824 | - | FAIL | line-height: 16px vs 20px | - |
| #csg-workspace-picker | tag+text | 832 | 14x14 | FAIL | line-height: 16px vs 20px | - |
| svg("") | tag+rect | 834 | - | PASS | 0 | - |
| #csg-workspace-label | tag+text | 132 | - | FAIL | line-height: 16px vs 20px; overflow-x: visible vs hidden; overflow-y: visible vs hidden | - |
| svg("") | tag+rect | 837 | - | PASS | 0 | - |
| svg("") | tag+rect | 842 | - | PASS | 0 | - |
| #antigravity.agentSidePanelInputBox | tag+text | 856 | - | PASS | 0 | - |
| [data-testid="holiday-snow-overlay"] | tag+rect | 797 | - | PASS | 0 | - |
| #csg-snow-canvas | id+rect | 819 | - | PASS | 0 | - |
| svg("") | tag+rect | 822 | - | PASS | 0 | - |
| #agent-input-box | anchor | 847 | - | THEME_DIFF | 0 | bg-alpha(composer_card_frosted_glass(parity/css/stylesheets/live.css:2273-2285)) |
| [data-testid="holiday-frost-overlay"] | anchor | 848 | - | PASS | 0 | - |
| #csg-frost-canvas | id+rect | 849 | - | PASS | 0 | - |
| #csg-shell-prompt | aria | 854 | - | PASS | 0 | - |
| div("Orchestrator Gemini Neon") | tag+rect | 850 | - | PASS | 0 | - |
| div("Orchestrator Gemini Neon") | tag+text | 857 | - | PASS | 0 | - |
| button[aria-label="Add Context"] | aria | 858 | 16x16 | PASS | 0 | - |
| svg("") | tag+rect | 859 | - | PASS | 0 | - |
| button[aria-label="Select model, current: Orchestrator Gemini Neon Medium"] | aria | 865 | 14x14 | PASS | 0 | - |
| span("Gemini Neon Medium") | tag+text | 867 | - | PASS | 0 | - |
| div("Turbo") | tag+text | 870 | - | PASS | 0 | - |
| button[aria-label="Agent permissions preset selector, current: Turbo"] | aria | 871 | 14x14 | PASS | 0 | - |
| span("Turbo") | tag+text | 874 | - | PASS | 0 | - |
| svg("") | tag+rect | 875 | - | PASS | 0 | - |
| #csg-shell-send | aria | 879 | 16x16 | THEME_DIFF | 0 | bg-alpha(composer_accent_red_buttons(parity/css/stylesheets/live.css:2319-2335)) |
| svg("") | tag+rect | 880 | - | PASS | 0 | - |
| #aux-side-panel-wrap | id+rect | 882 | - | PASS | 0 | - |
