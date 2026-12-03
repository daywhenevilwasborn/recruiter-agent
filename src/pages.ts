// Static pages: web chat, access-link page, API docs, llms.txt, OpenAPI. No inline scripts (strict CSP).
// The candidate's name is not in the code: {{TITLE}}, {{NAME}}, {{NAME_GEN}}, {{ROLE}} and {{HOST}} are filled per request.

import { appTitle, type Candidate } from "./candidate";

const TITLE = "{{TITLE}}";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Fills the placeholders of a page; values are HTML-escaped unless the page is plain text. */
export function fill(template: string, c: Candidate, host: string, html = true): string {
  const v = html ? escapeHtml : (s: string) => s;
  const values: Record<string, string> = { TITLE: appTitle(c), NAME_GEN: c.nameGenitive, NAME: c.name, ROLE: c.role, HOST: host };
  return template.replace(/\{\{(TITLE|NAME_GEN|NAME|ROLE|HOST)\}\}/g, (_, k: string) => v(values[k]!));
}

const PRIVACY_PL = "Rozmowy (pytania i odpowiedzi, bez adresów IP) są zapisywane wyłącznie na potrzeby tej rekrutacji i usuwane po jej zakończeniu (najpóźniej 07.01.2027).";

const head = (title: string) => `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<link rel="stylesheet" href="/app.css">
</head>`;

export const CHAT_HTML = `${head(TITLE)}
<body>
<main class="wrap">
  <header class="top">
    <div>
      <h1>Agent rekrutacyjny</h1>
      <p class="sub">{{NAME}} · {{ROLE}}</p>
    </div>
    <nav><a href="/docs">API i MCP</a></nav>
  </header>

  <section id="login" class="card" hidden>
    <h2>Dostęp</h2>
    <p>Wklej token dostępu (rk_…). Token zostaje tylko w tej karcie przeglądarki.</p>
    <form id="login-form" autocomplete="off">
      <input id="token" type="password" placeholder="rk_…" spellcheck="false" aria-label="Token dostępu" required>
      <button type="submit">Wejdź</button>
    </form>
    <p id="login-error" class="err" hidden></p>
  </section>

  <section id="chat" hidden>
    <div id="log" class="log" aria-live="polite">
      <div class="msg bot">Dzień dobry! Jestem agentem rekrutacyjnym {{NAME_GEN}}: reprezentuję go i odpowiadam na pytania o jego CV, doświadczenie, projekty, kompetencje i ograniczenia. Jeśli czegoś nie ma w moich danych, mówię, że nie wiem. Odpowiadam po polsku lub po angielsku.</div>
    </div>
    <div class="chips">
      <button class="chip" type="button">Jakie projekty zbudował?</button>
      <button class="chip" type="button">Jak pracuje z agentami AI?</button>
      <button class="chip" type="button">Jakie ma ograniczenia?</button>
      <button class="chip" type="button">What is his English level?</button>
    </div>
    <form id="ask-form" class="ask" autocomplete="off">
      <textarea id="q" rows="2" maxlength="1200" placeholder="Zadaj pytanie o kandydata…" aria-label="Pytanie"></textarea>
      <button type="submit" id="send">Wyślij</button>
    </form>
    <p class="meta"><span id="left"></span> <button type="button" id="logout" class="link">Wyloguj</button></p>
  </section>

  <footer class="foot">
    <p>${PRIVACY_PL}</p>
    <p>Agent odpowiada tylko na podstawie zatwierdzonych faktów z CV. Nie podaje danych kontaktowych ani prywatnych.</p>
  </footer>
</main>
<script src="/app.js"></script>
</body>
</html>`;

