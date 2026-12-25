#!/usr/bin/env node
/**
 * Exports real imported Antigravity conversations from conversation_summaries.db
 * and transcript.jsonl (matching src/import/csg_import.c), plus real workspace
 * diff/file entries from the cantseegravity repo, into web/ui/chat/imported_chats.json.
 * Zero npm dependencies.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const DB_PATH = "/home/dev/.gemini/antigravity/conversation_summaries.db";
const BRAIN_DIR = "/home/dev/.gemini/antigravity/brain";
const OUT_PATH = path.resolve("web/ui/chat/captures/imported_chats.json");

function sanitizeAscii(str) {
  return String(str || "")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, "...");
}

const totalConversations = parseInt(
  execSync(`sqlite3 "${DB_PATH}" "SELECT count(*) FROM conversation_summaries;"`, { encoding: "utf8" }).trim(),
  10
) || 0;

const rows = JSON.parse(
  execSync(
    `sqlite3 -json "${DB_PATH}" "SELECT conversation_id, title, preview, status, step_count, last_modified_time FROM conversation_summaries WHERE title != '' ORDER BY last_modified_time DESC LIMIT 25;"`,
    { encoding: "utf8" }
  )
);

const conversations = [];
for (const r of rows) {
  const tpath = path.join(BRAIN_DIR, r.conversation_id, ".system_generated/logs/transcript.jsonl");
  if (!fs.existsSync(tpath)) continue;
  const stat = fs.statSync(tpath);
  const fd = fs.openSync(tpath, "r");
  const buf = Buffer.alloc(Math.min(stat.size, 96 * 1024));
  fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);

  const lines = buf.toString("utf8").split("\n").filter(Boolean);
  const turns = [];
  for (const line of lines) {
    if (turns.length >= 10) break;
    try {
      const obj = JSON.parse(line);
      if (obj.type === "USER_INPUT" && obj.content) {
        const cleaned = sanitizeAscii(obj.content.replace(/<\/?USER_REQUEST>/g, "").trim());
        if (cleaned) {
          turns.push({
            step_index: obj.step_index,
            role: "user",
            type: obj.type,
            status: obj.status || "DONE",
            created_at: obj.created_at || "",
            content: cleaned.slice(0, 1400)
          });
        }
      } else if (obj.type === "PLANNER_RESPONSE" && (obj.content || obj.thinking || (obj.tool_calls && obj.tool_calls.length))) {
        turns.push({
          step_index: obj.step_index,
          role: "assistant",
          type: obj.type,
          status: obj.status || "DONE",
          created_at: obj.created_at || "",
          model: obj.model || "",
          input_tokens: obj.input_tokens || 0,
          output_tokens: obj.output_tokens || 0,
          thinking: sanitizeAscii(obj.thinking || "").slice(0, 500),
          content: sanitizeAscii(obj.content || "").slice(0, 2200),
          tool_calls: (obj.tool_calls || []).slice(0, 6).map((tc) => ({
            name: tc.name || tc.function?.name || "tool",
            summary: sanitizeAscii(tc.args?.toolSummary || tc.args?.Path || tc.args?.CommandLine || "").slice(0, 96)
          }))
        });
      }
    } catch {}
  }
  if (turns.length === 0) continue;
  conversations.push({
    conversation_id: r.conversation_id,
    title: sanitizeAscii(r.title),
    preview: sanitizeAscii(r.preview || "").slice(0, 160),
    status: r.status || "CASCADE_RUN_STATUS_IDLE",
    step_count: r.step_count || turns.length,
    last_modified_time: r.last_modified_time || "",
    transcript_bytes: stat.size,
    turns
  });
  if (conversations.length >= 6) break;
}

/* Real workspace files & unified diff from live git HEAD (zero hardcoded lists) */
const realFiles = [];
const diffs = [];
try {
  const numstat = execSync("git show --numstat --format= HEAD", { encoding: "utf8" })
    .split("\n")
    .filter((l) => /^\d+\s+\d+\s+/.test(l))
    .slice(0, 12);
  for (const row of numstat) {
    const [add, del, filePath] = row.split("\t");
    realFiles.push({
      path: filePath,
      kind: path.extname(filePath).replace(/^\./, "") || "file",
      additions: parseInt(add, 10) || 0,
      deletions: parseInt(del, 10) || 0
    });
  }
  if (realFiles.length > 0) {
    const target = realFiles[0];
    const headDiff = sanitizeAscii(
      execSync(`git show --unified=3 -- "${target.path}"`, { encoding: "utf8" })
    ).slice(0, 2400);
    diffs.push({
      path: target.path,
      additions: target.additions,
      deletions: target.deletions,
      hunk: headDiff
    });
  }
} catch {}

const out = {
  source: "real_antigravity_install",
  summaries_db: DB_PATH,
  total_db_conversations: totalConversations,
  exported_at: new Date().toISOString(),
  conversations,
  files: realFiles,
  diffs
};

fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${OUT_PATH}: ${conversations.length} conversations from ${totalConversations} DB summaries`);
