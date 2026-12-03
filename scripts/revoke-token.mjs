// Revokes every token with the given label. Usage: node scripts/revoke-token.mjs <label>
import { d1 } from "./d1.mjs";

const [label] = process.argv.slice(2);
if (!label || !/^[a-z0-9_-]{2,40}$/i.test(label)) {
  console.error("Usage: node scripts/revoke-token.mjs <label>");
  process.exit(1);
}
d1(`UPDATE tokens SET revoked = 1 WHERE label = '${label}';`);
console.log(`revoked: ${label}`);
