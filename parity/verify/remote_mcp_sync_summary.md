# Remote Devbox + Device Trust + holyWisp MCP + Sync Audit (https://cantseegravity.int.eli.gift/)

Classification: DESIGN (0 captured reference nodes in parity/dom/live_dom.json; shape + interaction + captured 07_search_modal.json modal geometry + verbatim Material Symbols hashes + live MCP E2E)
Summary: total=9 pass=9 fail=0

| Check | Seat | Status | Detail |
|---|---|---|---|
| remote_dialog_computed_box | @ui-shell | PASS | clickOpen=true rect=[595,167,640,650] rad=12px bd=1px blur=blur(10px) sections=4/4 |
| remote_dialog_glyph_hashes | @ui-shell @ui-menus | PASS | svgCount=10 uniqueHashes=["efff5134bd","922cf84aa9","8c0754e8a0","8bf8fd6e03"] unmatched=[] |
| untrusted_device_denied | @ui-shell @infra @oauth | PASS | badge=PENDING conn=Disconnected err="Untrusted device denied: approve device trust before connecting." |
| device_approve_and_connect | @ui-shell @infra @oauth | PASS | badge=TRUSTED conn=Connected headerIconHash=ba61fa4a37 |
| mcp_panel_list_and_run_click | @ui-shell @orchestrator | PASS | rows=4 hwCi="hw_ci done Run" events=1 |
| sync_state_click | @ui-shell @sync | PASS | text="Sync Chain (holyWisp Identity, E2EE Opaque): synced Sync Now" events=1 |
| disconnect_revoke_and_escape_close | @ui-shell @infra | PASS | afterDisconnect=Disconnected afterRevoke=REVOKED/Disconnected escClosed=true |
| zero_secrets_and_zero_exceptions | @oauth @infra @ui-shell | PASS | urlHit=false domHit=false lsHit=false ssHit=false exceptions=0 |
| holywisp_mcp_live_e2e | @orchestrator @infra | PASS | server=holywisp-mcp/2.0.0-c11 tools=120 hw_ci=true callOk=true disc=true prefix={"ok":true,"run":{"id":"6b2e3023-ed34","repo":"e9x/cantseegravity","slug":"cantseegravity" |
