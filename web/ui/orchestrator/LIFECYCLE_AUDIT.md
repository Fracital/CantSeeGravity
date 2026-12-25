# Orchestrator Turn Lifecycle Audit

Source-of-truth reconstruction from the captured Antigravity baseline
(`parity/reverse/bundles/main.js`, `parity/reverse/js_analysis/ipc_channels.json`,
and `parity/reverse/language_server/rpc_paths.json`).

## 1. Turn Lifecycle Mapping

| Lifecycle Step | Stock Event / RPC / Enum | Artifact & Locator | CantSeeGravity C11 Implementation |
|---|---|---|---|
| Start cascade | `startCascade` (`cascadeId`, `source`, `workspaceUri`, `requestedModel`) | `parity/reverse/bundles/main.js` L7343, L7352, L7356 | `CSG_ORCH_MSG_START_CASCADE` / `csg_orch_client_start_cascade()` |
| Send user message | `sendUserCascadeMessage` (`cascadeId`, `items`, `cascadeConfig`, `customAgentSpec`, `senderWindowId`) | `parity/reverse/bundles/main.js` L7353, L7357, L16629, L20398 | `CSG_ORCH_MSG_SEND_USER_MESSAGE` / `csg_orch_client_send_message()` |
| Stream subscription | `streamAgentStateUpdates` / `consumeAgentStateStream` (`Xda`), perf mark `agent_state_update` | `parity/reverse/bundles/main.js` L1209-L1212, L7343, L7352 | `CSG_ORCH_MSG_AGENT_STATE_UPDATE` over `CSG_CHAN_RELIABLE_ORDERED` |
| State reducer | `Kda` (`conversationId`, `status`, `fullyIdle`, `trajectoryFileDiffsUpdate`, `backgroundTasksUpdate`) & `Jda` (`stepsUpdate`, `lastStepType`, `lastStepError`, `parentReferences`) | `parity/reverse/bundles/main.js` L1196-L1206 | `client_apply_update()` in `src/orchestrator/csg_orchestrator.c` and `OrchestratorChatBridge.applyUpdate()` |
| Run status enum | `CascadeRunStatus`: `UNSPECIFIED=0`, `IDLE=1`, `RUNNING=2`, `CANCELING=3`, `BUSY=4` | `parity/reverse/bundles/main.js` L1015 | `csg_orch_run_status_t` in `src/orchestrator/csg_orchestrator_proto.h` |
| Step status enum | `CortexStepStatus`: `UNSPECIFIED=0`, `PENDING=1`, `RUNNING=2`, `DONE=3`, `INVALID=4`, `CLEARED=5`, `CANCELED=6`, `ERROR=7`, `GENERATING=8`, `WAITING=9`, `QUEUED=11`, `INTERRUPTED=12` | `parity/reverse/bundles/main.js` L1013 | `csg_orch_step_status_t` in `src/orchestrator/csg_orchestrator_proto.h` |
| Step type enum | `CortexStepType`: `FINISH=2`, `CODE_ACTION=5`, `GREP_SEARCH=7`, `VIEW_FILE=8`, `LIST_DIRECTORY=9`, `USER_INPUT=14`, `PLANNER_RESPONSE=15`, `ERROR_MESSAGE=17`, `RUN_COMMAND=21`, `CHECKPOINT=23`, `FIND=25`, `SEARCH_WEB=33`, `MCP_TOOL=38`, `FILE_CHANGE=86`, `INVOKE_SUBAGENT=127`, `GENERIC=132`, `ASK_QUESTION=138` | `parity/reverse/bundles/main.js` L1027-L1031 | `csg_orch_step_type_t` in `src/orchestrator/csg_orchestrator_proto.h` |
| Streaming phases | `phase:loading`, `phase:thinking`, `phase:thinking-ellipsis`, `phase:working` | `parity/reverse/bundles/main.js` L13447-L13453; `parity/reverse/js_analysis/ipc_channels.json` | `csg_orch_phase_t` / `csg_orch_phase_name()` |
| Tool call & native translation | `CortexStepMetadata.toolCall`, `toolAction`, `toolSummary`, `RUN_COMMAND` / `CODE_ACTION` | `parity/reverse/bundles/main.js` L1190-L1194 | `csg_orch_translate_tool_call()` delegating to `@oauth` `csg_adapter_to_native_call()` |
| Approval request | `CORTEX_STEP_STATUS_WAITING` + `handleCascadeUserInteraction` (`CascadeUserInteractionSchema`, `data-testid="subagent-approve"`, `data-testid="subagent-deny"`) | `parity/reverse/bundles/main.js` L928, L7355, L17898, L19248, L21857-L21858 | `CSG_ORCH_MSG_USER_INTERACTION` / `csg_orch_client_respond_interaction()` |
| Subagent spawn & join | `CortexStepType.INVOKE_SUBAGENT` (127), `subtrajectory`, `parentReferences`, `subagent-expand`, `subagent-steps-toggle`, `subagent-node-children-toggle`, `subagents-see-more-toggle` | `parity/reverse/bundles/main.js` L1028, L1196-L1197, L21854-L21867, L23137, L23244-L23250 | `CSG_ORCH_ACT_SUBAGENT` two-stage spawn + child trajectory + parent join |
| Cancellation | `cancelCascadeInvocation`, `forceStopCascadeTree`, `cancelCascadeSteps` | `parity/reverse/bundles/main.js` L7353, L7355-L7356; `parity/reverse/language_server/rpc_paths.json` | `CSG_ORCH_MSG_CANCEL_INVOCATION` (`force_stop_tree` cancels parent + active subagent) |
| Error & quota rotation | `CortexStepType.ERROR_MESSAGE` (17) + `CORTEX_STEP_STATUS_ERROR` (7) | `parity/reverse/bundles/main.js` L1013, L1027, L1195 | `CSG_ORCH_ACT_ERROR` + `@infra` `csg_accounts_record_result()` 429 cooldown & rotation |
| Completion & sync | `CASCADE_RUN_STATUS_IDLE`, `fullyIdle: true`, `CORTEX_STEP_TYPE_FINISH` | `parity/reverse/bundles/main.js` L1015, L1027, L1202 | `server_finish_turn()` + `@sync` `csg_sync_append()` |

## 2. Subsystem Integrations

- **Transport (`@web`)**: `src/net/csg_proto.h`, `src/net/csg_socket.c`, `src/net/csg_transport.c` (CSG1 28-byte header, IEEE CRC32, RFC 1982 seqs, 32-bit SACK, Karn/RFC 6298 RTO, AIMD/credit flow control, both `CSG_SOCK_MEM` and `CSG_SOCK_UDP`).
- **Providers & Tool Names (`@oauth`)**: `src/providers/csg_provider_table.c`, `src/adapter/csg_tool_adapter.c` bridged through `src/orchestrator/csg_orch_adapter_bridge.c` (resolves `run_command` / `CommandLine` for Antigravity, `Bash` for Claude Code, etc.).
- **Accounts & Quota Rotation (`@infra`)**: `src/accounts/csg_accounts.c` (`csg_accounts_select_for_inference`, `csg_accounts_record_result` with automatic 429 cooldown and primary-to-rotation failover).
- **Sync Chain (`@sync`)**: `src/sync/csg_sync.c` (`csg_sync_append` on every turn completion/cancel/error).
