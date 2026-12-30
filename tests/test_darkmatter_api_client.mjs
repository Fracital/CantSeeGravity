import assert from "node:assert/strict";
import {
  deriveChainKeys,
  signSyncHeaders,
  encryptBlob,
  decryptBlob,
  createDarkmatterApiClient,
  isSyncOnlyApiBase,
  isCloudApiPath,
} from "../web/ui/sync/darkmatter_api_client.js";

const seed = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) seed[i] = (0x33 + i * 7) & 0xff;

const k1 = await deriveChainKeys(seed);
const k2 = await deriveChainKeys(seed);
assert.equal(k1.chainIdHex.length, 64);
assert.equal(k1.chainIdHex, k2.chainIdHex, "HKDF derivation must be deterministic");

const pt = "darkmatter-e2ee-secret-payload-99";
const ct = await encryptBlob(pt, k1.encKey);
assert.ok(!ct.includes("darkmatter-e2ee-secret"), "ciphertext must not contain plaintext");
const decBytes = await decryptBlob(ct, k2.encKey);
assert.equal(new TextDecoder().decode(decBytes), pt);

// Tamper rejection: flipping one byte must fail AES-GCM auth tag verification
const raw = Buffer.from(ct, "base64");
raw[raw.length - 1] ^= 0x01;
await assert.rejects(() => decryptBlob(raw.toString("base64"), k2.encKey));

// Wrong key rejection
const wrongSeed = new Uint8Array(seed);
wrongSeed[0] ^= 0xff;
const kw = await deriveChainKeys(wrongSeed);
await assert.rejects(() => decryptBlob(ct, kw.encKey));

// HMAC header format check
const devHex = "a".repeat(64);
const hdrs = await signSyncHeaders("POST", "/v1/sync/push", new TextEncoder().encode("{}"), k1.chainKeyBytes, devHex, 1700000000000);
assert.equal(hdrs["X-HW-Sync-Chain"], k1.chainIdHex);
assert.equal(hdrs["X-HW-Sync-Device"], devHex);
assert.match(hdrs["X-HW-Sync-Auth"], /^1700000000000\.[0-9a-f]{64}$/);

// Mocked client round-trip (push -> pull -> vault put/get)
const store = new Map();
let seq = 0;
const mockFetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.pathname === "/v1/health") {
    return new Response(JSON.stringify({ ok: true, service: "darkmatter-api" }), { status: 200 });
  }
  if (u.pathname === "/v1/sync/push") {
    const body = JSON.parse(init.body);
    assert.ok(init.headers["X-HW-Sync-Auth"]);
    for (const r of body.records) {
      seq += 1;
      store.set(r.entity_id, { seq, ...r, version: r.version + 1 });
    }
    return new Response(JSON.stringify({ ok: true, cursor: seq }), { status: 200 });
  }
  if (u.pathname === "/v1/sync/pull") {
    return new Response(JSON.stringify({ ok: true, records: [...store.values()], next_cursor: seq, has_more: false }), { status: 200 });
  }
  if (u.pathname === "/v1/accounts/vault" && init.method === "POST") {
    const body = JSON.parse(init.body);
    seq += 1;
    store.set("accounts.vault", { seq, entity_id: "accounts.vault", version: body.version + 1, ciphertext: body.ciphertext });
    return new Response(JSON.stringify({ ok: true, cursor: seq, version: body.version + 1 }), { status: 200 });
  }
  if (u.pathname === "/v1/accounts/vault") {
    const v = store.get("accounts.vault");
    return new Response(JSON.stringify({ ok: true, ...(v || { version: 0, ciphertext: "" }) }), { status: 200 });
  }
  return new Response("{}", { status: 404 });
};

const cli = createDarkmatterApiClient({ baseUrl: "https://api.kali.best", fetchImpl: mockFetch, deviceIdHex: devHex });
await cli.setSeed(seed);
const h = await cli.getHealth();
assert.equal(h.ok, true);
const pushRes = await cli.pushSyncRecords([{ entity_id: "settings.v1", version: 0, value: { theme: "tmobile-card" } }]);
assert.equal(pushRes.ok, true);
assert.ok(!store.get("settings.v1").ciphertext.includes("tmobile-card"));
const pullRes = await cli.pullSyncRecords(0);
assert.equal(pullRes.ok, true);
assert.deepEqual(JSON.parse(pullRes.data.records[0].plaintext), { theme: "tmobile-card" });
const vput = await cli.putAccountVault({ accounts: [{ email: "darcy@kali.best" }] }, 0);
assert.equal(vput.ok, true);
const vget = await cli.getAccountVault();
assert.deepEqual(vget.vault, { accounts: [{ email: "darcy@kali.best" }] });

// Routing classification checks (prevent local-daemon /api/* floods against api.kali.best)
assert.equal(isSyncOnlyApiBase("https://api.kali.best"), true);
assert.equal(isSyncOnlyApiBase("https://api.kali.best/"), true);
assert.equal(isSyncOnlyApiBase("http://127.0.0.1:8080"), false);
assert.equal(isSyncOnlyApiBase(""), false);
assert.equal(isCloudApiPath("/v1/health"), true);
assert.equal(isCloudApiPath("/v1/updates/manifest"), true);
assert.equal(isCloudApiPath("/v1/sync/sessions"), true);
assert.equal(isCloudApiPath("/api/health"), true);
assert.equal(isCloudApiPath("/api/sync/pull"), true);
assert.equal(isCloudApiPath("/api/firejail/jails"), false);
assert.equal(isCloudApiPath("/api/overview"), false);
assert.equal(isCloudApiPath("/api/conversations?limit=40"), false);
assert.equal(isCloudApiPath("/api/ssh/hosts"), false);
assert.equal(isCloudApiPath("/api/models"), false);
assert.equal(isCloudApiPath("/api/mentions"), false);
assert.equal(isCloudApiPath("/api/slash-commands"), false);

console.log("[PASS] test_darkmatter_api_client.mjs: HKDF + HMAC + AES-256-GCM + tamper/wrong-key reject + sync/vault round-trip + route guards");
