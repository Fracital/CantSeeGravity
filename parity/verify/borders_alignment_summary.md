# Borders, Alignment & Row Presence Audit (https://cantseegravity.int.eli.gift/)

Summary: total=9 pass=8 fail=1

| Check | Seat | Status | Detail |
|---|---|---|---|
| titlebar_logo_row_presence_and_alignment | @ui-brand @ui-shell @ui-header | PASS | present=6/6 unblocked=6/6 ySpread=0px blocked=[] |
| download_install_button_compact_width | @pwa-install @ui-brand @ui-chrome | PASS | id=csg-pwa-install-btn rect=[1689,6,24,24] (expected width<=28px matching 28x24 winbtns) |
| new_conversation_project_remote_switcher | @ui-shell @ui-composer | PASS | id=csg-workspace-picker rect=[664,829,145,28] unblocked=true |
| sidebar_nav_rows_alignment | @ui-sidebar @ui-shell | PASS | new-conversation-button(x=8,w=240,h=32,tx=18) automations-button(x=8,w=240,h=32,tx=18) plugins-button(x=8,w=240,h=32,tx=18) |
| border_composer_card | @ui-composer @ui-assets | PASS | bdW=1px(exp 1px) rad=20px(exp 20px) col=rgba(255, 255, 255, 0.08) |
| border_sidebar_footer | @ui-footer @ui-assets | PASS | bdW=0px(exp 0px) rad=0px(exp 0px) col=rgb(251, 243, 228) |
| border_account_menu | @ui-accounts @ui-assets | PASS | bdW=1px(exp 1px) rad=12px(exp 12px) col=rgba(255, 255, 255, 0.14) |
| border_model_picker_menu | @ui-menus @ui-assets | PASS | bdW=1px(exp 1px) rad=12px(exp 12px) col=rgba(255, 255, 255, 0.14) |
| border_remote_trust_dialog | @ui-shell @ui-assets | FAIL | selector not found: #csg-remote-hub-dialog, [data-testid="remote-trust-dialog"] |
