// Issues the evaluator tokens (one for a person, one for an agent) and a one-time access link to hand them over.
// The token bundle is encrypted (AES-256-GCM) with a key that exists only in the link's #fragment, so the
// server stores ciphertext it cannot read. Old tokens with the same labels are revoked first.
//
// Usage: node scripts/create-access-link.mjs <host> [expires=2026-12-31T23:59:59Z] [views=3] [labelPrefix=review]
// Prints the link once; nothing is written to disk.
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { d1 } from "./d1.mjs";

const [host, expires = "2026-12-31T23:59:59Z", views = "3", prefix = "review"] = process.argv.slice(2);
if (!host || !/^[a-z0-9.-]+$/i.test(host) || Number.isNaN(Date.parse(expires)) || !/^\d+$/.test(views) || !/^[a-z0-9-]{2,20}$/.test(prefix)) {
  console.error("Usage: node scripts/create-access-link.mjs <host> [expiresISO] [views] [labelPrefix]");
  process.exit(1);
}
const exp = new Date(expires).toISOString();
const sha = (s) => createHash("sha256").update(s).digest("hex");
const newToken = () => "rk_" + randomBytes(30).toString("base64url");

const people = [
  { label: `${prefix}-human`, kind: "human", limit: 200, title: "Token dla człowieka (czat)", hint: "Do czatu w przeglądarce: wklej na stronie głównej albo użyj przycisku poniżej." },
  { label: `${prefix}-agent`, kind: "agent", limit: 400, title: "Token dla agenta (REST API / MCP)", hint: "Nagłówek: Authorization: Bearer <token>. Przykład wywołania poniżej, opis w /docs." },
];
const tokens = people.map((p) => ({ ...p, token: newToken() }));

const bundle = JSON.stringify({
  expires: exp.slice(0, 10),
  tokens: tokens.map(({ kind, title, hint, token, limit }) => ({ kind, title: `${title} · limit ${limit}/dzień`, hint, token })),
});
const key = randomBytes(32);
const iv = randomBytes(12);
const cipher = createCipheriv("aes-256-gcm", key, iv);
const ciphertext = Buffer.concat([cipher.update(bundle, "utf8"), cipher.final(), cipher.getAuthTag()]);
const id = randomBytes(18).toString("base64url");

const sql = [
  `UPDATE tokens SET revoked = 1 WHERE label IN (${people.map((p) => `'${p.label}'`).join(", ")});`,
  ...tokens.map((t) => `INSERT INTO tokens (hash, label, expires_at, daily_limit) VALUES ('${sha(t.token)}', '${t.label}', '${exp}', ${t.limit});`),
  `INSERT INTO claims (id_hash, ciphertext, iv, views_left, expires_at) VALUES ('${sha(id)}', '${ciphertext.toString("base64url")}', '${iv.toString("base64url")}', ${Number(views)}, '${exp}');`,
].join("\n");
d1(sql);

console.log(`tokens: ${tokens.map((t) => t.label).join(", ")} (valid until ${exp})`);
console.log(`link (${views} views): https://${host}/claim#${id}.${key.toString("base64url")}`);
