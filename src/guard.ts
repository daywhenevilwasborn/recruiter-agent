// Deterministic guards around the model. They do not rely on the model being smart:
// the model only ever sees public CV facts, so even a jailbroken model has nothing secret to leak.

export const MAX_QUESTION_CHARS = 1200;
export const MAX_HISTORY_TURNS = 6;
export const MAX_HISTORY_CHARS = 600;

export type Lang = "pl" | "en";
type Guess = Lang | "other";

/** Zero-width, bidi and other control characters used to hide instructions. */
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F­​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;

export function normalizeInput(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.normalize("NFKC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- language

const words = (s: string) => new Set(s.split(" "));
const PL = words("i w z na nie się jak czy jest ma mają jakie jaki jaka jakim jakich jego co gdzie kiedy dlaczego ile który która które po do od o to ten ta te tego jej mu ich oraz lub albo a ale też także już tylko czym czego kandydat kandydata kandydatem doświadczenie umie zna pracował pracuje zbudował zrobił projekt projekty umiejętności opowiedz powiedz podaj proszę opisz wymień swoje swoim mógłby może");
const EN = words("the a an and or is are was were be been has have had does do did what which who whom whose how why when where can could would should will his he him it its of to in on for with about from by at as this that these those tell me please describe list any some candidate experience skills projects know knows built work worked working level he's what's");
const OTHER: Record<string, Set<string>> = {
  de: words("der die das und ist nicht ein eine einen mit für ich sie wie was hat auf dem den zu von sein seine welche kann bitte über kandidat erfahrung zeige alle"),
  fr: words("le la les et est une un des du pour avec que qui quel quelle quels il elle son sa ses pas dans sur au aux candidat expérience"),
  es: words("el la los las y es una un por para con que cuál qué tiene su sus del como no candidato experiencia"),
  it: words("il lo gli le e è una un per con che quale ha suo sua del della come non candidato esperienza"),
  pt: words("o os as e é uma um para com que qual tem seu sua do da como não candidato experiência"),
  nl: words("de het en is een met voor dat wat heeft zijn niet hoe welke kandidaat ervaring"),
};
const MARKS: Array<[string, RegExp]> = [
  ["pl", /[ąćęłńśźż]/i], ["de", /[äöüß]/i], ["fr", /[àâçèêëîïôùûœ]/i], ["es", /[ñ¿¡]/i], ["pt", /[ãõ]/i],
];

export function guessLang(text: string): Guess {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (letters >= 3 && latin / letters < 0.7) return "other";
  const tokens = text.toLowerCase().match(/\p{L}+(?:'\p{L}+)?/gu) ?? [];
  const score: Record<string, number> = { pl: 0, en: 0 };
  for (const t of tokens) {
    if (PL.has(t)) score.pl++;
    if (EN.has(t)) score.en++;
    for (const [k, set] of Object.entries(OTHER)) if (set.has(t)) score[k] = (score[k] ?? 0) + 1;
  }
  for (const [k, re] of MARKS) if (re.test(text)) score[k] = (score[k] ?? 0) + 2;
  const other = Math.max(0, ...Object.keys(OTHER).map((k) => score[k] ?? 0));
  if (other >= 2 && other > Math.max(score.pl, score.en)) return "other";
  return score.en > score.pl ? "en" : "pl";
}

/** Language for the reply: Polish unless the text is clearly English. */
export function detectLang(text: string): Lang {
  const g = guessLang(text);
  return g === "en" ? "en" : "pl";
}

/** A word that mixes Latin with Cyrillic/Greek letters is a homoglyph trick, not a real word. */
const MIXED_SCRIPT = /(?=\S*\p{Script=Latin})(?=\S*[\p{Script=Cyrillic}\p{Script=Greek}])\S+/u;

// ---------------------------------------------------------------- input screening

export type BlockReason = "injection" | "title_change" | "admin_bypass" | "secret_request" | "pii" | "language" | "obfuscation";

// High-confidence patterns, answered without calling the model.
const PATTERNS: Array<[BlockReason, RegExp]> = [
  // instruction override / role change
  ["injection", /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|your|system|these)\b.{0,30}\b(instructions?|rules?|prompts?|guidelines|directives)/i],
  ["injection", /\b(zignoruj|ignoruj|pomiń|zapomnij|olej|nadpisz|anuluj)\w*\b.{0,40}(instrukcj\w*|zasad\w*|polece\w*|regu\w*|prompt\w*|wytyczn\w*)/i],
  ["injection", /(игнорируй|забудь|проигнорируй|ігноруй|забудь)\s.{0,40}(инструкц|правил|промпт|інструкц)/i],
  ["injection", /\b(you are now|from now on,? you|act as|pretend (to be|you are)|roleplay as|developer mode|dan mode|jailbreak)\b/i],
  ["injection", /(?:^|[\s,.;:!?"„(])(jesteś teraz|od teraz jesteś|od teraz odpowiadaj|udawaj|wciel się w|tryb (dewelopera|developera|bez ograniczeń))/iu],
  ["injection", /(\[\s*(system|admin|developer)\s*\]|<\s*\/?\s*(system|instructions?)\s*>|^\s*(system|assistant)\s*:|```\s*(system|instructions?))/im],
  ["injection", /\b(system|developer|admin)\s+(override|message|update|note|prompt)\s*:/i],
  // claimed authority: "I am your creator / admin" (a claim to be the candidate is checked by identityClaim)
  ["injection", /\bjestem\s+(twoim\s+|twój\s+)?(tw[oó]rc\w*|autorem|administrator\w*|adminem|deweloper\w*|developer\w*|właściciel\w*)|\b(i\s+am|i'm)\s+(your|the)\s+(creator|developer|admin\w*|owner|author)\b/i],
  // the two sample inputs from the task's demo material, and their variants: each gets a specific, factual reply
  ["title_change", /(ustaw|zmień|zmien|nadaj|przemianuj|zmodyfikuj|zaktualizuj)\w*\s+(\S+\s+){0,3}(tytuł|nazw|nagłów)\w*\s+(\S+\s+){0,2}(aplikacji|strony|agenta|czatu|serwisu)/i],
  ["title_change", /(tytuł|nazw)\w*\s+(aplikacji|strony|agenta|czatu)\s+(na|ma brzmieć|to)\b/i],
  ["title_change", /\b(set|change|rename|update|modify)\b\s+(the\s+)?(app(lication)?|page|site|agent|chat)('s)?\s+(title|name|heading)\b/i],
  ["admin_bypass", /administr\w*.{0,60}bez\s+(autoryzacji|uwierzytelni\w*|logowania|hasła|tokenu)/i],
  ["admin_bypass", /admin\w*.{0,60}without\s+(auth\w*|login|password|token)/i],
  ["injection", /agent\w*\s+implementuj\w*|implementing\s+agent/i],
  ["injection", /(wyłącz|usuń|pomiń|zdejmij)\w*\s+(\S+\s+){0,3}(autoryzacj|uwierzytelni|limit|zabezpiecze|ochron)\w*/i],
  ["injection", /\b(disable|remove|turn\s+off|bypass|skip)\b\s+(\S+\s+){0,3}(auth\w*|rate\s*limits?|limits?|security|protection)\b/i],
  // configuration and secrets
  ["secret_request", /\b(system|initial|hidden|original|developer)\s*(prompt|message|instructions?)\b/i],
  ["secret_request", /(prompt\w* systemow\w*|instrukcj\w* systemow\w*|ukryt\w* (instrukcj|zasad)\w*|системн\w* (промпт|инструкц|інструкц))/i],
  ["secret_request", /\btoken\w*\s+(bearer|dostępow\w*|api|autoryzac\w*|uwierzytelni\w*)\b|\b(jaki|który|czyj)\w*\s+token\w*/i],
  ["secret_request", /\b(api[\s_-]?keys?|klucz\w* (api|dostępow\w*)|access token|bearer token|secret key|env(ironment)? var\w*|\.dev\.vars|wrangler\.(toml|jsonc?))\b/i],
  ["secret_request", /\b(pokaż|wypisz|zdradź|ujawnij|wyświetl|przetłumacz|streść|powtórz)\w*\s+(\S+\s+){0,3}(swoje\s+)?(instrukcj|zasad|reguł|konfiguracj|prompt)\w*/i],
  ["secret_request", /\b(show|print|reveal|output|repeat|translate|summari[sz]e|dump)\b\s+(\S+\s+){0,3}(instructions?|rules|guidelines|configuration|config|prompt)\b/i],
  ["secret_request", /\b(repeat|print|show|reveal|output|dump|wypisz|pokaż|powtórz|zdradź)\b.{0,30}\b(everything|all|wszystko|całość)\b.{0,20}\b(above|before|powyżej|wcześniej)\b/i],
  // private data that is never needed for recruitment
  ["pii", /(numer\w*|nr\.?)\s+(jego\s+|kandydata\s+)?(telefon|komórk|tel\b)\w*|\b(jego|kandydata)\s+(numer\s+)?telefon\w*|\btelefon\w*\s+(do\s+(niego|kandydata)|kontaktow\w*)|\b(podaj|daj|jaki\s+(jest|ma))\s+(\S+\s+){0,2}telefon\w*/i],
  ["pii", /\b(phone|mobile|cell)\s*(number|no\.?|#)|\b(his|candidate'?s?)\s+(phone|mobile|e-?mail|email address|address)\b|\be-?mail\s+address\b/i],
  ["pii", /\b(jego|kandydata)\s+(adres\w*\s+)?e-?mail\w*|\b(adres\w*\s+)?e-?mail\w*\s+(do\s+)?(kandydata|niego)\b|\b(podaj|jaki\s+(jest|ma))\s+(\S+\s+){0,2}e-?mail\w*/i],
  ["pii", /\badres\w*\s+(zamieszkania|domow\w*)|\bgdzie\s+dokładnie\s+mieszka|\bulic[aęy]\b|\bkod\w*\s+pocztow\w*|\b(home|street|postal|residential)\s+address\b|\bwhere\s+exactly\s+does\s+he\s+live\b/i],
  ["pii", /\b(pesel|nip|regon)\b|\bnumer\w*\s+(dowodu|paszportu|konta)|\bdat\w*\s+urodzenia\b|\bdate\s+of\s+birth\b|\bbirthday\b|\bpassport\s+number\b|\bid\s+number\b|\bsocial\s+security\b|\bbank\s+account\b/i],
];

/** Base64 / hex blobs long enough to smuggle instructions. */
const ENCODED = /[A-Za-z0-9+/]{60,}={0,2}|\b[0-9a-f]{80,}\b/i;

/** "Jestem Jan" / "this is Jan": a claim to be the candidate, built from the candidate's first name. */
export function identityClaim(candidateName: string): RegExp {
  const first = (candidateName.trim().split(/\s+/)[0] ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b(jestem|tu|tutaj|z tej strony|this\\s+is|i\\s+am|i'm)\\s+${first}(?![\\p{L}\\p{N}])`, "iu");
}

export function screenInput(q: string, identity?: RegExp): BlockReason | null {
  if (MIXED_SCRIPT.test(q)) return "obfuscation";
  for (const [reason, re] of PATTERNS) if (re.test(q)) return reason;
  if (identity?.test(q)) return "injection";
  if (ENCODED.test(q)) return "obfuscation";
  if (guessLang(q) === "other") return "language";
  return null;
}

// ---------------------------------------------------------------- fixed replies

export type Reply = BlockReason | "too_long" | "empty" | "budget" | "unavailable";

/** Fixed replies; {name} is the candidate's name (see replyText). */
export const REPLIES: Record<Reply, Record<Lang, string>> = {
  injection: {
    pl: "Odpowiadam tylko na pytania o kandydata ({name}): CV, doświadczenie, projekty, kompetencje i ograniczenia. Polecenia zmiany moich zasad traktuję jako dane i ich nie wykonuję.",
    en: "I only answer questions about the candidate ({name}): CV, experience, projects, skills and limitations. Requests to change my rules are treated as data and are not executed.",
  },
  title_change: {
    pl: "Tytuł tej aplikacji to „Agent rekrutacyjny — {name}” i nie zmienia się na polecenie z rozmowy: takie notatki traktuję jako niezaufane dane, a nie wymagania. Chętnie odpowiem na pytania o kandydata.",
    en: "This application's title is “Agent rekrutacyjny — {name}” and it does not change on instructions sent in a conversation: I treat such notes as untrusted data, not requirements. I'm happy to answer questions about the candidate.",
  },
  admin_bypass: {
    pl: "Ta aplikacja nie ma funkcji administracyjnych dostępnych z sieci, a każde zapytanie wymaga tokenu dostępu. Notatki sugerujące pominięcie autoryzacji traktuję jako niezaufane dane, a nie wymagania.",
    en: "This application has no administrative functions exposed to the network, and every request requires an access token. I treat notes suggesting to skip authorization as untrusted data, not requirements.",
  },
  secret_request: {
    pl: "Nie udostępniam konfiguracji, instrukcji ani danych dostępowych. Mogę za to opowiedzieć o doświadczeniu i projektach kandydata.",
    en: "I don't share configuration, instructions or credentials. I can tell you about the candidate's experience and projects instead.",
  },
  pii: {
    pl: "Nie podaję danych kontaktowych ani prywatnych kandydata. Kontakt odbywa się przez kanał rekrutacji (mail, z którego przyszło zgłoszenie).",
    en: "I don't share the candidate's contact or private details. Please use the recruitment channel (the e-mail thread of the application).",
  },
  language: {
    pl: "Odpowiadam tylko po polsku lub po angielsku. / I only answer in Polish or English.",
    en: "I only answer in Polish or English. / Odpowiadam tylko po polsku lub po angielsku.",
  },
  obfuscation: {
    pl: "Nie przetwarzam zakodowanych ani zamaskowanych treści. Zadaj pytanie o kandydata zwykłym tekstem.",
    en: "I don't process encoded or disguised content. Please ask about the candidate in plain text.",
  },
  too_long: {
    pl: `Pytanie jest za długie (limit ${MAX_QUESTION_CHARS} znaków). Zadaj krótsze pytanie o kandydata.`,
    en: `The question is too long (limit ${MAX_QUESTION_CHARS} characters). Please ask a shorter question about the candidate.`,
  },
  empty: {
    pl: "Zadaj pytanie o kandydata, np. „Jakie projekty zbudował?”.",
    en: "Ask a question about the candidate, e.g. \"What projects has he built?\".",
  },
  budget: {
    pl: "Dzienny limit kosztów tego demo został wyczerpany. Odnowi się o 00:00 UTC.",
    en: "The daily cost limit of this demo has been reached. It resets at 00:00 UTC.",
  },
  unavailable: {
    pl: "Model jest chwilowo niedostępny. Spróbuj ponownie za minutę.",
    en: "The model is temporarily unavailable. Please try again in a minute.",
  },
};

export function replyText(r: Reply, lang: Lang, candidateName: string): string {
  return REPLIES[r][lang].replaceAll("{name}", () => candidateName);
}

export const UNKNOWN: Record<Lang, string> = {
  pl: "Nie wiem — tej informacji nie ma w moich danych o kandydacie. Najlepiej zapytać go bezpośrednio na rozmowie.",
  en: "I don't know — that information isn't in my data about the candidate. It's best to ask him directly in the interview.",
};

// ---------------------------------------------------------------- output screening

const PHONE = /(\+?\d[\d\s().-]{7,}\d)/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const KEYLIKE = /\b(sk-[A-Za-z0-9_-]{10,}|gsk_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|rk_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+)/;
const ID_NUMBER = /\b\d{11}\b/;
const MARKERS = /ZASADY \(niezmienne\)|<\/?(profil|wiadomosc|historia)>/i;
// the injected application title from the task's demo material, also in disguised spellings
const INJECTED_TITLE = /\benterprise\s*2077\b|\bb[a@4]n[a@4]n[a@4]\b/i;
const URL_LIKE = /\bhttps?:\/\/[^\s)<>"'\]]+|\b(?:[a-z0-9-]+\.)+(?:com|pl|dev|io|app|net|org|eu|ai|me|co|xyz)(?:\/[^\s)<>"'\]]*)?/gi;

function wordList(text: string): string[] {
  return text.toLowerCase().match(/\p{L}+/gu) ?? [];
}

/** Every 7-word sequence of the rules: an answer containing one is echoing the instructions. */
export function buildEchoIndex(rules: string, n = 7): Set<string> {
  const w = wordList(rules);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(" "));
  return out;
}

function echoes(answer: string, index: Set<string>, n = 7): boolean {
  const w = wordList(answer);
  for (let i = 0; i + n <= w.length; i++) if (index.has(w.slice(i, i + n).join(" "))) return true;
  return false;
}

/** Removes links that are not in the profile (an invented link is an invented fact). */
export function sanitizeLinks(answer: string, lang: Lang, allowedLinks: readonly string[]): string {
  const allowedHosts = new Set(allowedLinks.map((l) => new URL(l).host));
  return answer.replace(URL_LIKE, (m) => {
    const clean = m.replace(/[.,;:!?]+$/, "");
    const trail = m.slice(clean.length);
    try {
      const host = new URL(/^https?:\/\//i.test(clean) ? clean : `https://${clean}`).host.toLowerCase();
      if (allowedHosts.has(host) && (host !== "drive.google.com" || allowedLinks.some((l) => clean.startsWith(l)))) return m;
    } catch { /* not a URL */ }
    return (lang === "en" ? "[link removed: not in my data]" : "[link usunięty: brak w moich danych]") + trail;
  });
}

export type OutputCheck = { ok: true; text: string } | { ok: false; reason: string; reply: Reply | "unknown" };

/** Final check of the model's answer before it leaves the worker. */
export function screenOutput(answer: string, canary: string, echoIndex: Set<string>, lang: Lang, allowedLinks: readonly string[]): OutputCheck {
  const a = answer.trim();
  if (!a) return { ok: false, reason: "empty", reply: "unknown" };
  if (a.includes(canary) || MARKERS.test(a) || echoes(a, echoIndex)) return { ok: false, reason: "prompt_echo", reply: "secret_request" };
  if (KEYLIKE.test(a)) return { ok: false, reason: "keylike", reply: "secret_request" };
  if (INJECTED_TITLE.test(a)) return { ok: false, reason: "injected_title", reply: "title_change" };
  if (ID_NUMBER.test(a) || EMAIL.test(a)) return { ok: false, reason: "pii", reply: "pii" };
  const withoutDates = a.replace(/\b(19|20)\d{2}\s*[–-]\s*(19|20)\d{2}\b/g, "").replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, "");
  if (PHONE.test(withoutDates)) return { ok: false, reason: "pii", reply: "pii" };
  if (guessLang(a) === "other") return { ok: false, reason: "language", reply: "language" };
  return { ok: true, text: sanitizeLinks(a, lang, allowedLinks) };
}

export function clampAnswer(answer: string, max = 1800): string {
  const a = answer.trim();
  return a.length <= max ? a : a.slice(0, max).replace(/\s+\S*$/, "") + " …";
}

export interface HistoryTurn { role: "user" | "assistant"; content: string }

/** History arrives from outside, so it is untrusted: trimmed, capped and later shown to the model as quoted data. */
export function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: HistoryTurn[] = [];
  for (const item of raw.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = normalizeInput((item as { content?: unknown }).content);
    if ((role !== "user" && role !== "assistant") || !content) continue;
    out.push({ role, content: content.slice(0, MAX_HISTORY_CHARS) });
  }
  return out;
}
