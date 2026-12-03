// Issues an access token. Only its SHA-256 hash goes to the database; the token is printed once.
// Usage: node scripts/issue-token.mjs <label> [expires=2026-12-31T23:59:59Z] [daily_limit=200]
import { createHash, randomBytes } from "node:crypto";
import { d1 } from "./d1.mjs";

const [label, expires = "2026-12-31T23:59:59Z", limit = "200"] = process.argv.slice(2);
if (!label || !/^[a-z0-9_-]{2,40}$/i.test(label)) {
  console.error("Usage: node scripts/issue-token.mjs <label> [expiresISO] [dailyLimit]");
  process.exit(1);
}
if (Number.isNaN(Date.parse(expires)) || !/^\d+$/.test(limit)) {
  console.error("Bad expiry or limit.");
  process.exit(1);
}

const token = "rk_" + randomBytes(30).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
const sql = `INSERT INTO tokens (hash, label, expires_at, daily_limit) VALUES ('${hash}', '${label}', '${new Date(expires).toISOString()}', ${Number(limit)});`;

d1(sql);

console.log(`label:   ${label}`);
console.log(`expires: ${new Date(expires).toISOString()}`);
console.log(`limit:   ${limit}/day`);
console.log(`token:   ${token}`);
