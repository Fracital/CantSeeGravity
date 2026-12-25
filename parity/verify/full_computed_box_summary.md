# Full Computed Box & Style Audit (dist/web/index.html)

Visible live nodes: 137 | Matched vs parity/css/computed_styles.json: 41
Result: pass=34 theme_diff=4 fail=3

| Node | Match | Cap idx | Icon | Status | Real Diffs | Theme Diffs |
| --- | --- | ---: | --- | --- | --- | --- |
| svg("") | tag+rect | 17 | - | PASS | 0 | - |
| #sidebar-toggle | aria | 899 | 17x17 | PASS | 0 | - |
| #sidebar-search-button | aria | 904 | 18x18 | PASS | 0 | - |
| #sidebar-pane | aria | 10 | - | THEME_DIFF | 0 | bg-alpha(sidebar_frosted_glass(parity/css/stylesheets/live.css:2252-2257)) |
| #sidebar-top-spacer | tag+text | 894 | - | PASS | 0 | - |
| #sidebar-header-wordmark | tag+text | 896 | - | PASS | 0 | - |
| div("New Conversation Automat") | tag+text | 12 | - | PASS | 0 | - |
| #new-conversation-button | tag+text | 14 | 16x16 | THEME_DIFF | 0 | bg-alpha(nav_link_transparent_over_glass(parity/css/stylesheets/live.css:2252-2257 + media_1798176681725_5f272aaf.png)) |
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
| div("Projects") | tag+rect | 39 | - | FAIL | bg-alpha: transparent(rgba(0, 0, 0, 0)) vs opaque(rgb(17, 17, 20)) | - |
| [data-testid="sidebar-add-project-button"] | aria | 342 | 14x14 | PASS | 0 | - |
| #sidebar-footer | id+rect | 743 | - | PASS | 0 | - |
| #main-sheet | anchor | 756 | - | PASS | 0 | - |
| div("") | tag+rect | 761 | - | PASS | 0 | - |
| #pane-titlebar-toolbar | anchor | 765 | - | PASS | 0 | - |
| #titlebar-more-actions | aria | 767 | 17x17 | PASS | 0 | - |
| #titlebar-edit-button | aria | 772 | 18x18 | PASS | 0 | - |
| #toggle-aux-sidebar | aria | 911 | 17x17 | PASS | 0 | - |
| #home-scroll | id+rect | 786 | - | PASS | 0 | - |
| #antigravity.agentSidePanelInputBox | tag+text | 856 | - | PASS | 0 | - |
| #agent-input-box | anchor | 847 | - | THEME_DIFF | 0 | bg-alpha(composer_card_frosted_glass(parity/css/stylesheets/live.css:2273-2285)) |
| [data-testid="holiday-frost-overlay"] | anchor | 848 | - | FAIL | z-index: 0 vs -1 | - |
| #csg-shell-prompt | aria | 854 | - | FAIL | overflow-x: clip vs hidden | - |
| div("Orchestrator Gemini Neon") | tag+text | 857 | - | PASS | 0 | - |
| button[aria-label="Add Context"] | aria | 858 | 16x16 | PASS | 0 | - |
| button[aria-label="Select model, current: Orchestrator Gemini Neon Medium"] | aria | 865 | 14x14 | PASS | 0 | - |
| span("Gemini Neon Medium") | tag+text | 867 | - | PASS | 0 | - |
| div("Turbo") | tag+text | 870 | - | PASS | 0 | - |
| button[aria-label="Agent permissions preset selector, current: Turbo"] | aria | 871 | 14x14 | PASS | 0 | - |
| span("Turbo") | tag+text | 874 | - | PASS | 0 | - |
| #csg-shell-send | aria | 879 | 16x16 | THEME_DIFF | 0 | bg-alpha(composer_accent_red_buttons(parity/css/stylesheets/live.css:2319-2335)) |
