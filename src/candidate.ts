// The candidate's data is not part of the code. It lives in D1 (table `candidate`) and is uploaded from a local
// file with `node scripts/set-candidate.mjs <file.json>`, so the repository never holds the candidate's personal data
// (it only has candidate.example.json). The profile is the ONLY source of facts the agent may use:
// anything not written there is unknown to it and is answered with "nie wiem".

export interface Candidate {
  /** Full name, e.g. "Jan Przykładowy". */
  name: string;
  /** Polish genitive of the name, e.g. "Jana Przykładowego" (chat greeting). */
  nameGenitive: string;
  /** Role line under the title, e.g. "Forward Deployed Engineer (AI)". */
  role: string;
  /** The only links the agent may give; any other link in an answer is removed as unverified. */
  links: string[];
  /** Approved fact sheet built from the CV. */
  profile: string;
}

export const appTitle = (c: Candidate): string => `Agent rekrutacyjny — ${c.name}`;

const text = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/** Validates the stored record: a broken or oversized one must not reach the prompt. */
export function parseCandidate(raw: unknown): Candidate {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const { name, nameGenitive, role, profile, links } = r;
  if (!text(name, 80) || !text(nameGenitive, 80) || !text(role, 120) || !text(profile, 20_000)) {
    throw new Error("invalid candidate record");
  }
  if (!Array.isArray(links) || links.length > 20 || !links.every((l) => typeof l === "string" && /^https:\/\/\S+$/.test(l))) {
    throw new Error("invalid candidate links");
  }
  return { name: name.trim(), nameGenitive: nameGenitive.trim(), role: role.trim(), links: links as string[], profile: profile.trim() };
}

const TTL_MS = 60_000;
let cached: { at: number; value: Candidate } | null = null;

/** Reads the candidate from D1; each worker instance keeps it for a minute. Null when none is configured. */
export async function loadCandidate(db: D1Database): Promise<Candidate | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const row = await db.prepare("SELECT data FROM candidate WHERE id = 1").first<{ data: string }>();
  if (!row) return null;
  const value = parseCandidate(JSON.parse(row.data));
  cached = { at: Date.now(), value };
  return value;
}