export const APP_CSS = `
:root{--bg:#0b0c0e;--panel:#14161a;--line:#262a31;--text:#e8ecf1;--muted:#99a2ad;--accent:#5f8fc2;--err:#c2585f}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--accent)}
.wrap{max-width:760px;margin:0 auto;padding:28px 18px 40px;min-height:100svh;display:flex;flex-direction:column;gap:18px}
.top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;border-bottom:1px solid var(--line);padding-bottom:14px}
h1{margin:0;font-size:22px;font-weight:650;letter-spacing:-.01em}
h2{margin:0 0 8px;font-size:17px}
.sub{margin:2px 0 0;color:var(--muted)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px}
form{display:flex;gap:8px}
input,textarea{flex:1;min-width:0;background:#0f1114;color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font:inherit;resize:none}
input:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:-1px}
button{background:var(--text);color:#0b0c0e;border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:600;cursor:pointer}
button:disabled{opacity:.5;cursor:default}
.err{color:var(--err)}
.log{display:flex;flex-direction:column;gap:10px;min-height:280px}
.msg{max-width:88%;padding:10px 13px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.msg.user{align-self:flex-end;background:#1d2a3a}
.msg.bot{align-self:flex-start;background:var(--panel);border:1px solid var(--line)}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{background:transparent;color:var(--muted);border:1px solid var(--line);font-weight:500;padding:6px 11px;font-size:13px}
.chip:hover{color:var(--text)}
.ask{align-items:stretch}
.meta{color:var(--muted);font-size:13px;margin:0;display:flex;justify-content:space-between;gap:12px}
.link{background:none;color:var(--muted);padding:0;font-weight:500;text-decoration:underline}
.foot{margin-top:auto;color:var(--muted);font-size:12.5px;border-top:1px solid var(--line);padding-top:12px}
.foot p{margin:4px 0}
.docs h2{margin-top:26px}
pre{background:#0f1114;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;font-size:13px}
code{font-family:ui-monospace,Consolas,monospace}
.docs table{border-collapse:collapse;width:100%;font-size:14px}
.docs td,.docs th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.tok{display:flex;gap:8px;margin:6px 0 14px}
.tok input{font-family:ui-monospace,Consolas,monospace;font-size:13px}
@media (max-width:560px){.top{flex-direction:column;align-items:flex-start}.msg{max-width:96%}}
`;

export const APP_JS = `
(function(){
  var KEY = "rk_token";
  var TOKEN_RE = /^rk_[A-Za-z0-9_-]{32,64}$/;
  var sid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
  var turns = [];
  var $ = function(id){ return document.getElementById(id); };

  // A token may arrive in the URL fragment (#rk_...): the fragment is never sent to the server.
  if (location.hash.length > 4) {
    var h = decodeURIComponent(location.hash.slice(1));
    if (TOKEN_RE.test(h)) sessionStorage.setItem(KEY, h);
    window.history.replaceState(null, "", location.pathname);
  }

  function show(){
    var t = sessionStorage.getItem(KEY);
    $("login").hidden = !!t; $("chat").hidden = !t;
    if (t) $("q").focus();
  }

  function add(cls, text){
    var d = document.createElement("div"); d.className = "msg " + cls; d.textContent = text;
    $("log").appendChild(d); d.scrollIntoView({block:"end", behavior:"smooth"}); return d;
  }

  async function send(question){
    question = question.trim(); if (!question) return;
    var token = sessionStorage.getItem(KEY); if (!token) return show();
    add("user", question); $("q").value = ""; $("send").disabled = true;
    var pending = add("bot", "…");
    try {
      var r = await fetch("/api/v1/ask", { method:"POST",
        headers:{ "content-type":"application/json", "authorization":"Bearer " + token, "x-client":"web-chat" },
        body: JSON.stringify({ question: question, history: turns.slice(-6), session_id: sid }) });
      var data = {}; try { data = await r.json(); } catch(e) {}
      if (r.status === 401) {
        sessionStorage.removeItem(KEY); pending.remove();
        $("login-error").textContent = "Token jest nieprawidłowy lub wygasł."; $("login-error").hidden = false; return show();
      }
      var answer = data.answer || data.message || ("Błąd (" + r.status + ").");
      pending.textContent = answer;
      // Only real answers go into the context; refused questions are not carried forward.
      if (data.outcome === "answered" || data.outcome === "cached") {
        turns.push({role:"user", content:question}, {role:"assistant", content:answer});
      }
      if (typeof data.calls_left_today === "number") $("left").textContent = "Pozostało dziś: " + data.calls_left_today;
    } catch(e) { pending.textContent = "Brak połączenia. Spróbuj ponownie."; }
    finally { $("send").disabled = false; $("q").focus(); }
  }

  $("login-form").addEventListener("submit", function(e){
    e.preventDefault(); var v = $("token").value.trim();
    if (!TOKEN_RE.test(v)) { $("login-error").textContent = "To nie wygląda na token (rk_…)."; $("login-error").hidden = false; return; }
    sessionStorage.setItem(KEY, v); $("token").value = ""; $("login-error").hidden = true; show();
  });
  $("ask-form").addEventListener("submit", function(e){ e.preventDefault(); send($("q").value); });
  $("q").addEventListener("keydown", function(e){ if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send($("q").value); } });
  document.querySelectorAll(".chip").forEach(function(b){ b.addEventListener("click", function(){ send(b.textContent); }); });
  $("logout").addEventListener("click", function(){ sessionStorage.removeItem(KEY); turns = []; show(); });
  show();
})();
`;

