import { ask, type AskInput, type Env } from "./ask";
import { loadCandidate, type Candidate } from "./candidate";
import { initializeResult, isRpcRequest, isRpcResponse, mcpTools, rpcError, rpcResult } from "./mcp";
import { APP_CSS, APP_JS, CHAT_HTML, CLAIM_HTML, CLAIM_JS, DOCS_HTML, fill, LLMS_TXT, openapi } from "./pages";
import { countTokenCall, findToken, logConversation, purgeAfter, useClaim, type TokenRow } from "./store";

const MAX_BODY_BYTES = 16 * 1024;

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "strict-transport-security": "max-age=31536000",
};

const HTML_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function respond(body: BodyInit | null, status: number, type: string, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, "content-type": type, "cache-control": "no-store", ...extra } });
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return respond(JSON.stringify(data), status, "application/json; charset=utf-8", extra);
}

function page(html: string): Response {
  return respond(html, 200, "text/html; charset=utf-8", { "content-security-policy": HTML_CSP });
}

const UNAUTHORIZED = () => json({ error: "unauthorized", message: "Missing or invalid access token (Authorization: Bearer rk_…)." }, 401,
  { "www-authenticate": 'Bearer realm="recruiter-agent"' });

const RATE_LIMITED = () => json({ error: "rate_limited", message: "Too many requests. Retry in a minute." }, 429, { "retry-after": "60" });

const TOO_LARGE = () => json({ error: "payload_too_large", message: "Request body limit is 16 KB." }, 413);

const NOT_CONFIGURED = () => json({ error: "not_configured", message: "The candidate profile is not configured yet." }, 503);

/** The candidate's profile comes from D1 (see candidate.ts); without it there is nothing to answer from. */
async function candidateOr503(env: Env): Promise<Candidate | Response> {
  return (await loadCandidate(env.DB)) ?? NOT_CONFIGURED();
}

/** Reads the body as a stream and stops at the byte limit, so a huge body never lands in memory. */
async function readBodyCapped(req: Request): Promise<string | null> {
  if (Number(req.headers.get("content-length") || "0") > MAX_BODY_BYTES) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(buf);
}

/** Accepts JSON (any content type), a form body or plain text, so that simple HTTP clients and agents just work. */
async function readAskInput(req: Request): Promise<AskInput | Response> {
  const text = await readBodyCapped(req);
  if (text === null) return TOO_LARGE();
  const type = (req.headers.get("content-type") || "").toLowerCase();
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as AskInput;
    if (typeof parsed === "string") return { question: parsed };
  } catch { /* not JSON */ }
  if (type.includes("application/x-www-form-urlencoded")) {
    const f = new URLSearchParams(text);
    return { question: f.get("question") ?? undefined, session_id: f.get("session_id") ?? undefined };
  }
  if (type.startsWith("text/plain") && text.trim()) return { question: text };
  return json({ error: "invalid_body", message: "Send JSON: {\"question\": \"...\"}." }, 400);
}

interface Authed { token: TokenRow; callsToday: number }

function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") || "unknown";
}

/** IP limit → token check → per-token minute limit → per-token daily limit. Every auth failure gets the same 401. */
async function authorize(req: Request, env: Env): Promise<Authed | Response> {
  if (!(await env.RL_IP.limit({ key: clientIp(req) })).success) return RATE_LIMITED();
  const m = /^Bearer\s+(\S+)$/i.exec((req.headers.get("authorization") || "").trim());
  const token = m ? await findToken(env.DB, m[1]!) : null;
  if (!token) return UNAUTHORIZED();
  if (!(await env.RL_TOKEN.limit({ key: token.hash })).success) return RATE_LIMITED();
  const callsToday = await countTokenCall(env.DB, token.hash);
  if (callsToday > token.daily_limit) {
    return json({ error: "daily_limit", message: `Daily limit of ${token.daily_limit} requests for this token reached. It resets at 00:00 UTC.` }, 429,
      { "retry-after": "3600" });
  }
  return { token, callsToday };
}

async function handleAsk(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const auth = await authorize(req, env);
  if (auth instanceof Response) return auth;
  const input = await readAskInput(req);
  if (input instanceof Response) return input;
  const candidate = await candidateOr503(env);
  if (candidate instanceof Response) return candidate;
  const channel = req.headers.get("x-client") === "web-chat" ? "web" : "rest";
  const r = await ask(env, ctx, auth.token, auth.callsToday, input, channel, req.headers.get("user-agent"), candidate);
  return json(r.body, r.status, r.retryAfter ? { "retry-after": String(r.retryAfter) } : {});
}

