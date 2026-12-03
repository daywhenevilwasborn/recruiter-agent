// D1 access: tokens, usage counters, answer cache, one-time access links, conversation log.

export interface TokenRow { hash: string; label: string; expires_at: string; daily_limit: number; revoked: number }

export function today(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const TOKEN_FORMAT = /^rk_[A-Za-z0-9_-]{32,64}$/;

/** Returns the token row only if the token exists, is not revoked and not expired. */
export async function findToken(db: D1Database, token: string, now = new Date()): Promise<TokenRow | null> {
  if (!TOKEN_FORMAT.test(token)) return null;
  const row = await db.prepare("SELECT hash, label, expires_at, daily_limit, revoked FROM tokens WHERE hash = ?")
    .bind(await sha256Hex(token)).first<TokenRow>();
  if (!row || row.revoked) return null;
  if (Date.parse(row.expires_at) <= now.getTime()) return null;
  return row;
}

/** Atomically counts one call for the token today and returns the new count. */
export async function countTokenCall(db: D1Database, hash: string): Promise<number> {
  const row = await db.prepare(
    `INSERT INTO usage_token (day, hash, calls) VALUES (?, ?, 1)
     ON CONFLICT(day, hash) DO UPDATE SET calls = calls + 1
     RETURNING calls`,
  ).bind(today(), hash).first<{ calls: number }>();
  return row?.calls ?? 1;
}

export async function neuronsToday(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT neurons FROM usage_global WHERE day = ?").bind(today()).first<{ neurons: number }>();
  return row?.neurons ?? 0;
}

export async function addGlobal(db: D1Database, neurons: number, blocked: boolean): Promise<void> {
  await db.prepare(
    `INSERT INTO usage_global (day, calls, neurons, blocked) VALUES (?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET calls = calls + excluded.calls, neurons = neurons + excluded.neurons, blocked = blocked + excluded.blocked`,
  ).bind(today(), blocked ? 0 : 1, neurons, blocked ? 1 : 0).run();
}

export async function cacheGet(db: D1Database, key: string): Promise<{ answer: string; model: string } | null> {
  return db.prepare("SELECT answer, model FROM answer_cache WHERE key = ?").bind(key).first<{ answer: string; model: string }>();
}

export async function cachePut(db: D1Database, key: string, answer: string, model: string): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO answer_cache (key, answer, model) VALUES (?, ?, ?)").bind(key, answer, model).run();
}

export interface ClaimRow { ciphertext: string; iv: string; views_left: number }

/** Uses up one view of a one-time access link. Unknown, expired and used-up links look the same (null). */
export async function useClaim(db: D1Database, id: string, now = new Date()): Promise<ClaimRow | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) return null;
  const idHash = await sha256Hex(id);
  const row = await db.prepare(
    `UPDATE claims SET views_left = views_left - 1
     WHERE id_hash = ? AND views_left > 0 AND expires_at > ?
     RETURNING ciphertext, iv, views_left`,
  ).bind(idHash, now.toISOString()).first<ClaimRow>();
  if (row && row.views_left <= 0) {
    await db.prepare("UPDATE claims SET ciphertext = '', iv = '' WHERE id_hash = ?").bind(idHash).run();
  }
  return row ?? null;
}

export interface LogEntry {
  tokenLabel: string; channel: "web" | "rest" | "mcp" | "claim"; sessionId: string | null;
  question: string; answer: string; outcome: string; model: string | null; userAgent: string | null;
}

export async function logConversation(db: D1Database, e: LogEntry): Promise<void> {
  await db.prepare(
    `INSERT INTO conversations (token_label, channel, session_id, question, answer, outcome, model, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(e.tokenLabel, e.channel, e.sessionId, e.question.slice(0, 4000), e.answer.slice(0, 4000), e.outcome, e.model,
    e.userAgent ? e.userAgent.slice(0, 200) : null).run();
}

/** Retention: the log and the cache are deleted after the evaluation period (stated on the page and in the docs). */
export async function purgeAfter(db: D1Database, cutoffIso: string, now = new Date()): Promise<void> {
  if (now.getTime() < Date.parse(cutoffIso)) return;
  await db.batch([
    db.prepare("DELETE FROM conversations"),
    db.prepare("DELETE FROM usage_token"),
    db.prepare("DELETE FROM answer_cache"),
    db.prepare("DELETE FROM claims"),
  ]);
}
