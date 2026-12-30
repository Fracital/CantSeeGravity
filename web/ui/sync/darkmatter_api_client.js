/*
 * darkmatter_api_client.js - Pure WebCrypto E2EE client for https://api.kali.best.
 *
 * Zero external dependencies. Matches svc/sync/hw_sync_service.c wire protocol:
 * - HKDF-SHA256 derives 32-byte chain_id (HMAC auth key) and 32-byte AES-GCM key.
 * - Requests carry X-HW-Sync-Chain, X-HW-Sync-Device, and X-HW-Sync-Auth
 *   ("<timestamp_ms>.<hmac_sha256_hex>").
 * - Blobs are encrypted client-side with versioned AES-256-GCM AEAD
 *   (0x02 || nonce12 || ciphertext || tag16) so the server never sees plaintext.
 * - Real-time events stream over authenticated fetch() SSE (/v1/sync/events).
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export const DM_BLOB_VERSION_AES_GCM = 0x02;

export function isSyncOnlyApiBase(baseUrl) {
  const s = String(baseUrl || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.hostname.toLowerCase() === "api.kali.best";
  } catch {
    return /^https?:\/\/api\.kali\.best(\/|$|:)/i.test(s);
  }
}

export function isCloudApiPath(path) {
  const p = String(path || "").split("?")[0];
  return (
    p === "/" ||
    p === "/v1" ||
    p.startsWith("/v1/") ||
    p === "/_hw/health" ||
    p === "/api/health" ||
    p === "/api/sync/health" ||
    p.startsWith("/api/sync/") ||
    p.startsWith("/api/trust/") ||
    p === "/api/accounts/vault" ||
    p.startsWith("/api/updates/") ||
    p.startsWith("/api/mcp/holywisp/")
  );
}

function toHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function fromHex(hex) {
  if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64) {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function getSubtle() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error("WebCrypto SubtleCrypto unavailable");
  }
  return c.subtle;
}

export async function deriveChainKeys(seedBytes) {
  if (!(seedBytes instanceof Uint8Array) || seedBytes.length < 16) {
    throw new Error("Seed must be Uint8Array of at least 16 bytes");
  }
  const subtle = getSubtle();
  const baseKey = await subtle.importKey("raw", seedBytes, "HKDF", false, ["deriveBits"]);
  const salt = enc.encode("holywisp-darkmatter-sync-v2");
  const chainBits = await subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("chain-auth-key") },
    baseKey,
    256
  );
  const encBits = await subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("aead-enc-key") },
    baseKey,
    256
  );
  const chainKeyBytes = new Uint8Array(chainBits);
  const encKeyBytes = new Uint8Array(encBits);
  const encKey = await subtle.importKey("raw", encKeyBytes, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
  return {
    chainKeyBytes,
    chainIdHex: toHex(chainKeyBytes),
    encKey,
  };
}

export async function signSyncHeaders(method, path, bodyBytes, chainKeyBytes, deviceIdHex, nowMs = Date.now()) {
  const subtle = getSubtle();
  const payload = bodyBytes instanceof Uint8Array ? bodyBytes : enc.encode(String(bodyBytes || ""));
  const bodyHash = new Uint8Array(await subtle.digest("SHA-256", payload));
  const chainIdHex = toHex(chainKeyBytes);
  const ts = String(Math.floor(nowMs));
  const msg = enc.encode(`${ts}|${method.toUpperCase()}|${path}|${chainIdHex}|${deviceIdHex}|${toHex(bodyHash)}`);
  const hmacKey = await subtle.importKey("raw", chainKeyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await subtle.sign("HMAC", hmacKey, msg));
  return {
    "X-HW-Sync-Chain": chainIdHex,
    "X-HW-Sync-Device": deviceIdHex,
    "X-HW-Sync-Auth": `${ts}.${toHex(sig)}`,
  };
}

export async function encryptBlob(plaintext, encKey) {
  const subtle = getSubtle();
  const pt = plaintext instanceof Uint8Array ? plaintext : enc.encode(String(plaintext));
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, encKey, pt));
  const framed = new Uint8Array(1 + 12 + ct.length);
  framed[0] = DM_BLOB_VERSION_AES_GCM;
  framed.set(nonce, 1);
  framed.set(ct, 13);
  return toBase64(framed);
}

export async function decryptBlob(b64, encKey) {
  const subtle = getSubtle();
  const framed = fromBase64(b64);
  if (framed.length < 1 + 12 + 16 || framed[0] !== DM_BLOB_VERSION_AES_GCM) {
    throw new Error("Unsupported or truncated ciphertext frame");
  }
  const nonce = framed.subarray(1, 13);
  const ct = framed.subarray(13);
  const pt = await subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, encKey, ct);
  return new Uint8Array(pt);
}

export function getOrCreateDeviceIdHex(storage = globalThis.localStorage) {
  const key = "csg.api.deviceId.v1";
  try {
    const existing = storage && storage.getItem(key);
    if (existing && /^[0-9a-f]{64}$/.test(existing)) return existing;
  } catch {}
  const fresh = toHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  try {
    if (storage) storage.setItem(key, fresh);
  } catch {}
  return fresh;
}

export function createDarkmatterApiClient(opts = {}) {
  const baseUrl = String(
    opts.baseUrl ||
      (typeof window !== "undefined" && typeof window.__CSG_SYNC_API_BASE__ === "string" && window.__CSG_SYNC_API_BASE__) ||
      (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__) ||
      "https://api.kali.best"
  ).replace(/\/+$/, "");
  const fetchFn = typeof opts.fetchImpl === "function" ? opts.fetchImpl : (...args) => fetch(...args);
  let activeKeys = opts.keys || null;
  let deviceIdHex = opts.deviceIdHex || "";
  if (!deviceIdHex) {
    try {
      deviceIdHex = getOrCreateDeviceIdHex(opts.storage);
    } catch {
      deviceIdHex = toHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
    }
  }

  async function requireKeys() {
    if (!activeKeys) {
      throw new Error("Sync chain keys not initialized; call setSeed(seedBytes) first");
    }
    return activeKeys;
  }

  async function signedRequest(method, path, { query = "", jsonBody = undefined, headers = {} } = {}) {
    const keys = await requireKeys();
    const bodyStr = jsonBody !== undefined ? JSON.stringify(jsonBody) : "";
    const bodyBytes = enc.encode(bodyStr);
    const authHdrs = await signSyncHeaders(method, path, bodyBytes, keys.chainKeyBytes, deviceIdHex);
    const url = `${baseUrl}${path}${query ? `?${query}` : ""}`;
    const resp = await fetchFn(url, {
      method,
      headers: {
        ...authHdrs,
        ...(jsonBody !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: jsonBody !== undefined ? bodyStr : undefined,
      credentials: "omit",
      cache: "no-store",
    });
    const data = await resp.json().catch(() => ({ ok: false, error: `http ${resp.status}` }));
    return { status: resp.status, ok: resp.ok, data };
  }

  return {
    baseUrl,
    getDeviceIdHex: () => deviceIdHex,
    hasKeys: () => Boolean(activeKeys),
    async setSeed(seedBytes) {
      activeKeys = await deriveChainKeys(seedBytes);
      return { chainIdHex: activeKeys.chainIdHex, deviceIdHex };
    },
    setKeys(keys) {
      activeKeys = keys;
    },
    async getHealth() {
      const resp = await fetchFn(`${baseUrl}/v1/health`, { cache: "no-store" });
      return resp.json();
    },
    async getUpdateManifest() {
      const resp = await fetchFn(`${baseUrl}/v1/updates/manifest`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`manifest HTTP ${resp.status}`);
      return resp.json();
    },
    async pushSyncRecords(records) {
      const keys = await requireKeys();
      const encrypted = [];
      for (const r of records) {
        const plain = typeof r.value === "string" ? r.value : JSON.stringify(r.value);
        const ciphertext = await encryptBlob(plain, keys.encKey);
        encrypted.push({
          entity_id: r.entity_id,
          version: Number(r.version || 0),
          op: Number(r.op || 1),
          updated_ms: Number(r.updated_ms || Date.now()),
          ciphertext,
        });
      }
      return signedRequest("POST", "/v1/sync/push", { jsonBody: { records: encrypted } });
    },
    async pullSyncRecords(cursor = 0, limit = 64) {
      const keys = await requireKeys();
      const res = await signedRequest("GET", "/v1/sync/pull", { query: `cursor=${cursor}&limit=${limit}` });
      if (!res.ok || !Array.isArray(res.data?.records)) return res;
      const decoded = [];
      for (const rec of res.data.records) {
        const bytes = await decryptBlob(rec.ciphertext, keys.encKey);
        decoded.push({ ...rec, plaintext: dec.decode(bytes) });
      }
      return { ...res, data: { ...res.data, records: decoded } };
    },
    async getSyncSessions() {
      return signedRequest("GET", "/v1/sync/sessions");
    },
    async getSyncSnapshot() {
      const keys = await requireKeys();
      const res = await signedRequest("GET", "/v1/sync/snapshot");
      if (!res.ok || !Array.isArray(res.data?.records)) return res;
      const decoded = [];
      for (const rec of res.data.records) {
        const bytes = await decryptBlob(rec.ciphertext, keys.encKey);
        decoded.push({ ...rec, plaintext: dec.decode(bytes) });
      }
      return { ...res, data: { ...res.data, records: decoded } };
    },
    async getAccountVault() {
      const keys = await requireKeys();
      const res = await signedRequest("GET", "/v1/accounts/vault");
      if (!res.ok || !res.data?.ciphertext) return { ...res, vault: null };
      const bytes = await decryptBlob(res.data.ciphertext, keys.encKey);
      return { ...res, vault: JSON.parse(dec.decode(bytes)) };
    },
    async putAccountVault(vaultObj, baseVersion = 0) {
      const keys = await requireKeys();
      const ciphertext = await encryptBlob(JSON.stringify(vaultObj), keys.encKey);
      return signedRequest("POST", "/v1/accounts/vault", {
        jsonBody: { version: Number(baseVersion || 0), ciphertext, updated_ms: Date.now() },
      });
    },
    subscribeEvents(onEvent, { onError = null } = {}) {
      const ctrl = new AbortController();
      (async () => {
        try {
          const keys = await requireKeys();
          const authHdrs = await signSyncHeaders("GET", "/v1/sync/events", new Uint8Array(0), keys.chainKeyBytes, deviceIdHex);
          const resp = await fetchFn(`${baseUrl}/v1/sync/events`, {
            method: "GET",
            headers: { ...authHdrs, Accept: "text/event-stream" },
            signal: ctrl.signal,
            cache: "no-store",
          });
          if (!resp.ok || !resp.body) {
            throw new Error(`SSE HTTP ${resp.status}`);
          }
          const reader = resp.body.getReader();
          let buf = "";
          let curEvent = "message";
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() || "";
            for (const raw of lines) {
              const line = raw.replace(/\r$/, "");
              if (line.startsWith("event:")) {
                curEvent = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                const payload = line.slice(5).trim();
                try {
                  onEvent(curEvent, JSON.parse(payload));
                } catch {
                  onEvent(curEvent, payload);
                }
              } else if (line === "") {
                curEvent = "message";
              }
            }
          }
        } catch (err) {
          if (!ctrl.signal.aborted && typeof onError === "function") onError(err);
        }
      })();
      return () => ctrl.abort();
    },
    _internal: { toHex, fromHex, toBase64, fromBase64 },
  };
}
