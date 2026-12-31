/*
 * Unit tests for web/ui/orchestrator/orchestrator_policer.js.
 * Covers all 6 policer thresholds, protected roles/IDs, ledger persistence
 * with injected fs adapter, prevention rule injection, context safety,
 * replacement caps, and OrchestratorChatBridge.runPolicerSweep integration.
 * Zero npm required.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  AGENT_MISTAKES_LEDGER_FILENAME,
  DEFAULT_POLICER_THRESHOLDS,
  DEFAULT_POLICER_LIMITS,
  MAX_INHERITED_CONTEXT_CHARS,
  PREVENTION_RULES_OPEN_TAG,
  resolvePolicerThresholds,
  isPolicerWorker,
  isProtectedWorker,
  evaluateWorker,
  buildWorkerCutCall,
  buildPolicerBrief,
  shouldSpawnPolicerForRun,
  ensurePolicerSpawnInOutgoingParts,
  appendMistakeToLedger,
  readMistakesLedger,
  injectPreventionRulesIntoBrief,
  injectPreventionRulesIntoOutgoingSpawnParts,
  isSafeAndCheapContext,
  runPolicerSweep
} from "./orchestrator_policer.js";
import { OrchestratorChatBridge, CASCADE_RUN_STATUS } from "./orchestrator_bridge.js";

const nodeFsAdapter = {
  existsSync: fs.existsSync,
  readFileSync: fs.readFileSync,
  appendFileSync: fs.appendFileSync,
  join: path.join
};

test("default policer thresholds and limits match runtime contract", () => {
  assert.deepEqual(DEFAULT_POLICER_THRESHOLDS, {
    maxElapsedMs: 900000,
    maxSilentMs: 180000,
    maxNoToolCallsMs: 90000,
    maxRepeatedFailingActions: 3,
    maxRetryLoopCount: 4,
    maxIdleUnfinishedMs: 60000
  });
  assert.deepEqual(DEFAULT_POLICER_LIMITS, {
    minWorkersForAutoSpawn: 1,
    maxReplacementsPerTask: 2,
    maxTotalLiveWorkers: 6
  });
  const overridden = resolvePolicerThresholds({ maxSilentMs: 5000, maxRetryLoopCount: 2 });
  assert.equal(overridden.maxSilentMs, 5000);
  assert.equal(overridden.maxRetryLoopCount, 2);
  assert.equal(overridden.maxElapsedMs, 900000);
});

test("threshold 1: maxElapsedMs cuts long-running worker at boundary", () => {
  const now = 2_000_000;
  const keepRes = evaluateWorker(
    {
      id: "w-elapsed-keep",
      role: "builder",
      state: "working",
      startedAtMs: now - (DEFAULT_POLICER_THRESHOLDS.maxElapsedMs - 1),
      lastProgressAtMs: now - 1000,
      toolCallCount: 5
    },
    now
  );
  assert.equal(keepRes.action, "keep");

  const cutRes = evaluateWorker(
    {
      id: "w-elapsed-cut",
      role: "builder",
      state: "working",
      startedAtMs: now - DEFAULT_POLICER_THRESHOLDS.maxElapsedMs,
      lastProgressAtMs: now - 1000,
      toolCallCount: 5
    },
    now
  );
  assert.equal(cutRes.action, "cut");
  assert.equal(cutRes.trippedSignal, "max_elapsed");
  assert.equal(cutRes.measured, DEFAULT_POLICER_THRESHOLDS.maxElapsedMs);
  assert.equal(cutRes.threshold, DEFAULT_POLICER_THRESHOLDS.maxElapsedMs);
});

test("threshold 2: maxSilentMs cuts stale worker at boundary", () => {
  const now = 2_000_000;
  const keepRes = evaluateWorker(
    {
      id: "w-silent-keep",
      role: "builder",
      state: "working",
      startedAtMs: now - 200_000,
      lastProgressAtMs: now - (DEFAULT_POLICER_THRESHOLDS.maxSilentMs - 1),
      toolCallCount: 3
    },
    now
  );
  assert.equal(keepRes.action, "keep");

  const cutRes = evaluateWorker(
    {
      id: "w-silent-cut",
      role: "builder",
      state: "working",
      startedAtMs: now - 200_000,
      lastProgressAtMs: now - DEFAULT_POLICER_THRESHOLDS.maxSilentMs,
      toolCallCount: 3
    },
    now
  );
  assert.equal(cutRes.action, "cut");
  assert.equal(cutRes.trippedSignal, "stale_progress");
  assert.equal(cutRes.measured, DEFAULT_POLICER_THRESHOLDS.maxSilentMs);
  assert.equal(cutRes.threshold, DEFAULT_POLICER_THRESHOLDS.maxSilentMs);
});

test("threshold 3: maxNoToolCallsMs cuts worker with 0 tool calls at boundary", () => {
  const now = 2_000_000;
  const keepRes = evaluateWorker(
    {
      id: "w-notool-keep",
      role: "builder",
      state: "working",
      startedAtMs: now - (DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs - 1),
      lastProgressAtMs: now - 1000,
      toolCallCount: 0
    },
    now
  );
  assert.equal(keepRes.action, "keep");

  const cutRes = evaluateWorker(
    {
      id: "w-notool-cut",
      role: "builder",
      state: "working",
      startedAtMs: now - DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs,
      lastProgressAtMs: now - 1000,
      toolCallCount: 0
    },
    now
  );
  assert.equal(cutRes.action, "cut");
  assert.equal(cutRes.trippedSignal, "no_tool_calls");
  assert.equal(cutRes.measured, DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs);
  assert.equal(cutRes.threshold, DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs);

  const hasToolRes = evaluateWorker(
    {
      id: "w-has-tool",
      role: "builder",
      state: "working",
      startedAtMs: now - DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs - 5000,
      lastProgressAtMs: now - 1000,
      toolCallCount: 1
    },
    now
  );
  assert.equal(hasToolRes.action, "keep");
});

test("threshold 4: maxRepeatedFailingActions cuts on repeated identical failures", () => {
  const now = 2_000_000;
  const twoFails = evaluateWorker(
    {
      id: "w-fail-2",
      role: "builder",
      state: "working",
      startedAtMs: now - 10_000,
      lastProgressAtMs: now - 1000,
      toolCallCount: 2,
      recentActions: [
        { tool: "run_command", command: "ctest", exitCode: 1 },
        { tool: "run_command", command: "ctest", exitCode: 1 }
      ]
    },
    now
  );
  assert.equal(twoFails.action, "keep");

  const threeFails = evaluateWorker(
    {
      id: "w-fail-3",
      role: "builder",
      state: "working",
      startedAtMs: now - 10_000,
      lastProgressAtMs: now - 1000,
      toolCallCount: 3,
      recentActions: [
        { tool: "run_command", command: "ctest", exitCode: 1 },
        { tool: "run_command", command: "ctest", exitCode: 1 },
        { tool: "run_command", command: "ctest", exitCode: 1 }
      ]
    },
    now
  );
  assert.equal(threeFails.action, "cut");
  assert.equal(threeFails.trippedSignal, "repeated_failing_action");
  assert.equal(threeFails.measured, 3);
  assert.equal(threeFails.threshold, DEFAULT_POLICER_THRESHOLDS.maxRepeatedFailingActions);
});

test("threshold 5: maxRetryLoopCount cuts worker looping on retries", () => {
  const now = 2_000_000;
  const keepRes = evaluateWorker(
    {
      id: "w-retry-3",
      role: "builder",
      state: "working",
      startedAtMs: now - 10_000,
      lastProgressAtMs: now - 1000,
      toolCallCount: 4,
      retryCount: DEFAULT_POLICER_THRESHOLDS.maxRetryLoopCount - 1
    },
    now
  );
  assert.equal(keepRes.action, "keep");

  const cutRes = evaluateWorker(
    {
      id: "w-retry-4",
      role: "builder",
      state: "working",
      startedAtMs: now - 10_000,
      lastProgressAtMs: now - 1000,
      toolCallCount: 4,
      retryCount: DEFAULT_POLICER_THRESHOLDS.maxRetryLoopCount
    },
    now
  );
  assert.equal(cutRes.action, "cut");
  assert.equal(cutRes.trippedSignal, "retry_loop");
  assert.equal(cutRes.measured, DEFAULT_POLICER_THRESHOLDS.maxRetryLoopCount);
  assert.equal(cutRes.threshold, DEFAULT_POLICER_THRESHOLDS.maxRetryLoopCount);
});

test("threshold 6: maxIdleUnfinishedMs cuts idle/waiting/stopped unfinished worker", () => {
  const now = 2_000_000;
  const keepRes = evaluateWorker(
    {
      id: "w-idle-keep",
      role: "builder",
      state: "waiting",
      startedAtMs: now - 70_000,
      lastProgressAtMs: now - (DEFAULT_POLICER_THRESHOLDS.maxIdleUnfinishedMs - 1),
      toolCallCount: 2,
      taskFinished: false
    },
    now
  );
  assert.equal(keepRes.action, "keep");

  for (const state of ["waiting", "idle", "stopped"]) {
    const cutRes = evaluateWorker(
      {
        id: `w-idle-${state}`,
        role: "builder",
        state,
        startedAtMs: now - 70_000,
        lastProgressAtMs: now - DEFAULT_POLICER_THRESHOLDS.maxIdleUnfinishedMs,
        toolCallCount: 2,
        taskFinished: false
      },
      now
    );
    assert.equal(cutRes.action, "cut");
    assert.equal(cutRes.trippedSignal, "idle_unfinished");
    assert.equal(cutRes.measured, DEFAULT_POLICER_THRESHOLDS.maxIdleUnfinishedMs);
  }

  const finishedIdle = evaluateWorker(
    {
      id: "w-idle-finished",
      role: "builder",
      state: "idle",
      startedAtMs: now - 120_000,
      lastProgressAtMs: now - 90_000,
      toolCallCount: 2,
      taskFinished: true
    },
    now
  );
  assert.equal(finishedIdle.action, "keep");
});

test("protected workers, policer, and finished workers are never cut", () => {
  const now = 9_999_999;
  assert.equal(isPolicerWorker({ role: "Policer" }), true);
  assert.equal(isProtectedWorker({ role: "coordinator" }), true);
  assert.equal(isProtectedWorker({ id: "abc-123" }, { protectedIds: ["abc-123"] }), true);

  const coordEval = evaluateWorker(
    { id: "coord-1", role: "coordinator", state: "working", startedAtMs: 0, lastProgressAtMs: 0, toolCallCount: 0 },
    now
  );
  assert.equal(coordEval.action, "keep");
  assert.equal(coordEval.protected, true);

  const protectedById = evaluateWorker(
    { id: "primary-uuid", role: "builder", state: "working", startedAtMs: 0, lastProgressAtMs: 0, toolCallCount: 0 },
    now,
    null,
    { protectedIds: new Set(["primary-uuid"]) }
  );
  assert.equal(protectedById.action, "keep");
  assert.equal(protectedById.protected, true);
  assert.equal(
    buildWorkerCutCall({ id: "primary-uuid", role: "builder" }, { action: "cut" }, { protectedIds: new Set(["primary-uuid"]) }),
    null
  );

  const doneEval = evaluateWorker(
    { id: "w-done", role: "builder", state: "working", finished: true, startedAtMs: 0, lastProgressAtMs: 0 },
    now
  );
  assert.equal(doneEval.action, "keep");
  assert.equal(doneEval.finished, true);
});

test("policer brief, spawn gating, ledger persistence, injection, and replacement caps", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-policer-test-"));
  try {
    const brief = buildPolicerBrief({ workspaceRoot: tmpDir, mechanism: "swarm" });
    assert.ok(brief.includes("maxElapsedMs: 900000"));
    assert.ok(brief.includes("maxSilentMs: 180000"));
    assert.ok(brief.includes("maxNoToolCallsMs: 90000"));
    assert.ok(brief.includes("maxRepeatedFailingActions: 3"));
    assert.ok(brief.includes("maxRetryLoopCount: 4"));
    assert.ok(brief.includes("maxIdleUnfinishedMs: 60000"));

    assert.equal(shouldSpawnPolicerForRun([{ role: "builder", state: "working" }]), true);
    assert.equal(
      shouldSpawnPolicerForRun([
        { role: "builder", state: "working" },
        { role: "Policer", state: "working" }
      ]),
      false
    );

    const spawned = ensurePolicerSpawnInOutgoingParts(
      [{ functionCall: { name: "swarm", args: { action: "add", name: "builder", brief: "Fix bug" } } }],
      { roster: [], repos: [tmpDir] }
    );
    assert.equal(spawned.length, 2);
    assert.equal(spawned[1].functionCall.args.name, "policer");

    assert.equal(isSafeAndCheapContext("Short clean summary."), true);
    assert.equal(isSafeAndCheapContext("x".repeat(MAX_INHERITED_CONTEXT_CHARS + 1)), false);
    assert.equal(isSafeAndCheapContext("fatal error: crash dump"), false);

    const now = 5_000_000;
    const sweep1 = runPolicerSweep(
      {
        nowMs: now,
        workspaceRoot: tmpDir,
        fsAdapter: nodeFsAdapter,
        workers: [
          {
            name: "stuck-worker",
            role: "builder",
            taskKey: "fix-ui",
            brief: "Fix UI layout",
            state: "working",
            startedAtMs: now - 300_000,
            lastProgressAtMs: now - 200_000,
            toolCallCount: 2,
            contextSummary: "Checked index.html and orchestrator.css."
          }
        ]
      },
      { fsAdapter: nodeFsAdapter }
    );
    assert.equal(sweep1.cuts.length, 1);
    assert.equal(sweep1.cuts[0].cutCall.name, "swarm");
    assert.equal(sweep1.cuts[0].cutCall.args.action, "kill");
    assert.equal(sweep1.replacements.length, 1);
    assert.ok(sweep1.replacements[0].call.args.brief.includes(PREVENTION_RULES_OPEN_TAG));
    assert.ok(sweep1.replacements[0].call.args.brief.includes("Checked index.html"));
    assert.equal(sweep1.ledgerWrites.length, 1);
    assert.equal(sweep1.ledgerWrites[0].ok, true);

    const entries = readMistakesLedger(tmpDir, nodeFsAdapter);
    assert.equal(entries.length, 1);
    assert.ok(fs.existsSync(path.join(tmpDir, AGENT_MISTAKES_LEDGER_FILENAME)));

    const dupWrite = appendMistakeToLedger(
      tmpDir,
      {
        date: "2026-12-31",
        title: "Dup",
        whatWentWrong: entries[0].whatWentWrong,
        symptom: entries[0].symptom,
        rootCause: "dup",
        fixOrRule: "dup",
        prevention: "dup"
      },
      nodeFsAdapter
    );
    assert.equal(dupWrite.duplicate, true);

    const injectedBrief = injectPreventionRulesIntoBrief("Build target", {
      workspaceRoot: tmpDir,
      fsAdapter: nodeFsAdapter,
      role: "builder"
    });
    assert.ok(injectedBrief.includes(PREVENTION_RULES_OPEN_TAG));

    const injectedParts = injectPreventionRulesIntoOutgoingSpawnParts(
      [{ functionCall: { name: "invoke_subagent", args: { Role: "builder", Prompt: "Build target" } } }],
      { workspaceRoot: tmpDir, fsAdapter: nodeFsAdapter }
    );
    assert.ok(injectedParts[0].functionCall.args.Prompt.includes(PREVENTION_RULES_OPEN_TAG));

    const cappedSweep = runPolicerSweep(
      {
        nowMs: now,
        workspaceRoot: tmpDir,
        writeLedger: false,
        replacementCountsByTask: { "fix-ui": 2 },
        workers: [
          {
            name: "stuck-worker-3",
            role: "builder",
            taskKey: "fix-ui",
            brief: "Fix UI layout",
            state: "working",
            startedAtMs: now - 300_000,
            lastProgressAtMs: now - 200_000,
            toolCallCount: 2
          }
        ]
      }
    );
    assert.equal(cappedSweep.cuts.length, 1);
    assert.equal(cappedSweep.replacements.length, 0);
    assert.equal(cappedSweep.skippedReplacements.length, 1);
    assert.equal(cappedSweep.skippedReplacements[0].reason, "max_replacements_per_task_reached");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("OrchestratorChatBridge.runPolicerSweep evaluates live subagents", () => {
  const bridge = new OrchestratorChatBridge({ conversationId: "root-conv" });
  const t0 = 1_000_000;
  bridge.applyUpdate({
    event: "agent_state_update",
    conversationId: "sub-stale-1",
    parentCascadeId: "root-conv",
    status: CASCADE_RUN_STATUS.RUNNING,
    timestampMs: t0,
    text: "Starting work"
  });
  const keepSweep = bridge.runPolicerSweep({ nowMs: t0 + 30_000 });
  assert.equal(keepSweep.cuts.length, 0);

  const cutSweep = bridge.runPolicerSweep({ nowMs: t0 + DEFAULT_POLICER_THRESHOLDS.maxNoToolCallsMs });
  assert.equal(cutSweep.cuts.length, 1);
  assert.equal(cutSweep.cuts[0].audit.signal, "no_tool_calls");
  assert.equal(cutSweep.cuts[0].audit.workerId, "sub-stale-1");
});
