# Remote Devbox + Device Trust + holyWisp MCP + Sync Audit (https://cantseegravity.int.eli.gift/)

Classification: DESIGN (0 captured reference nodes in parity/dom/live_dom.json; shape + interaction + captured 07_search_modal.json modal geometry + verbatim Material Symbols hashes + live MCP E2E)
Summary: total=9 pass=2 fail=7

| Check | Seat | Status | Detail |
|---|---|---|---|
| remote_dialog_computed_box | @ui-shell | FAIL | remote-trust-dialog not found after clicking #plugins-button |
| remote_dialog_glyph_hashes | @ui-shell @ui-menus | FAIL | svgCount=0 uniqueHashes=[] unmatched=[] |
| untrusted_device_denied | @ui-shell @infra @oauth | FAIL | badge= conn= err="" |
| device_approve_and_connect | @ui-shell @infra @oauth | FAIL | badge= conn= headerIconHash=e3b0c44298 |
| mcp_panel_list_and_run_click | @ui-shell @orchestrator | FAIL | rows=0 hwCi="" events=0 |
| sync_state_click | @ui-shell @sync | FAIL | text="" events=0 |
| disconnect_revoke_and_escape_close | @ui-shell @infra | FAIL | afterDisconnect= afterRevoke=/ escClosed=true |
| zero_secrets_and_zero_exceptions | @oauth @infra @ui-shell | PASS | urlHit=false domHit=false lsHit=false ssHit=false exceptions=0 |
| holywisp_mcp_live_e2e | @orchestrator @infra | PASS | server=holywisp-mcp/2.0.0-c11 tools=120 hw_ci=true callOk=true disc=true prefix={"ok":true,"run":{"id":"6b2e3d77-8c4a","repo":"e9x/cantseegravity","slug":"cantseegravity" |
