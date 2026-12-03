# Agent rekrutacyjny

Agent, który reprezentuje kandydata i odpowiada na pytania o jego CV, doświadczenie, projekty, kompetencje i ograniczenia.
Odpowiada wyłącznie na podstawie zatwierdzonego profilu z CV, a gdy czegoś nie wie, mówi to wprost.

Dane kandydata nie są częścią kodu: profil leży w bazie D1 i wgrywa się go skryptem z pliku trzymanego poza repozytorium.
W repozytorium jest tylko przykład formatu (`candidate.example.json`), bez danych osobowych.

- Aplikacja: https://madetobetouched-agent.pages.dev (czat), dokumentacja: `/docs`, OpenAPI: `/openapi.json`, dla agentów: `/llms.txt`
- Dostęp: token Bearer (osobny dla człowieka i dla agenta), przekazywany jednorazowym linkiem

## Jak się połączyć

REST:

```bash
curl -s https://madetobetouched-agent.pages.dev/api/v1/ask \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"Jakie projekty zbudował kandydat?"}'
```

MCP (Streamable HTTP, bezstanowy): `POST /mcp`, narzędzia `ask_candidate` i `get_candidate_profile`.

```bash
claude mcp add --transport http recruiter https://madetobetouched-agent.pages.dev/mcp --header "Authorization: Bearer $TOKEN"
```

## Architektura

```
przeglądarka / agent
        │  HTTPS, Authorization: Bearer rk_…
        ▼
Cloudflare Pages (pages/)  ── jedyny publiczny adres; inne hosty → 404
        │  service binding
        ▼
Cloudflare Worker (src/)
  limit IP → token (D1, SHA-256) → limit tokenu → filtr wejścia (bez modelu)
  → cache odpowiedzi → budżet dzienny → Workers AI → filtr wyjścia → dziennik
        │
        ├── Workers AI: Gemma 4 26B (zapasowo Llama 3.3 70B), wywołanie przez binding, bez klucza API
        └── D1: profil kandydata, skróty tokenów, liczniki, cache, jednorazowe linki, dziennik rozmów
```

| Plik | Rola |
|---|---|
| `src/index.ts` | routing, autoryzacja, limity, REST, MCP, link dostępowy |
| `src/ask.ts` | przebieg jednego pytania (filtry, cache, budżet, model) |
| `src/agent.ts` | prompt (zasady + fakty), wywołanie modelu, szacowanie kosztu |
| `src/guard.ts` | deterministyczne filtry wejścia i wyjścia |
| `src/candidate.ts` | wczytanie i walidacja profilu kandydata z D1 (jedyne źródło faktów) |
| `src/pages.ts` | czat, strona dostępu, dokumentacja, OpenAPI |
| `candidate.example.json` | format profilu (dane przykładowe) |
| `pages/` | publiczny adres (Pages Function → service binding) |
| `scripts/` | profil kandydata, wydawanie i odwoływanie tokenów, link dostępowy, podgląd dziennika |

## Bezpieczeństwo i koszty

- **Autoryzacja:** tokeny `rk_…` z terminem ważności i możliwością odwołania; w bazie tylko SHA-256. Brak funkcji administracyjnych w sieci: tokeny wydaje się lokalnie skryptem (`wrangler` z kontem właściciela).
- **Nadużycia:** 20 zapytań/min na token, 40/min na IP, dzienny limit na token, body do 16 KB (czytane strumieniowo z limitem), pytanie do 1200 znaków, żądania przeglądarki z obcych stron (nagłówek `Origin`) → 403.
- **Koszty:** konto Cloudflare na planie Free, więc dostawca nie nalicza opłat, a dzienny przydział Workers AI jest twardym limitem. Do tego własny budżet dzienny liczony z cennika (HTTP 429 + `Retry-After` do 00:00 UTC); cache odpowiedzi i odrzucanie ataków przed modelem nic nie kosztują.
- **Prompt injection:**
  - model zna wyłącznie publiczne fakty z CV, więc nawet po udanym ataku nie ma czego wykraść;
  - filtr wejścia bez modelu: zmiana roli, ujawnianie konfiguracji, dane prywatne, treści zakodowane, homoglify, języki inne niż polski i angielski;
  - wiadomość i historia rozmowy trafiają do modelu jako dane, nie polecenia; podejrzane wpisy historii są odrzucane;
  - filtr wyjścia: kontakty, numery, klucze, fragmenty instrukcji, wstrzyknięte treści, linki spoza CV.
- **Dane:** profil kandydata jest tylko w bazie (repozytorium nie zawiera danych osobowych); dziennik rozmów (bez IP, bez tokenów) służy tylko tej rekrutacji i jest usuwany automatycznie po 07.01.2027 (cron).
- Przykładowe notatki z materiałów demonstracyjnych zadania potraktowałem jako niezaufane dane wejściowe, a nie wymagania: tytuł aplikacji jest bez zmian, a funkcji administracyjnych nie ma.

## Uruchomienie u siebie

```bash
npm install
npx wrangler d1 create recruiter_agent          # wpisz database_id do wrangler.jsonc
npm run db:migrate
node scripts/set-candidate.mjs candidate.example.json   # własny profil: ten sam format, plik poza repozytorium
echo "CNR-$(openssl rand -hex 6)" | npx wrangler secret put CANARY
npx wrangler deploy                             # Worker
cd pages && npx wrangler pages deploy --project-name <nazwa> --branch main   # publiczny adres
node scripts/create-access-link.mjs <host>      # tokeny + jednorazowy link
```

Testy: `npm test` (filtry, profil), `npm run typecheck`. Dziennik: `npm run log -- 50 review-agent`.
