# Full Computed Box & Style Audit (https://cantseegravity.int.eli.gift/)

Visible live nodes: 163 | Matched vs parity/css/computed_styles.json: 83
Result: pass=76 theme_diff=5 fail=2

| Node | Match | Cap idx | Icon | Status | Real Diffs | Theme Diffs |
| --- | --- | ---: | --- | --- | --- | --- |
| div("") | tag+rect | 0 | - | PASS | 0 | - |
| #root | id+rect | 1 | - | FAIL | overflow-x: hidden vs visible; overflow-y: hidden vs visible | - |
| #csg-viewport | id+rect | 2 | - | PASS | 0 | - |
| div("Antigravity New Conversa") | tag+rect | 3 | - | PASS | 0 | - |
| #csg-theme-root | id+rect | 4 | - | PASS | 0 | - |
| #agy-shell | id+rect | 5 | - | THEME_DIFF | 0 | bg-alpha(shell_transparent_for_webgl_ribbons(parity/css/stylesheets/live.css:2078-2230)) |
| #agy-inset-shell | id+rect | 6 | - | THEME_DIFF | 0 | bg-alpha(shell_transparent_for_webgl_ribbons(parity/css/stylesheets/live.css:2078-2230)) |
| svg("") | tag+rect | 17 | - | PASS | 0 | - |
| #sidebar-toggle | aria | 899 | 17x17 | PASS | 0 | - |
| svg("") | tag+rect | 902 | - | PASS | 0 | - |
| svg("") | tag+rect | 907 | - | PASS | 0 | - |
| #sidebar-search-button | aria | 904 | 18x18 | PASS | 0 | - |
| #sidebar-split | id+rect | 7 | - | PASS | 0 | - |
| #sidebar-pane-wrap | id+rect | 8 | - | PASS | 0 | - |
| #sidebar-pane | aria | 10 | - | THEME_DIFF | 0 | bg-alpha(sidebar_frosted_glass(parity/css/stylesheets/live.css:2252-2257)) |
| #sidebar-top-spacer | tag+text | 894 | - | PASS | 0 | - |
| #sidebar-header-wordmark | tag+text | 896 | - | PASS | 0 | - |
| div("New Conversation Ctrl+Sh") | tag+rect | 12 | - | PASS | 0 | - |
| #new-conversation-button | id+rect | 14 | 16x16 | THEME_DIFF | 0 | bg-alpha(nav_link_translucent_over_glass(parity/css/stylesheets/live.css:2252-2257 + Wave 19 #1511 item 1e (82% rgb(21,21,26) glass))) |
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
| span("Pinned") | tag+text | 47 | - | PASS | 0 | - |
| span("Unread") | tag+text | 336 | - | PASS | 0 | - |
| div("Projects") | tag+rect | 39 | - | FAIL | bg-alpha: transparent(rgba(0, 0, 0, 0)) vs opaque(rgb(17, 17, 20)) | - |
| #projects-section-header | id+rect | 45 | - | PASS | 0 | - |
| [data-testid="sidebar-add-project-button"] | aria | 342 | 14x14 | PASS | 0 | - |
| svg("") | tag+rect | 56 | - | PASS | 0 | - |
| #csg-projects-list | id+rect | 58 | - | PASS | 0 | - |
| svg("") | tag+rect | 74 | - | PASS | 0 | - |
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
| #csg-composer-workspace-bar | id+rect | 824 | - | PASS | 0 | - |
| #csg-workspace-picker | tag+text | 832 | 14x14 | PASS | 0 | - |
| svg("") | tag+rect | 834 | - | PASS | 0 | - |
| #csg-workspace-label | tag+text | 132 | - | PASS | 0 | - |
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
| #csg-shell-send | aria | 879 | 16x16 | PASS | 0 | - |
| svg("") | tag+rect | 880 | - | PASS | 0 | - |
| #aux-side-panel-wrap | id+rect | 882 | - | PASS | 0 | - |
