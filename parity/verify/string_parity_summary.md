# Literal String Parity Audit (https://cantseegravity.int.eli.gift/)

Captured: total=62 static=20 dynamic_excluded=42
Static Literal Match (zero normalization): match=20/20 mismatch=0
Chat UI Templates: pass=7/7 fail=0

## Static DOM Literal Mismatches
None (0 mismatches).

## Chat UI Literal Templates
| Template | Literal | Seat | In Ref Bundle | Our Location | Status |
|---|---|---|---|---|---|
| composer_placeholder | Ask anything, @ to mention, / for actions | @ui-composer @ui-shell | false | web/ui/shell/build_shell.mjs:308 | PASS |
| nav_new_conversation | New Conversation | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:168 | PASS |
| nav_automations | Automations | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:174 | PASS |
| nav_plugins | Plugins | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:180 | PASS |
| thinking_for_label | Thought for | @chat-runtime @ui-chat | false | web/ui/chat/chat_i18n.js:16 | PASS |
| thinking_active_label | Thinking | @chat-runtime @ui-chat | true | web/ui/shell/shell_hydrate.js:2211 | PASS |
| copy_action | Copy | @ui-editor @ui-chat | true | web/ui/shell/shell_hydrate.js:939 | PASS |