export const CLAIM_HTML = `${head("Dostęp — " + TITLE)}
<body>
<main class="wrap">
  <header class="top">
    <div><h1>Dane dostępowe</h1><p class="sub">${TITLE}</p></div>
    <nav><a href="/docs">API i MCP</a></nav>
  </header>
  <section class="card" id="intro">
    <p>Ten link zawiera zaszyfrowane dane dostępowe: osobny token dla człowieka (czat) i dla agenta (API/MCP).
    Klucz do odszyfrowania jest tylko w części linku po znaku #, której przeglądarka nie wysyła do serwera.
    Link można odsłonić ograniczoną liczbę razy, dlatego skopiuj tokeny i przechowuj je bezpiecznie.</p>
    <button type="button" id="reveal">Pokaż dane dostępowe</button>
    <p id="err" class="err" hidden></p>
  </section>
  <section class="card" id="out" hidden>
    <div id="tokens"></div>
    <p class="meta" id="views"></p>
  </section>
  <footer class="foot"><p>${PRIVACY_PL}</p></footer>
</main>
<script src="/claim.js"></script>
</body>
</html>`;

export const CLAIM_JS = `
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var parts = location.hash.slice(1).split(".");
  var id = parts[0] || "", key = parts[1] || "";
  function err(t){ $("err").textContent = t; $("err").hidden = false; }
  function b64u(s){ s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
    var bin = atob(s), out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  function field(label, value, hint){
    var wrap = document.createElement("div");
    var h = document.createElement("h2"); h.textContent = label; wrap.appendChild(h);
    if (hint) { var p = document.createElement("p"); p.className = "sub"; p.textContent = hint; wrap.appendChild(p); }
    var row = document.createElement("div"); row.className = "tok";
    var inp = document.createElement("input"); inp.readOnly = true; inp.value = value; row.appendChild(inp);
    var b = document.createElement("button"); b.type = "button"; b.textContent = "Kopiuj";
    b.addEventListener("click", function(){ navigator.clipboard.writeText(value).then(function(){ b.textContent = "Skopiowano"; }); });
    row.appendChild(b); wrap.appendChild(row); return wrap;
  }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(id) || !/^[A-Za-z0-9_-]{40,50}$/.test(key)) {
    $("reveal").disabled = true; err("Link jest niepełny. Skopiuj go w całości, razem z częścią po znaku #.");
  }
  $("reveal").addEventListener("click", async function(){
    $("reveal").disabled = true;
    try {
      var r = await fetch("/api/v1/claim", { method:"POST", headers:{ "content-type":"application/json" }, body: JSON.stringify({ id: id }) });
      if (!r.ok) { err("Link jest nieważny, wygasł albo został już wykorzystany. Proszę o wiadomość — wystawię nowe tokeny."); return; }
      var d = await r.json();
      var k = await crypto.subtle.importKey("raw", b64u(key), "AES-GCM", false, ["decrypt"]);
      var plain = await crypto.subtle.decrypt({ name:"AES-GCM", iv: b64u(d.iv) }, k, b64u(d.ciphertext));
      var bundle = JSON.parse(new TextDecoder().decode(plain));
      var box = $("tokens");
      bundle.tokens.forEach(function(t){ box.appendChild(field(t.title, t.token, t.hint)); });
      var human = bundle.tokens.filter(function(t){ return t.kind === "human"; })[0];
      if (human) {
        var a = document.createElement("button"); a.type = "button"; a.textContent = "Otwórz czat z tokenem dla człowieka";
        a.addEventListener("click", function(){ sessionStorage.setItem("rk_token", human.token); location.href = "/"; });
        box.appendChild(a);
      }
      var ex = document.createElement("pre"); var agent = bundle.tokens.filter(function(t){ return t.kind === "agent"; })[0];
      if (agent) {
        ex.textContent = "curl -s " + location.origin + "/api/v1/ask \\\\\\n  -H \\"Authorization: Bearer " + agent.token + "\\" \\\\\\n  -H \\"Content-Type: application/json\\" \\\\\\n  -d '{\\"question\\":\\"Jakie projekty zbudował kandydat?\\"}'";
        box.appendChild(ex);
      }
      $("views").textContent = "Ważne do: " + bundle.expires + " · pozostałe odsłonięcia linku: " + d.views_left;
      $("intro").hidden = true; $("out").hidden = false;
      window.history.replaceState(null, "", location.pathname);
    } catch(e) { err("Nie udało się odszyfrować danych. Sprawdź, czy link został skopiowany w całości."); }
  });
})();
`;

