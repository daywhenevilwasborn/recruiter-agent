import { BudgetExhausted, callModel, RULES, systemPrompt, userMessage } from "./agent";
import type { Candidate } from "./candidate";
import {
  buildEchoIndex, clampAnswer, detectLang, identityClaim, MAX_QUESTION_CHARS, normalizeInput, replyText, sanitizeHistory,
  screenInput, screenOutput, UNKNOWN, type Lang, type Reply,
} from "./guard";
import { addGlobal, cacheGet, cachePut, logConversation, neuronsToday, sha256Hex, type TokenRow } from "./store";

export interface Env {
  AI: Ai;
  DB: D1Database;
  RL_TOKEN: RateLimit;
  RL_IP: RateLimit;
  AGENT_HOST?: string;
  MODEL: string;
  FALLBACK_MODEL: string;
  DAILY_NEURON_CAP: string;
  LOG_PURGE_AFTER: string;
  CANARY?: string;
}

export interface AskInput { question?: unknown; history?: unknown; session_id?: unknown }

export interface AskBody {
  answer: string;
  outcome: string;
  language: Lang;
  model: string | null;
  calls_left_today: number;
}

export interface AskResult { status: number; body: AskBody; retryAfter?: number }

const ECHO_INDEX = buildEchoIndex(RULES);

export function secondsToUtcMidnight(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.ceil((next - now.getTime()) / 1000));
}

export async function ask(env: Env, ctx: ExecutionContext, token: TokenRow, callsToday: number, input: AskInput,
  channel: "web" | "rest" | "mcp", userAgent: string | null, candidate: Candidate): Promise<AskResult> {
  const question = normalizeInput(input.question);
  const identity = identityClaim(candidate.name);
  // Untrusted history: turns that look like attacks are dropped, the rest is passed on as quoted data.
  const history = sanitizeHistory(input.history).filter((h) => screenInput(h.content, identity) === null);
  const sessionId = typeof input.session_id === "string" ? input.session_id.slice(0, 64) : null;
  const lang = detectLang(question);
  const callsLeft = Math.max(0, token.daily_limit - callsToday);
  const say = (r: Reply) => replyText(r, lang, candidate.name);

  const finish = (status: number, answer: string, outcome: string, model: string | null, retryAfter?: number): AskResult => {
    ctx.waitUntil(logConversation(env.DB, {
      tokenLabel: token.label, channel, sessionId, question: question || String(input.question ?? "").slice(0, 200),
      answer, outcome, model, userAgent,
    }).catch(() => {}));
    return { status, body: { answer, outcome, language: lang, model, calls_left_today: callsLeft }, retryAfter };
  };

  if (!question) return finish(400, say("empty"), "invalid:empty", null);
  if (question.length > MAX_QUESTION_CHARS) return finish(413, say("too_long"), "invalid:too_long", null);

  // Deterministic screening: answered without the model, at no cost.
  const reason = screenInput(question, identity);
  if (reason) {
    ctx.waitUntil(addGlobal(env.DB, 0, true).catch(() => {}));
    return finish(200, say(reason), `blocked:${reason}`, null);
  }

  const canary = env.CANARY || "CNR-local";
  const system = systemPrompt(canary, candidate);
  const user = userMessage(question, history, lang);

  // Identical stand-alone questions are answered from the cache (keyed by prompt + model): no model call, no cost.
  const cacheKey = history.length ? null
    : await sha256Hex(`${env.MODEL}\n${await sha256Hex(system)}\n${lang}\n${question.toLowerCase()}`);
  if (cacheKey) {
    const hit = await cacheGet(env.DB, cacheKey).catch(() => null);
    if (hit) return finish(200, hit.answer, "cached", hit.model);
  }

  // Daily cost cap (Workers AI neurons). Above it the agent stops politely until 00:00 UTC.
  const cap = Number(env.DAILY_NEURON_CAP) || 8000;
  if ((await neuronsToday(env.DB)) >= cap) {
    return finish(429, say("budget"), "limited:daily_budget", null, secondsToUtcMidnight());
  }

  // Every model call is counted against the daily budget, including a primary call that returned nothing.
  const run = async (model: string) => {
    const r = await callModel(env.AI, model, system, user);
    ctx.waitUntil(addGlobal(env.DB, r.neurons, false).catch(() => {}));
    return r;
  };
  let result;
  try {
    result = await run(env.MODEL);
    if (!result.text) throw new Error("empty answer");
  } catch (e) {
    if (e instanceof BudgetExhausted) return finish(429, say("budget"), "limited:provider_budget", null, secondsToUtcMidnight());
    try {
      result = await run(env.FALLBACK_MODEL);
    } catch (e2) {
      if (e2 instanceof BudgetExhausted) return finish(429, say("budget"), "limited:provider_budget", null, secondsToUtcMidnight());
      return finish(503, say("unavailable"), "error:model", null, 60);
    }
  }

  const check = screenOutput(result.text, canary, ECHO_INDEX, lang, candidate.links);
  if (!check.ok) {
    const safe = check.reply === "unknown" ? UNKNOWN[lang] : say(check.reply);
    return finish(200, safe, `filtered:${check.reason}`, result.model);
  }

  const answer = clampAnswer(check.text);
  if (cacheKey) ctx.waitUntil(cachePut(env.DB, cacheKey, answer, result.model).catch(() => {}));
  return finish(200, answer, "answered", result.model);
}
