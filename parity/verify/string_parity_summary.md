# Literal String Parity Audit (https://cantseegravity.int.eli.gift/)

Captured: total=62 static=20 dynamic_excluded=42
Static Literal Match (zero normalization): match=14/20 mismatch=6
Chat UI Templates: pass=6/7 fail=1

## Static DOM Literal Mismatches
- [text] <kbd> id=new-conversation-shortcut expected="Ctrl+Shift+O"
- [text] <span> id=(none) expected="Pinned"
- [aria-label] <button> id=base-ui-:rl: expected="Pinned Actions"
- [aria-label] <button> id=base-ui-:ro: expected="Customize Sidebar"
- [text] <span> id=(none) expected="Unread"
- [aria-label] <section> id=(none) expected="Announcements and tips"

## Chat UI Literal Templates
| Template | Literal | Seat | In Ref Bundle | Our Location | Status |
|---|---|---|---|---|---|
| composer_placeholder | Ask anything, @ to mention, / for actions | @ui-composer @ui-shell | false | web/ui/shell/build_shell.mjs:275 | PASS |
| nav_new_conversation | New Conversation | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:89 | PASS |
| nav_automations | Automations | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:174 | PASS |
| nav_plugins | Plugins | @ui-sidebar @ui-shell | true | web/ui/shell/build_shell.mjs:179 | PASS |
| thinking_for_label | Thought for | @chat-runtime @ui-chat | false | MISSING | FAIL |
| thinking_active_label | Thinking | @chat-runtime @ui-chat | true | web/ui/ports/chat-runtime/chat_runtime.js:66 | PASS |
| copy_action | Copy | @ui-editor @ui-chat | true | web/ui/chat/chat_renderer.js:177 | PASS |