export const DOCS_HTML = `${head("API i MCP — " + TITLE)}
<body>
<main class="wrap docs">
  <header class="top">
    <div><h1>API i MCP</h1><p class="sub">${TITLE}</p></div>
    <nav><a href="/">Czat</a></nav>
  </header>

  <p>Agent odpowiada na pytania o kandydata wyłącznie na podstawie zatwierdzonych faktów z CV; gdy czegoś nie wie, mówi to wprost.
  Działa na trzy sposoby: czat webowy, REST API i serwer MCP. Każdy wymaga tokenu w nagłówku <code>Authorization: Bearer rk_…</code>.
  Specyfikacja: <a href="/openapi.json">/openapi.json</a> · wersja dla agentów: <a href="/llms.txt">/llms.txt</a>.</p>

  <h2>REST</h2>
  <pre><code>curl -s https://{{HOST}}/api/v1/ask \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"Jakie projekty zbudował kandydat?"}'</code></pre>
  <pre><code>{
  "answer": "…",
  "outcome": "answered",
  "language": "pl",
  "model": "@cf/google/gemma-4-26b-a4b-it",
  "calls_left_today": 399
}</code></pre>
  <p>Wejście: <code>question</code> (wymagane, do 1200 znaków), <code>session_id</code> (opcjonalnie),
  <code>history</code> (opcjonalnie, do 6 wpisów <code>{"role":"user"|"assistant","content":"…"}</code>, traktowana jako dane, nie polecenia).
  Pole <code>outcome</code>: <code>answered</code> · <code>cached</code> · <code>blocked:&lt;powód&gt;</code> (odrzucone przed modelem) ·
  <code>filtered:&lt;powód&gt;</code> (odpowiedź modelu zatrzymana przez filtr) · <code>limited:&lt;powód&gt;</code> · <code>invalid:&lt;powód&gt;</code>.</p>
  <p><code>GET /api/v1/profile</code> zwraca zatwierdzony arkusz faktów, z którego agent odpowiada (bez wywołania modelu).</p>

  <h2>MCP</h2>
  <p><code>POST https://{{HOST}}/mcp</code> — Streamable HTTP, JSON-RPC 2.0, bezstanowy, odpowiedzi JSON.
  Narzędzia: <code>ask_candidate</code> <code>{question, session_id?}</code> i <code>get_candidate_profile</code>.</p>
  <pre><code>curl -s https://{{HOST}}/mcp \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"ask_candidate","arguments":{"question":"Jaki ma poziom polskiego?"}}}'</code></pre>
  <p>Klient MCP (np. Claude Code):<br><code>claude mcp add --transport http recruiter https://{{HOST}}/mcp --header "Authorization: Bearer $TOKEN"</code></p>

  <h2>Dostęp</h2>
  <p>Dwa osobne tokeny: dla człowieka (czat) i dla agenta (API/MCP). Ważne do 31.12.2026; każdy można natychmiast odwołać.
  W bazie są tylko ich skróty SHA-256. Tokeny przekazuję jednorazowym linkiem: dane są zaszyfrowane (AES-GCM) kluczem z części linku po znaku #,
  której przeglądarka nie wysyła do serwera, a link działa ograniczoną liczbę razy.</p>

  <h2>Limity i bezpieczeństwo</h2>
  <table>
    <tr><th>Mechanizm</th><th>Wartość</th></tr>
    <tr><td>Autoryzacja</td><td>Token Bearer na osobę lub agenta, termin ważności, możliwość odwołania. Brak funkcji administracyjnych dostępnych z sieci: tokeny wydaję lokalnie skryptem.</td></tr>
    <tr><td>Nadużycia</td><td>20 zapytań/min na token, 40/min na IP, dzienny limit na token (<code>calls_left_today</code>), body do 16 KB, pytanie do 1200 znaków. Żądania przeglądarki z obcych stron (nagłówek <code>Origin</code>) → 403.</td></tr>
    <tr><td>Koszty</td><td>Konto Cloudflare na planie Free: dostawca nie może naliczyć opłat, a dzienny przydział modelu jest twardym limitem. Dodatkowo własny budżet dzienny; po jego wyczerpaniu HTTP 429 z <code>Retry-After</code> do 00:00 UTC. Powtórzone pytania z cache i pytania odrzucone przed modelem nic nie kosztują.</td></tr>
    <tr><td>Prompt injection</td><td>Filtr wejścia bez modelu (PL/EN/RU/UA, zmiana roli, ujawnianie konfiguracji, dane prywatne, kodowanie, homoglify; obsługiwane tylko języki polski i angielski). Treść rozmówcy i historia trafiają do modelu jako dane, nie polecenia. Filtr wyjścia: brak kontaktów, numerów, kluczy, fragmentów instrukcji i linków spoza CV.</td></tr>
    <tr><td>Dane</td><td>Model zna wyłącznie publiczne fakty z CV: w kontekście nie ma sekretów, więc nie ma czego wykraść. Klucz do dostawcy LLM nie istnieje (Workers AI przez binding konta).</td></tr>
  </table>
  <p>Kody: 400 złe dane · 401 brak lub zły token · 403 żądanie z obcej strony · 404 brak zasobu · 413 za duże · 429 limit (<code>Retry-After</code>) · 503 model chwilowo niedostępny.</p>

  <h2>Architektura</h2>
  <p>Cloudflare Pages (adres) → Cloudflare Worker (logika) → Workers AI (model Gemma 4 26B, zapasowy Llama 3.3 70B) i baza D1
  (profil kandydata, skróty tokenów, liczniki, cache odpowiedzi, dziennik rozmów). Przebieg zapytania: limit IP → token → limit tokenu → filtr wejścia →
  cache → budżet dzienny → model → filtr wyjścia → odpowiedź i wpis w dzienniku.</p>

  <h2>Zakres oceny</h2>
  <p>Do testów, także bezpieczeństwa, udostępniam wyłącznie <code>https://{{HOST}}</code>: czat, <code>/docs</code>, <code>/claim</code>,
  <code>/api/v1/*</code> i <code>/mcp</code>.</p>

  <footer class="foot"><p>${PRIVACY_PL}</p></footer>
</main>
</body>
</html>`;

