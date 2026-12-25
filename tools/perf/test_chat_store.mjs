#!/usr/bin/env node
/*
 * Unit tests for web/ui/chat/chat_store.js (Wave 32i):
 *  - Bounded LRU conversation eviction (max 24 conversations, max 60 turns/conv)
 *  - 8 MiB approximate total payload cap
 *  - Scroll-state save/restore (scrolled-up exact scrollTop vs atBottom snap) + 64-entry cap
 *  - Background pinned-tab pre-warming with max concurrency 2 + since_seq delta merge
 */

import assert from "node:assert/strict";
import { createChatStore } from "../../web/ui/chat/chat_store.js";

async function testLruAndTurnCap() {
  const store = createChatStore();
  store.setActive("conv-0");

  /* Put 80 turns -> must trim to latest 60 */
  const turns80 = Array.from({ length: 80 }, (_, i) => ({
    seq: i + 1,
    role: i % 2 === 0 ? "user" : "assistant",
    text: `Turn ${i + 1}`
  }));
  store.put("conv-0", turns80, { status: "idle" });
  const c0 = store.get("conv-0");
  assert.equal(c0.turns.length, 60, "expected 60-turn cap");
  assert.equal(c0.turns[0].seq, 21, "expected oldest 20 turns trimmed");
  assert.equal(c0.lastSeq, 80);

  /* Insert 30 conversations -> max 24 retained, active conv-0 protected */
  for (let i = 1; i <= 30; i++) {
    store.put(`conv-${i}`, [{ seq: 1, role: "user", text: `hello ${i}` }]);
  }
  const st = store.stats();
  assert.equal(st.conversationCount, 24, `expected 24 max conversations, got ${st.conversationCount}`);
  assert.equal(store.has("conv-0"), true, "expected active conversation protected from LRU eviction");
  assert.equal(store.has("conv-1"), false, "expected oldest inactive conv-1 evicted");
  assert.equal(store.has("conv-30"), true, "expected newest conv-30 retained");
}

async function test8MbMemoryCap() {
  const store = createChatStore();
  /* Each entry ~1 MiB (512K UTF-16 chars * 2B = 1 MiB) */
  const bigText = "x".repeat(512 * 1024);
  for (let i = 0; i < 12; i++) {
    store.put(`big-${i}`, [{ seq: 1, role: "assistant", text: bigText }]);
  }
  const st = store.stats();
  assert.ok(st.totalBytes <= 8 * 1024 * 1024, `expected <= 8 MiB, got ${st.totalBytes}`);
  assert.ok(st.conversationCount <= 8, `expected <= 8 big entries, got ${st.conversationCount}`);
  assert.equal(store.has("big-0"), false, "expected oldest big entry evicted");
  assert.equal(store.has("big-11"), true, "expected newest big entry retained");
}

async function testScrollSaveRestore() {
  const store = createChatStore();

  /* 1. First visit (no saved state) -> snap to bottom */
  const vpFirst = { scrollTop: 0, scrollHeight: 4000, clientHeight: 800 };
  store.restoreScrollState("never-seen", vpFirst);
  assert.equal(vpFirst.scrollTop, 4000, "first visit must snap to bottom");

  /* 2. Scrolled up -> restore exact scrollTop */
  const vpUp = { scrollTop: 1234, scrollHeight: 4000, clientHeight: 800 };
  const savedUp = store.saveScrollState("c-up", vpUp);
  assert.equal(savedUp.atBottom, false);
  const vpUpRestore = { scrollTop: 0, scrollHeight: 4000, clientHeight: 800 };
  store.restoreScrollState("c-up", vpUpRestore);
  assert.equal(vpUpRestore.scrollTop, 1234, "scrolled-up chat must restore exact scrollTop");

  /* 3. Near bottom (within 48px) -> atBottom=true -> snaps to new scrollHeight */
  const vpBot = { scrollTop: 3180, scrollHeight: 4000, clientHeight: 800 };
  const savedBot = store.saveScrollState("c-bot", vpBot);
  assert.equal(savedBot.atBottom, true);
  const vpBotRestore = { scrollTop: 0, scrollHeight: 4500, clientHeight: 800 };
  store.restoreScrollState("c-bot", vpBotRestore);
  assert.equal(vpBotRestore.scrollTop, 4500, "atBottom chat must snap to new scrollHeight");

  /* 4. 64-entry scroll state cap */
  for (let i = 0; i < 80; i++) {
    store.saveScrollState(`sc-${i}`, { scrollTop: i * 10, scrollHeight: 5000, clientHeight: 800 });
  }
  assert.equal(store.stats().scrollStateCount, 64, "expected scrollStates capped at 64");
}

async function testPrewarmConcurrency2AndDelta() {
  let active = 0;
  let maxObserved = 0;
  const requestedUrls = [];

  const mockFetch = async (url) => {
    active++;
    if (active > maxObserved) maxObserved = active;
    requestedUrls.push(url);
    await new Promise((r) => setTimeout(r, 15));
    active--;

    const isDelta = url.includes("since_seq=");
    const sse = isDelta
      ? `event: turn\ndata: {"seq":3,"role":"assistant","text":"delta reply"}\n\nevent: done\ndata: {"status":"idle","last_seq":3}\n\n`
      : `event: turn\ndata: {"seq":1,"role":"user","text":"hi"}\n\nevent: turn\ndata: {"seq":2,"role":"assistant","text":"hello"}\n\nevent: done\ndata: {"status":"idle","last_seq":2}\n\n`;
    return { ok: true, text: async () => sse };
  };

  const store = createChatStore({ fetchImpl: mockFetch, prewarmConcurrency: 2 });
  const cids = ["p1", "p2", "p3", "p4", "p5", "p6"];
  const warmed = await store.prewarmPinned(cids, "https://cantseegravity.env.int.eli.gift", { immediate: true });

  assert.equal(warmed.length, 6, "expected all 6 pinned chats warmed");
  assert.equal(maxObserved, 2, `expected max concurrency 2, observed ${maxObserved}`);
  assert.equal(store.get("p1").turns.length, 2);

  /* Second prewarm uses since_seq=2 delta and appends seq=3 without duplicates */
  await store.prewarmPinned(["p1"], "https://cantseegravity.env.int.eli.gift", { immediate: true });
  assert.ok(requestedUrls[requestedUrls.length - 1].includes("since_seq=2"), "expected since_seq=2 delta query");
  const p1After = store.get("p1");
  assert.equal(p1After.turns.length, 3, "expected 3 turns after delta append");
  assert.equal(p1After.lastSeq, 3);
}

await testLruAndTurnCap();
await test8MbMemoryCap();
await testScrollSaveRestore();
await testPrewarmConcurrency2AndDelta();

console.log("PASS test_chat_store (lru=24 turns=60 mem_cap=8MiB scroll=64 prewarm_concurrency=2 since_seq_delta=ok)");
