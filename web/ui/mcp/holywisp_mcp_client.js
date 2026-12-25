/**
 * Same-origin JSON-RPC 2.0 client for holywisp-mcp (/api/mcp/holywisp/).
 *
 * Security invariants:
 *   - Strictly same-origin path (/api/mcp/holywisp/): zero CORS preflight,
 *     automatically inherits the trusted HttpOnly device cookie via
 *     credentials: "same-origin".
 *   - Never puts tokens, cookies, or secrets into URLs, query strings, DOM,
 *     localStorage, or console logs.
 *   - Plain ASCII, zero npm/bundler dependencies.
 */

export const HOLYWISP_MCP_ENDPOINT = "/api/mcp/holywisp/";

export const HOLYWISP_ENV_TOOLS = Object.freeze([
  "hw_env_list",
  "hw_env_create",
  "hw_env_destroy",
  "hw_env_start_dev",
  "hw_env_url",
  "hw_env_exec",
]);

let rpcSeq = 1;

function assertSameOriginEndpoint(endpoint) {
  if (typeof endpoint !== "string" || !endpoint.startsWith("/api/mcp/holywisp/")) {
    throw new Error("holywisp-mcp endpoint must be same-origin /api/mcp/holywisp/");
  }
  if (endpoint.includes("?") || endpoint.includes("#")) {
    throw new Error("holywisp-mcp endpoint must not include query parameters or fragments");
  }
  return endpoint;
}

function assertToolName(name) {
  if (typeof name !== "string" || !/^[a-zA-Z0-9_.-]{1,64}$/.test(name)) {
    throw new Error("invalid MCP tool name");
  }
  return name;
}

/**
 * Invokes a holywisp-mcp tool via same-origin JSON-RPC 2.0 `tools/call`.
 *
 * @param {string} name - Tool name (e.g. "hw_env_list")
 * @param {Record<string, unknown>} [args] - JSON-serializable tool arguments
 * @param {{ fetchImpl?: typeof fetch, endpoint?: string, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ ok: boolean, id: number, tool: string, result?: unknown, error?: { code: number, message: string } }>}
 */
export async function callHolywispMcpTool(name, args = {}, opts = {}) {
  const tool = assertToolName(name);
  const endpoint = assertSameOriginEndpoint(opts.endpoint || HOLYWISP_MCP_ENDPOINT);
  const fetchFn = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new Error("fetch is unavailable");
  }
  const cleanArgs =
    args && typeof args === "object" && !Array.isArray(args) ? args : {};
  const id = rpcSeq++;
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: {
      name: tool,
      arguments: cleanArgs,
    },
  });

  const res = await fetchFn(endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body,
    signal: opts.signal,
  });

  if (!res.ok) {
    return {
      ok: false,
      id,
      tool,
      error: {
        code: res.status,
        message: `HTTP ${res.status}`,
      },
    };
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    return {
      ok: false,
      id,
      tool,
      error: { code: -32700, message: "invalid JSON-RPC response" },
    };
  }

  if (payload && payload.error) {
    return {
      ok: false,
      id,
      tool,
      error: {
        code: Number(payload.error.code) || -32000,
        message: String(payload.error.message || "JSON-RPC error"),
      },
    };
  }

  return {
    ok: true,
    id,
    tool,
    result: payload ? payload.result : null,
  };
}

export function createHolywispEnvClient(opts = {}) {
  const call = (tool, args) => callHolywispMcpTool(tool, args, opts);
  return Object.freeze({
    endpoint: assertSameOriginEndpoint(opts.endpoint || HOLYWISP_MCP_ENDPOINT),
    tools: HOLYWISP_ENV_TOOLS,
    callTool: call,
    hw_env_list: (args = {}) => call("hw_env_list", args),
    hw_env_create: (args = {}) => call("hw_env_create", args),
    hw_env_destroy: (args = {}) => call("hw_env_destroy", args),
    hw_env_start_dev: (args = {}) => call("hw_env_start_dev", args),
    hw_env_url: (args = {}) => call("hw_env_url", args),
    hw_env_exec: (args = {}) => call("hw_env_exec", args),
  });
}

export const holywispEnvClient = createHolywispEnvClient();