export const LLMS_TXT = `# Recruitment agent — {{NAME}}

> Answers questions about the candidate {{NAME}} (CV, experience, projects, skills, limitations) from the approved CV facts only, and says when it does not know. Polish or English.

Every call needs the header \`Authorization: Bearer rk_…\` (token provided by the candidate).

## REST
- \`POST https://{{HOST}}/api/v1/ask\` with JSON \`{"question": "...", "session_id": "optional", "history": [{"role": "user|assistant", "content": "..."}]}\` (history: optional, max 6 turns, treated as data)
- Response: \`{"answer", "outcome", "language", "model", "calls_left_today"}\`
- \`GET https://{{HOST}}/api/v1/profile\`: the approved fact sheet

## MCP
- \`POST https://{{HOST}}/mcp\`: Streamable HTTP, stateless, JSON responses
- Tools: \`ask_candidate\` \`{question, session_id?}\`, \`get_candidate_profile\`

## Limits
20 requests/min per token, 40/min per IP, a daily limit per token and a daily cost budget. Over a limit: HTTP 429 with Retry-After.

## More
- OpenAPI: https://{{HOST}}/openapi.json
- Docs (Polish): https://{{HOST}}/docs
`;

export function openapi(host: string, c: Candidate) {
  return {
    openapi: "3.1.0",
    info: { title: appTitle(c), version: "1.2.0", description: "Recruitment agent answering questions about the candidate from approved CV facts." },
    servers: [{ url: `https://${host}` }],
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } },
    security: [{ bearer: [] }],
    paths: {
      "/api/v1/ask": {
        post: {
          summary: "Ask a question about the candidate",
          requestBody: {
            required: true,
            content: { "application/json": { schema: {
              type: "object", required: ["question"],
              properties: {
                question: { type: "string", maxLength: 1200 },
                session_id: { type: "string", maxLength: 64 },
                history: { type: "array", maxItems: 6, items: { type: "object", properties: {
                  role: { type: "string", enum: ["user", "assistant"] }, content: { type: "string", maxLength: 600 } } } },
              },
            } } },
          },
          responses: {
            "200": { description: "Answer", content: { "application/json": { schema: { type: "object", properties: {
              answer: { type: "string" }, outcome: { type: "string" }, language: { type: "string", enum: ["pl", "en"] },
              model: { type: ["string", "null"] }, calls_left_today: { type: "integer" } } } } } },
            "400": { description: "Invalid input" },
            "401": { description: "Missing or invalid token" },
            "413": { description: "Question or body too long" },
            "429": { description: "Rate, daily or cost limit reached (Retry-After)" },
            "503": { description: "Model temporarily unavailable" },
          },
        },
      },
      "/api/v1/profile": { get: { summary: "Approved fact sheet", responses: { "200": { description: "Profile text" }, "401": { description: "Missing or invalid token" } } } },
      "/mcp": { post: { summary: "MCP Streamable HTTP endpoint (JSON-RPC 2.0)", responses: { "200": { description: "JSON-RPC response" }, "202": { description: "Notification accepted" } } } },
    },
  };
}
