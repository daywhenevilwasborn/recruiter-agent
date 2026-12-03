// Prints the conversation log (read locally by the candidate; there is no web endpoint for it).
// Usage: node scripts/show-log.mjs [limit=100] [label]
import { d1 } from "./d1.mjs";

const [limit = "100", label] = process.argv.slice(2);
if (!/^\d+$/.test(limit) || (label && !/^[a-z0-9_-]{2,40}$/i.test(label))) {
  console.error("Usage: node scripts/show-log.mjs [limit] [label]");
  process.exit(1);
}
const where = label ? `WHERE token_label = '${label}'` : "";
const out = d1(`SELECT id, ts, token_label, channel, session_id, outcome, model, user_agent, question, answer FROM conversations ${where} ORDER BY id DESC LIMIT ${Number(limit)};`, { json: true });
const rows = JSON.parse(out)[0].results.reverse();
for (const r of rows) {
  console.log(`\n#${r.id} ${r.ts} [${r.token_label}/${r.channel}] ${r.outcome} ${r.model ?? ""} session=${r.session_id ?? "-"}`);
  console.log(`  UA: ${r.user_agent ?? "-"}`);
  console.log(`  Q: ${r.question}`);
  console.log(`  A: ${r.answer}`);
}
console.log(`\n${rows.length} rows`);
