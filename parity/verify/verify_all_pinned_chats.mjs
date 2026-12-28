import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const LIVE_URL = process.env.CSG_LIVE_URL || "https://cantseegravity.int.eli.gift";
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN || "",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  throw new Error("No Chromium/Chrome binary found");
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = "";
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    }).on("error", reject);
  });
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      return await getJson(`http://127.0.0.1:${port}/json/list`);
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`CDP did not open on port ${port}`);
}

async function main() {
  const chrome = findChrome();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-all-pinned-"));
  let proc = null;
  const consoleErrors = [];
  const pageErrors = [];
  const failures = [];
  const results = [];

  try {
    const port = await freePort();
    proc = spawn(
      chrome,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-webgl",
        "--disable-dev-shm-usage",
        `--user-data-dir=${profileDir}`,
        `--remote-debugging-port=${port}`,
        "about:blank",
      ],
      { detached: true, stdio: "ignore" }
    );

    const cleanup = () => {
      if (proc && proc.pid) {
        try {
          process.kill(-proc.pid, "SIGKILL");
        } catch {}
      }
      try {
        fs.rmSync(profileDir, { recursive: true, force: true });
      } catch {}
    };
    process.on("SIGTERM", () => { cleanup(); process.exit(143); });
    process.on("SIGINT", () => { cleanup(); process.exit(130); });

    const targets = await waitForCdp(port);
    const page = targets.find((t) => t.type === "page") || targets[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let seq = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === "Runtime.exceptionThrown") {
        pageErrors.push(msg.params?.exceptionDetails?.text || "exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        consoleErrors.push(text);
      }
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        clearTimeout(p.timer);
        pending.delete(msg.id);
        if (msg.error) p.reject(msg.error);
        else p.resolve(msg.result);
      }
    };

    const send = (method, params = {}, timeoutMs = 15000) =>
      new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalVal = async (expression, awaitPromise = false) => {
      const res = await send("Runtime.evaluate", {
        expression,
        awaitPromise,
        returnByValue: true,
      });
      return res.result?.value;
    };

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await send("Page.navigate", { url: `${LIVE_URL}/` });
    await new Promise((r) => setTimeout(r, 2000));
    const authStatus = await evalVal(
      `fetch("/api/ssr/session",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json","X-CSG-CSRF":"1"},body:"{}"}).then(r=>r.status).catch(()=>0)`,
      true
    );
    if (authStatus !== 200) {
      failures.push(`auth_session_status=${authStatus}`);
    }

    await send("Page.navigate", { url: `${LIVE_URL}/` });
    await new Promise((r) => setTimeout(r, 4000));

    const pinned = (await evalVal(`(() => {
      const els = Array.from(document.querySelectorAll("#agy-browser-tabstrip .agy-tab[data-conversation-id]"));
      return els.map((el, idx) => ({
        idx,
        id: el.getAttribute("data-conversation-id") || "",
        title: (el.querySelector(".agy-tab-title")?.textContent || el.textContent || "").trim(),
        age: (el.querySelector(".agy-tab-age")?.textContent || "").trim(),
      }));
    })()`)) || [];

    console.error(`[start] pinnedCount=${pinned.length} first=${pinned[0]?.title || ""} tabs=${pinned.slice(0,14).map(t=>t.title).join(",")}`);
    if (pinned.length === 0) {
      failures.push("pinned_tabstrip_empty");
    } else if (!/lil\s*xan/i.test(pinned[0].title)) {
      failures.push(`first_pinned_not_lil_xan:${pinned[0].title}`);
    }

    for (const tab of pinned.slice(0, 14)) {
      const t0 = Date.now();
      await evalVal(`(() => {
        const el = document.querySelector('#agy-browser-tabstrip .agy-tab[data-conversation-id="' + ${JSON.stringify(tab.id)} + '"]');
        if (el) el.click();
      })()`);

      await new Promise((r) => setTimeout(r, 1200));
      const latencyMs = Date.now() - t0;

      const probe = await evalVal(`(() => {
        const comp = document.getElementById("csg-slot-composer")?.getBoundingClientRect();
        const thread = document.querySelector(".csg-live-chat-thread");
        const kids = thread ? Array.from(thread.children) : [];
        let curRun = 0, maxRun = 0;
        for (const k of kids) {
          const isW = k.getAttribute("data-csg-worked-only") === "1";
          if (isW) { curRun++; if (curRun > maxRun) maxRun = curRun; }
          else curRun = 0;
        }
        const bodyText = document.body.innerText || "";
        const threadText = thread ? (thread.innerText || "") : "";
        const brokenImgs = Array.from(document.querySelectorAll(".csg-live-chat-thread img"))
          .filter((img) => img.complete && img.naturalWidth === 0).length;
        const artifactCards = thread
          ? thread.querySelectorAll("[data-artifact-card], [data-artifact-path], [data-testid='artifact-card']").length
          : 0;
        const statusText = (document.querySelector('[data-csg-idle-status="1"], [data-testid="working-status"]')?.textContent || "").trim().slice(0, 60);
        return {
          vp: [window.innerWidth, window.innerHeight],
          compBottom: comp ? Math.round(comp.bottom) : null,
          childCount: kids.length,
          maxConsecutiveWorked: maxRun,
          brokenImgs,
          artifactCards,
          statusText,
          hasWaitingTimer: /Waiting for(?:\\s+\\d+)?\\s+timers?/i.test(statusText || bodyText),
          hasProjectTracker: /Project Tracker/i.test(threadText),
          hasLiteralSticker: /!\\[Sticker\\s+\\d+\\]/i.test(threadText),
          inlineCodeCount: thread ? thread.querySelectorAll("code:not(pre > code)").length : 0,
        };
      })()`);

      const entry = { ...tab, latencyMs, ...probe };
      results.push(entry);
      console.error(`[tab ${tab.idx}] ${tab.title} (${latencyMs}ms) kids=${probe.childCount} maxW=${probe.maxConsecutiveWorked} timer=${probe.hasWaitingTimer} status=${JSON.stringify(probe.statusText)} tracker=${probe.hasProjectTracker} brokenImg=${probe.brokenImgs} compB=${probe.compBottom}/${probe.vp?.[1]}`);

      if (probe.compBottom !== null && probe.compBottom > probe.vp[1] + 2) {
        failures.push(`${tab.title}:composer_clipped:${probe.compBottom}>${probe.vp[1]}`);
      }
      if (probe.maxConsecutiveWorked > 1) {
        failures.push(`${tab.title}:consecutive_worked=${probe.maxConsecutiveWorked}`);
      }
      if (probe.brokenImgs > 0) {
        failures.push(`${tab.title}:broken_imgs=${probe.brokenImgs}`);
      }
      if (probe.hasLiteralSticker) {
        failures.push(`${tab.title}:literal_sticker_text`);
      }
      if (/lil\s*xan/i.test(tab.title)) {
        let timerExpected = true;
        try {
          const ov = await getJson(`http://127.0.0.1:3000/api/overview?id=${encodeURIComponent(tab.id)}`);
          const rtc = Number(ov?.running_timers_count ?? ov?.runningTimersCount ?? 0);
          const summary = String(ov?.status_summary ?? ov?.statusSummary ?? "");
          timerExpected = rtc > 0 || /waiting\s+for\s+(?:\d+\s+)?timers?/i.test(summary);
        } catch {}
        probe.timerExpected = timerExpected;
        if (timerExpected && !probe.hasWaitingTimer) failures.push("lil_xan:missing_waiting_for_timer");
        if (!probe.hasProjectTracker) failures.push("lil_xan:missing_project_tracker");
      }
    }

    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await new Promise((r) => setTimeout(r, 400));
    const smallVp = await evalVal(`(() => {
      const comp = document.getElementById("csg-slot-composer")?.getBoundingClientRect();
      return { vp: [window.innerWidth, window.innerHeight], compBottom: comp ? Math.round(comp.bottom) : null };
    })()`);
    if (smallVp.compBottom !== null && smallVp.compBottom > smallVp.vp[1] + 2) {
      failures.push(`1280x720:composer_clipped:${smallVp.compBottom}>${smallVp.vp[1]}`);
    }

    ws.close();
    const out = {
      liveUrl: LIVE_URL,
      authStatus,
      pinnedCount: pinned.length,
      firstPinned: pinned[0] || null,
      smallVp,
      results,
      consoleErrors,
      pageErrors,
      failures,
    };
    console.log(JSON.stringify(out, null, 2));
    if (failures.length > 0 || consoleErrors.length > 0 || pageErrors.length > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error("[verify_all_pinned_chats] ERROR:", err);
    process.exitCode = 1;
  } finally {
    if (proc && proc.pid) {
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch {}
    }
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
