// Uploads the candidate's profile (JSON) to D1. Keep the real file outside the repository:
// the repository only has candidate.example.json, which shows the format.
// Usage: node scripts/set-candidate.mjs <file.json>
import { readFileSync } from "node:fs";
import { d1 } from "./d1.mjs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/set-candidate.mjs <file.json>");
  process.exit(1);
}

const c = JSON.parse(readFileSync(file, "utf8"));
const text = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const linksOk = Array.isArray(c.links) && c.links.length <= 20 && c.links.every((l) => typeof l === "string" && /^https:\/\/\S+$/.test(l));
if (!text(c.name, 80) || !text(c.nameGenitive, 80) || !text(c.role, 120) || !text(c.profile, 20000) || !linksOk) {
  console.error("Invalid file: expected name, nameGenitive, role, links (https URLs) and profile (up to 20 000 characters).");
  process.exit(1);
}

const data = JSON.stringify({ name: c.name.trim(), nameGenitive: c.nameGenitive.trim(), role: c.role.trim(), links: c.links, profile: c.profile.trim() });
// Sent as a hex literal: no quoting or statement-splitting problems, whatever the profile contains.
const hex = Buffer.from(data, "utf8").toString("hex");
d1(`INSERT INTO candidate (id, data, updated_at) VALUES (1, CAST(X'${hex}' AS TEXT), '${new Date().toISOString()}')
ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`);

console.log(`profile uploaded: ${c.links.length} links, ${c.profile.trim().length} characters`);
console.log("The worker picks it up within a minute (each instance keeps it in memory for 60 s).");
