# Chat Surface Context Menu Parity Table (`ctx-chat`)

Surface ID: `CSG_SURF_ID_CTX_CHAT` (`13`), event ID range `2400..2496` (97 actionable items across 12 menus and 8 submenus).
Owned paths:
- C11 UIKit surface: `src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.h`, `src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c`, `src/uikit/ports/ctx-chat/test_uikit_ctx_chat.c`
- JS drop-in helper: `web/ui/ports/ctx-chat/ctx_chat_menus.js`, `web/ui/ports/ctx-chat/ctx_chat.css`, `web/ui/ports/ctx-chat/test_ctx_chat.mjs`

## Summary vs `@ui-menus` Baseline (#419)

| Menu Target | Reference Anchor | C File & Line | JS File & Line | Items (Actionable) | Submenus | Baseline Diff vs `#419` |
|---|---|---|---|---|---|---|
| `user_message` | `parity/reverse/bundles/main.js:17642-17647` | `csg_uikit_ctx_chat.c:167-196` | `ctx_chat_menus.js:61-74` | 8 (6) | 0 | Split from generic `chat-message`; adds Quote, Edit, Retry, Undo to Here, Delete, timestamp label |
| `agent_message` | `parity/reverse/bundles/main.js:17674-17695` | `csg_uikit_ctx_chat.c:198-227` | `ctx_chat_menus.js:76-96` | 8 (9 w/ sub) | 1 (`Fork`) | Adds Copy as Markdown, Quote, Regenerate, Fork 3-target submenu, Good/Bad Response checkboxes |
| `conversation_row` | `parity/reverse/bundles/main.js:20115-20146` | `csg_uikit_ctx_chat.c:229-313` | `ctx_chat_menus.js:98-167` | 24 (33 w/ sub) | 6 (`Snooze`, `Move to Group`, `Move to Project`, `Copy`, `Fork`, `Split`) | Closes full `H6d` menu: Inbox triage (Wake/Resolve/Snooze), Group/Project submenus, Stop, Archive, Telemetry |
| `conversation_row_archived` | `parity/reverse/bundles/main.js:20139` | `csg_uikit_ctx_chat.c:315-323` | `ctx_chat_menus.js:169-178` | 2 (2) | 0 | Missing in `#419`; adds Restore and Delete Permanently |
| `conversation_group` | `parity/reverse/bundles/main.js:22560-22571` | `csg_uikit_ctx_chat.c:325-357` | `ctx_chat_menus.js:180-196` | 9 (7) | 0 | Missing in `#419`; adds Sort By radio group + Rename/Move Up/Move Down/Delete Group |
| `agent_row` | `parity/reverse/bundles/main.js:20221-20225` | `csg_uikit_ctx_chat.c:359-407` | `ctx_chat_menus.js:198-218` | 13 (10) | 0 | Combines `A7d` sidebar actions (Hide/Move Up/Move Down/Delete) + subagent tree actions |
| `tool_call_card` | `parity/reverse/bundles/main.js:14499,18350,18545` | `csg_uikit_ctx_chat.c:409-445` | `ctx_chat_menus.js:220-237` | 10 (8) | 0 | Adds Copy Command, Retry, View Logs, Approve, Deny alongside Expand/Copy Name/Copy Output |
| `composer_attachment` | `parity/reverse/bundles/main.js:6181,8313,8515` | `csg_uikit_ctx_chat.c:447-468` | `ctx_chat_menus.js:239-252` | 6 (5) | 0 | Missing in `#419`; adds Open in Tab, Copy Path, Copy Name, Quote in Composer, Remove |
| `composer_input` | `parity/reverse/bundles/main.js:8217,8274-8275` | `csg_uikit_ctx_chat.c:470-484` | `ctx_chat_menus.js:254-265` | 4 (4) | 0 | Missing in `#419`; binds `#antigravity.agentSidePanelInputBox` + `[data-testid="agent-input-box"]` |
| `chat_link` | `parity/reverse/bundles/main.js:7072-7080,17489` | `csg_uikit_ctx_chat.c:486-497` | `ctx_chat_menus.js:267-285` | 3 (6 w/ sub) | 1 (`Open In`) | Adds `Open In` submenu (Built-in Browser, New Tab, Open in New Window, Settings) + Copy Selection |
| `media_item` | `parity/reverse/bundles/main.js:6180-6201` | `csg_uikit_ctx_chat.c:499-513` | `ctx_chat_menus.js:287-298` | 4 (4) | 0 | Exact `QDb` parity (Open in Tab, Open in New Tab, Copy Image, Save Image) |
| `text_selection` | `parity/reverse/bundles/main.js:7253,1776,13704` | `csg_uikit_ctx_chat.c:515-526` | `ctx_chat_menus.js:300-310` | 3 (3) | 0 | Missing in `#419`; adds `ROb` Copy + Quote Selection + Add to Chat (`Ctrl+L`) |