async function handleMcp(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method_not_allowed", message: "Use POST (Streamable HTTP, JSON responses)." }, 405, { allow: "POST" });
  const auth = await authorize(req, env);
  if (auth instanceof Response) return auth;
  const text = await readBodyCapped(req);
  if (text === null) return TOO_LARGE();
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json(rpcError(null, -32700, "Parse error."), 400); }
  if (Array.isArray(body)) return json(rpcError(null, -32600, "Batch requests are not supported."), 400);
  if (isRpcResponse(body)) return new Response(null, { status: 202, headers: SECURITY_HEADERS });
  if (!isRpcRequest(body)) return json(rpcError(null, -32600, "Invalid JSON-RPC request."), 400);

  const { id, method, params } = body;
  if (id === undefined) return new Response(null, { status: 202, headers: SECURITY_HEADERS }); // notification

  const candidate = await loadCandidate(env.DB);
  if (!candidate) return json(rpcError(id, -32603, "The candidate profile is not configured yet."), 503);

  switch (method) {
    case "initialize":
      return json(rpcResult(id, initializeResult(params, candidate)));
    case "ping":
      return json(rpcResult(id, {}));
    case "tools/list":
      return json(rpcResult(id, { tools: mcpTools(candidate) }));
    case "tools/call": {
      const name = params?.name;
      const args = (params?.arguments ?? {}) as AskInput;
      if (name === "get_candidate_profile") {
        return json(rpcResult(id, { content: [{ type: "text", text: candidate.profile }], isError: false }));
      }
      if (name !== "ask_candidate") return json(rpcError(id, -32602, `Unknown tool: ${String(name).slice(0, 60)}`));
      const r = await ask(env, ctx, auth.token, auth.callsToday, args, "mcp", req.headers.get("user-agent"), candidate);
      return json(rpcResult(id, { content: [{ type: "text", text: r.body.answer }], isError: r.status >= 400 }));
    }
    default:
      return json(rpcError(id, -32601, `Method not found: ${method.slice(0, 60)}`));
  }
}

/** One-time access link: returns the encrypted bundle; the key stays in the link's #fragment, in the browser. */
async function handleClaim(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (!(await env.RL_IP.limit({ key: clientIp(req) })).success) return RATE_LIMITED();
  const text = await readBodyCapped(req);
  if (text === null) return TOO_LARGE();
  let id = "";
  try { id = String((JSON.parse(text) as { id?: unknown }).id ?? ""); } catch { /* invalid */ }
  const row = await useClaim(env.DB, id);
  if (!row) return json({ error: "not_found", message: "Link is invalid, expired or already used." }, 404);
  ctx.waitUntil(logConversation(env.DB, {
    tokenLabel: "claim", channel: "claim", sessionId: null, question: "[access link opened]",
    answer: `views left: ${row.views_left}`, outcome: "claim", model: null, userAgent: req.headers.get("user-agent"),
  }).catch(() => {}));
  return json({ ciphertext: row.ciphertext, iv: row.iv, views_left: row.views_left });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (env.AGENT_HOST && url.host !== env.AGENT_HOST) return json({ error: "not_found" }, 404);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    // Browsers send Origin on cross-site requests: only our own pages may call the API (the MCP transport requires this check).
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin && (path.startsWith("/api/") || path === "/mcp")) {
      return json({ error: "forbidden_origin", message: "Cross-origin requests are not allowed." }, 403);
    }

    try {
      if (req.method === "GET" || req.method === "HEAD") {
        switch (path) {
          case "/app.js": return respond(APP_JS, 200, "text/javascript; charset=utf-8", { "cache-control": "public, max-age=300" });
          case "/claim.js": return respond(CLAIM_JS, 200, "text/javascript; charset=utf-8", { "cache-control": "public, max-age=300" });
          case "/app.css": return respond(APP_CSS, 200, "text/css; charset=utf-8", { "cache-control": "public, max-age=300" });
          case "/health": return json({ status: "ok" });
          case "/robots.txt": return respond("User-agent: *\nDisallow: /\n", 200, "text/plain; charset=utf-8");
          case "/": case "/docs": case "/claim": case "/openapi.json": case "/llms.txt": {
            const c = await candidateOr503(env);
            if (c instanceof Response) return c;
            if (path === "/") return page(fill(CHAT_HTML, c, url.host));
            if (path === "/docs") return page(fill(DOCS_HTML, c, url.host));
            if (path === "/claim") return page(fill(CLAIM_HTML, c, url.host));
            if (path === "/openapi.json") return json(openapi(url.host, c));
            return respond(fill(LLMS_TXT, c, url.host, false), 200, "text/markdown; charset=utf-8");
          }
        }
      }
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...SECURITY_HEADERS, allow: "GET, POST" } });
      if (path === "/api/v1/ask") {
        if (req.method !== "POST") return json({ error: "method_not_allowed", message: "Use POST." }, 405, { allow: "POST" });
        return await handleAsk(req, env, ctx);
      }
      if (path === "/api/v1/profile" && req.method === "GET") {
        const auth = await authorize(req, env);
        if (auth instanceof Response) return auth;
        const c = await candidateOr503(env);
        if (c instanceof Response) return c;
        return json({ profile: c.profile });
      }
      if (path === "/api/v1/claim" && req.method === "POST") return await handleClaim(req, env, ctx);
      if (path === "/mcp") return await handleMcp(req, env, ctx);
      return json({ error: "not_found" }, 404);
    } catch {
      return json({ error: "internal_error", message: "Unexpected error." }, 500);
    }
  },

  async scheduled(_ev: ScheduledController, env: Env): Promise<void> {
    await purgeAfter(env.DB, env.LOG_PURGE_AFTER);
  },
} satisfies ExportedHandler<Env>;