## Exhaustive Item & Fired Action Matrix (97 Actionable Items, Event IDs `2400..2496`)

| Event ID | Menu | Item ID | Label | Kind | Icon | Shortcut | Reference Anchor | Fired Action |
|---|---|---|---|---|---|---|---|---|
| 2400 | `user_message` | `copy-message` | Copy Message | normal | `content_copy` | `Ctrl+C` | `main.js:17642` | `chat.user_message.copy` |
| 2401 | `user_message` | `quote-message` | Quote Selection | normal | `format_quote` | `Ctrl+L` | `main.js:13704` | `chat.user_message.quote` |
| 2402 | `user_message` | `edit-message` | Edit Message | normal | `edit` | `E` | `main.js:17642` | `chat.user_message.edit` |
| 2403 | `user_message` | `retry-message` | Retry | normal | `refresh` | `R` | `main.js:17645` | `chat.user_message.retry` |
| 2404 | `user_message` | `undo-to-here` | Undo to Here | normal | `undo` | - | `main.js:17643` | `chat.user_message.undo_to_here` |
| 2405 | `user_message` | `delete-message` | Delete | normal (destructive) | `delete` | - | `main.js:17645` | `chat.user_message.delete` |
| 2406 | `agent_message` | `copy-agent-message` | Copy | normal | `content_copy` | `Ctrl+C` | `main.js:17693` | `chat.agent_message.copy` |
| 2407 | `agent_message` | `copy-agent-markdown` | Copy as Markdown | normal | `markdown` | - | `main.js:1782` | `chat.agent_message.copy_markdown` |
| 2408 | `agent_message` | `quote-agent-message` | Quote | normal | `format_quote` | `Ctrl+L` | `main.js:13704` | `chat.agent_message.quote` |
| 2409 | `agent_message` | `regenerate-response` | Regenerate | normal | `refresh` | - | `main.js:17688` | `chat.agent_message.regenerate` |
| 2410 | `agent_message` | `fork-1` | Fork in Current Workspace | submenu item | `fork_left` | - | `main.js:17674` | `chat.agent_message.fork_current` |
| 2411 | `agent_message` | `fork-2` | Fork in Shared Workspace | submenu item | `fork_left` | - | `main.js:17674` | `chat.agent_message.fork_worktree` |
| 2412 | `agent_message` | `fork-3` | Fork in New Workspace | submenu item | `fork_left` | - | `main.js:17674` | `chat.agent_message.fork_new_workspace` |
| 2413 | `agent_message` | `feedback-good` | Good Response | checkbox | `thumb_up` | - | `main.js:17694` | `chat.agent_message.feedback_good` |
| 2414 | `agent_message` | `feedback-bad` | Bad Response | checkbox | `thumb_down` | - | `main.js:17694` | `chat.agent_message.feedback_bad` |
| 2415 | `conversation_row` | `inbox-unsnooze` | Wake now | normal | `inbox` | - | `main.js:20140` | `chat.conversation.unsnooze` |
| 2416 | `conversation_row` | `inbox-resolve` | Resolve | normal | `check` | `E` | `main.js:20140` | `chat.conversation.resolve` |
| 2417 | `conversation_row` | `snooze-one_hour` | In 1 hour | submenu item | - | `1h` | `main.js:16746` | `chat.conversation.snooze_1h` |
| 2418 | `conversation_row` | `snooze-three_hours` | In 3 hours | submenu item | - | `3h` | `main.js:16747` | `chat.conversation.snooze_3h` |
| 2419 | `conversation_row` | `snooze-tomorrow` | Tomorrow | submenu item | - | `9:00 AM` | `main.js:16747` | `chat.conversation.snooze_tomorrow` |
| 2420 | `conversation_row` | `snooze-next_week` | Next week | submenu item | - | `Mon 9:00 AM` | `main.js:16747` | `chat.conversation.snooze_next_week` |
| 2421 | `conversation_row` | `mark-read` | Mark Unread | normal | `mark_chat_unread` | - | `main.js:20141` | `chat.conversation.toggle_read` |
| 2422 | `conversation_row` | `rename` | Rename | normal | `edit` | - | `main.js:20141` | `chat.conversation.rename` |
| 2423 | `conversation_row` | `pin` | Pin | normal | `keep` | `P` | `main.js:20141` | `chat.conversation.toggle_pin` |
| 2424 | `conversation_row` | `pin-workspace` | Pin Entire Project | normal | `keep` | - | `main.js:20141` | `chat.conversation.toggle_pin_workspace` |
| 2425 | `conversation_row` | `group-new` | New Group | submenu item | `add` | - | `main.js:20116` | `chat.conversation.group_new` |
| 2426 | `conversation_row` | `group-remove` | Remove from Group | submenu item | `remove` | - | `main.js:20117` | `chat.conversation.group_remove` |
| 2427 | `conversation_row` | `project-new` | New Project... | submenu item | `add` | - | `main.js:20125` | `chat.conversation.project_new` |
| 2428 | `conversation_row` | `project-remove` | Remove from Project | submenu item | `remove` | - | `main.js:20127` | `chat.conversation.project_remove` |
| 2429 | `conversation_row` | `open-in-new-tab` | Open in New Tab | normal | `open_in_new` | - | `main.js:20143` | `chat.conversation.open_new_tab` |
| 2430 | `conversation_row` | `copy-link` | Copy Link | normal | `link` | - | `main.js:20142` | `chat.conversation.copy_link` |
| 2431 | `conversation_row` | `copy-0` | Conversation Link | submenu item | - | - | `main.js:20130` | `chat.conversation.copy_link_sub` |
| 2432 | `conversation_row` | `copy-1` | Conversation Name | submenu item | - | - | `main.js:20131` | `chat.conversation.copy_name` |
| 2433 | `conversation_row` | `copy-2` | Conversation ID | submenu item | - | - | `main.js:20131` | `chat.conversation.copy_id` |
| 2434 | `conversation_row` | `copy-3` | Workspace Name | submenu item | - | - | `main.js:20131` | `chat.conversation.copy_workspace` |
| 2435 | `conversation_row` | `fork-0` | Fork in Current Workspace | submenu item | - | - | `main.js:20143` | `chat.conversation.fork_current` |
| 2436 | `conversation_row` | `fork-1` | Fork in Shared Workspace | submenu item | - | - | `main.js:20143` | `chat.conversation.fork_worktree` |
| 2437 | `conversation_row` | `fork-2` | Fork in New Workspace | submenu item | - | - | `main.js:20143` | `chat.conversation.fork_new_workspace` |
| 2438 | `conversation_row` | `split-right` | Split Right | submenu item | - | `Ctrl+\` | `main.js:20128` | `chat.conversation.split_right` |
| 2439 | `conversation_row` | `split-down` | Split Down | submenu item | - | - | `main.js:20128` | `chat.conversation.split_down` |
| 2440 | `conversation_row` | `replace-with-new` | Replace with New | submenu item | - | - | `main.js:20129` | `chat.conversation.replace_new` |
| 2441 | `conversation_row` | `remove-from-split` | Remove from Split | submenu item | - | - | `main.js:20129` | `chat.conversation.remove_split` |
| 2442 | `conversation_row` | `share` | Share | normal | `link_2` | - | `main.js:20143` | `chat.conversation.share` |
| 2443 | `conversation_row` | `view-debug` | View Debug | normal | `bug_report` | - | `main.js:20142` | `chat.conversation.view_debug` |
| 2444 | `conversation_row` | `stop` | Stop | normal | `stop_circle` | - | `main.js:20144` | `chat.conversation.stop` |
| 2445 | `conversation_row` | `archive` | Archive | normal | `archive` | `Ctrl+Shift+A` | `main.js:20144` | `chat.conversation.archive` |
| 2446 | `conversation_row` | `delete` | Delete | normal (destructive) | `delete` | - | `main.js:20145` | `chat.conversation.delete` |
| 2447 | `conversation_row` | `telemetry` | Telemetry | checkbox | `visibility` | - | `main.js:20145` | `chat.conversation.toggle_telemetry` |
| 2448 | `conversation_row_archived` | `restore` | Restore | normal | `unarchive` | - | `main.js:20139` | `chat.conversation.restore` |
| 2449 | `conversation_row_archived` | `delete` | Delete Permanently | normal (destructive) | `delete` | - | `main.js:20139` | `chat.conversation.delete_permanent` |
| 2450 | `conversation_group` | `sort-last_updated` | Last Updated | radio | - | - | `main.js:22561` | `chat.group.sort_last_updated` |
| 2451 | `conversation_group` | `sort-last_user_prompt` | Last Prompt | radio | - | - | `main.js:22561` | `chat.group.sort_last_prompt` |
| 2452 | `conversation_group` | `sort-custom` | Custom Order | radio | - | - | `main.js:22561` | `chat.group.sort_custom` |
| 2453 | `conversation_group` | `rename` | Rename Group | normal | `edit` | - | `main.js:22563` | `chat.group.rename` |
| 2454 | `conversation_group` | `move-up` | Move Up | normal | `arrow_upward` | - | `main.js:22563` | `chat.group.move_up` |
| 2455 | `conversation_group` | `move-down` | Move Down | normal | `arrow_downward` | - | `main.js:22564` | `chat.group.move_down` |
| 2456 | `conversation_group` | `delete` | Delete Group | normal (destructive) | `delete` | - | `main.js:22564` | `chat.group.delete` |
| 2457 | `agent_row` | `agent-open` | Open Subagent | normal | `open_in_new` | - | `main.js:20222` | `chat.agent.open` |
| 2458 | `agent_row` | `agent-toggle-children` | Expand / Collapse Children | normal | `unfold_more` | - | `main.js:20222` | `chat.agent.toggle_children` |
| 2459 | `agent_row` | `agent-copy-id` | Copy Cascade ID | normal | `content_copy` | - | `main.js:20131` | `chat.agent.copy_id` |
| 2460 | `agent_row` | `agent-approve` | Approve | normal | `check_circle` | - | `main.js:17695` | `chat.agent.approve` |
| 2461 | `agent_row` | `agent-deny` | Deny | normal | `cancel` | - | `main.js:17695` | `chat.agent.deny` |
| 2462 | `agent_row` | `agent-stop` | Stop Subagent | normal (destructive) | `stop_circle` | - | `main.js:20144` | `chat.agent.stop` |
| 2463 | `agent_row` | `hide` | Hide from Sidebar | normal | `visibility_off` | - | `main.js:20223` | `chat.agent.hide` |
| 2464 | `agent_row` | `move-up` | Move Up | normal | `arrow_upward` | - | `main.js:20224` | `chat.agent.move_up` |
| 2465 | `agent_row` | `move-down` | Move Down | normal | `arrow_downward` | - | `main.js:20224` | `chat.agent.move_down` |
| 2466 | `agent_row` | `delete` | Delete | normal (destructive) | `delete` | - | `main.js:20225` | `chat.agent.delete` |
| 2467 | `tool_call_card` | `tool-toggle-output` | Expand / Collapse Output | normal | `unfold_more` | - | `main.js:18545` | `chat.tool.toggle_output` |
| 2468 | `tool_call_card` | `tool-copy-command` | Copy Command | normal | `terminal` | - | `main.js:18545` | `chat.tool.copy_command` |
| 2469 | `tool_call_card` | `tool-copy-name` | Copy Native Tool Name | normal | `content_copy` | - | `main.js:18350` | `chat.tool.copy_name` |
| 2470 | `tool_call_card` | `tool-copy-result` | Copy Output | normal | `content_copy` | - | `main.js:14499` | `chat.tool.copy_result` |
| 2471 | `tool_call_card` | `tool-retry` | Retry | normal | `refresh` | - | `main.js:18350` | `chat.tool.retry` |
| 2472 | `tool_call_card` | `tool-view-logs` | View Logs | normal | `description` | - | `main.js:18350` | `chat.tool.view_logs` |
| 2473 | `tool_call_card` | `tool-approve` | Approve | normal | `check_circle` | - | `main.js:17695` | `chat.tool.approve` |
| 2474 | `tool_call_card` | `tool-deny` | Deny | normal (destructive) | `cancel` | - | `main.js:17695` | `chat.tool.deny` |
| 2475 | `composer_attachment` | `attachment-open` | Open in Tab | normal | `open_in_new` | - | `main.js:6181` | `chat.attachment.open` |
| 2476 | `composer_attachment` | `attachment-copy-path` | Copy Path | normal | `content_copy` | - | `main.js:8515` | `chat.attachment.copy_path` |
| 2477 | `composer_attachment` | `attachment-copy-name` | Copy Name | normal | `content_copy` | - | `main.js:8515` | `chat.attachment.copy_name` |
| 2478 | `composer_attachment` | `attachment-quote` | Quote in Composer | normal | `format_quote` | - | `main.js:13704` | `chat.attachment.quote` |
| 2479 | `composer_attachment` | `attachment-remove` | Remove | normal (destructive) | `delete` | - | `main.js:8313` | `chat.attachment.remove` |
| 2480 | `composer_input` | `cut` | Cut | normal | `content_cut` | `Ctrl+X` | `main.js:8217` | `chat.composer.cut` |
| 2481 | `composer_input` | `copy` | Copy | normal | `content_copy` | `Ctrl+C` | `main.js:7253` | `chat.composer.copy` |
| 2482 | `composer_input` | `paste` | Paste | normal | `content_paste` | `Ctrl+V` | `main.js:8217` | `chat.composer.paste` |
| 2483 | `composer_input` | `select-all` | Select All | normal | `select_all` | `Ctrl+A` | `main.js:8275` | `chat.composer.select_all` |
| 2484 | `chat_link` | `copy-selection` | Copy | normal | `content_copy` | `Ctrl+C` | `main.js:7075` | `chat.link.copy_selection` |
| 2485 | `chat_link` | `open-in-builtin-browser` | Built-in Browser | submenu item | - | - | `main.js:7075` | `chat.link.open_preview` |
| 2486 | `chat_link` | `open-in-new-tab` | New Tab | submenu item | - | - | `main.js:7076` | `chat.link.open_external` |
| 2487 | `chat_link` | `open-in-new-window` | Open in New Window | submenu item | - | - | `main.js:17495` | `chat.link.open_new_window` |
| 2488 | `chat_link` | `link-context-menu-open-settings` | Settings | submenu item | `settings` | - | `main.js:7078` | `chat.link.open_settings` |
| 2489 | `chat_link` | `copy-link` | Copy Link | normal | `link` | - | `main.js:7077` | `chat.link.copy_link` |
| 2490 | `media_item` | `open-in-tab` | Open in Tab | normal | `open_in_new` | - | `main.js:6181` | `chat.media.open_in_tab` |
| 2491 | `media_item` | `open-in-new-tab` | Open in New Tab | normal | `open_in_new` | - | `main.js:6181` | `chat.media.open_in_new_tab` |
| 2492 | `media_item` | `copy-image` | Copy Image | normal | `content_copy` | - | `main.js:6180` | `chat.media.copy_image` |
| 2493 | `media_item` | `save-image` | Save Image | normal | `download` | - | `main.js:6180` | `chat.media.save` |
| 2494 | `text_selection` | `copy` | Copy | normal | `content_copy` | `Ctrl+C` | `main.js:7253` | `chat.selection.copy` |
| 2495 | `text_selection` | `quote-selection` | Quote Selection | normal | `format_quote` | - | `main.js:13704` | `chat.selection.quote` |
| 2496 | `text_selection` | `add-to-chat` | Add to Chat | normal | `ads_click` | `Ctrl+L` | `main.js:1776` | `chat.selection.add_to_chat` |
