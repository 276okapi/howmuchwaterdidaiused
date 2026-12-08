# Plugin VS Code: analiza

Stan na 2026-11-29. Kod jest w [`vscode/`](../vscode/README.md).

## 1. Co jest użyteczne w takim pluginie

Kolejność według wartości dla użytkownika i kosztu wykonania:

| # | Funkcja | Dlaczego | Status |
|---|---|---|---|
| 1 | **Licznik na żywo w pasku stanu** (dziś / projekt / historia) | Woda jest widoczna tam, gdzie powstaje, a nie godzinę później na stronie | v1 |
| 2 | **Porównanie w podpowiedzi** („= 4,96 × szklanka”, następny zbiornik i %) | Same litry nic nie mówią, porównanie daje skalę | v1 |
| 3 | **Drabina zbiorników + scena 3D** w panelu | Grywalizacja: tego nie ma żadna konkurencja (patrz pkt 3) | v1 |
| 4 | **Powiadomienie o odblokowaniu** zbiornika | Moment „wow”, rzadki i nienachalny (da się wyłączyć) | v1 |
| 5 | **Woda per projekt** (katalog otwartego workspace) | Odpowiada na pytanie „ile kosztował ten projekt” | v1 |
| 6 | **Prywatność: zero sieci** domyślnie | Konkurencja też to podkreśla, a tutaj to wymóg (transkrypty zawierają kod) | v1 |
| 7 | „Wyślij teraz” przez agenta, link do pulpitu | Most do konta i rankingu bez dublowania silnika | v1 |
| 8 | Ranking i suma z wielu komputerów (z serwera) | Wymaga `GET /api/me/summary` (pkt 4) | faza 2 |
| 9 | Odznaka do README (shields.io endpoint) | Viral, ale publiczna liczba to decyzja użytkownika | faza 2 |
| 10 | Inne źródła: Codex CLI, Copilot, Gemini CLI | Agent ma już `sources`, konkurencja je obsługuje | faza 3 |
| 11 | Pełny raport (`core/report-template.html`) w zakładce edytora | Duży szablon, wartość mniejsza niż strona | później |

## 2. Widget o ilości wody: co można podpiąć

**W repozytorium (podpięte w v1):**

- `web/src/app/bucket/WaterLadder.tsx`: cała drabina (props `lang`, `today`, `total`). Zależy tylko
  od React, three i `@/lib/i18n`, nic z Nexta. Panel bundluje ją wprost z `web/`, bez kopii.
- `VesselScene.tsx`: scena three.js. Działa w webview (WebGL), sprawdzone w jasnym i ciemnym motywie.
- `VesselIcon.tsx`: ikona 24×24 z falą wody. Kandydat na własną ikonę paska stanu (font ikon), na razie 💧.
- `vessels.ts`: dane zbiorników i `levelFor`. Rozszerzenie używa ich też w podpowiedzi i powiadomieniach.
- Słup wody dnia w `core/report-template.html`: nie użyty, wymaga wycięcia z dużego szablonu.

**W VS Code** nie ma natywnego widżetu typu wskaźnik. Pasek stanu przyjmuje tylko tekst, codicony
(albo własny font ikon) i podpowiedź Markdown. Wszystko graficzne idzie przez webview.

**Zewnętrznie:** gotowego „widżetu wody” do podpięcia nie ma. Można dodać odznakę shields.io
(endpoint JSON z serwera, faza 2).

## 3. Podobne aplikacje i jak to rozwiązały

**Ślad środowiskowy AI (najbliższa konkurencja):**

| Rozszerzenie | Dane | Model wody | Interfejs | Instalacje |
|---|---|---|---|---|
| [CarbonBit](https://github.com/kasuken/vscode-carbonbit) | Copilot, Claude Code, Codex (lokalne logi), SQLite w globalStorage | 1,1 l/kWh, tylko chłodzenie; wersjonowana metodologia | Webview z pixel-planetą, porównania | nowe |
| [CodePrint](https://marketplace.visualstudio.com/items?itemName=geniussmr.vscode-codeprint) | jak CarbonBit (prawie identyczny opis) | `waterLiters` | wykresy | nowe |
| [EcoCode](https://marketplace.visualstudio.com/items?itemName=SwastikMaiti.eco-code) | `~/.claude/projects` co 5 s, Codex | kWh na 1000 tokenów („How Hungry is AI?” 2025) | licznik na żywo | ~17 |
| [AI Eco Meter](https://github.com/marcj19/ai-eco-meter) | Claude Code, Codex, Gemini CLI + ręcznie web | Wh = tokeny/1000 × współczynnik × model | PT | ~2 |
| [TokenFootprint](https://marketplace.visualstudio.com/items?itemName=VachanPampapathi.token-footprint) | podgląd kontekstu przed wysłaniem + ręczny import | przybliżenie | panel | ~6 |
| [Prism Carbon Tracker](https://marketplace.visualstudio.com/items?itemName=ustwo.prism-carbon-tracker) | Copilot Chat, Claude Code, wywołania API | tylko CO₂ | sidebar, pasek stanu, dashboard | – |
| [Eco Mind](https://www.eco-mind.tech/) | Chrome + serwer MCP + sidebar VS Code | energia i CO₂ | sidebar | – |

**Koszt i limity Claude Code (najpopularniejsze, ten sam mechanizm):**
[Claude Code Usage](https://github.com/Carl723000/ClaudeCodeUsage) (~84 tys. instalacji: koszt dnia,
sesji i limity 5 h / 7 dni), [vscode-claude-status](https://github.com/long-910/vscode-claude-status)
(~19 tys.), [ccusage-cursor-extension](https://github.com/Evaneos/ccusage-cursor-extension) i
[ccusage-statusbar](https://github.com/DailyDana/ccusage-statusbar) (pasek stanu D/W/M, oparte na CLI ccusage).

**Wnioski:**

1. Wszyscy czytają lokalne JSONL z `~/.claude/projects`. To standard i robimy tak samo.
2. Rynek „eco” jest świeży i mały (pojedyncze do kilkudziesięciu instalacji). Rynek „koszt/limity” jest duży.
   Wodę warto pokazywać obok tego, co ludzie już śledzą, czyli liczby w pasku stanu.
3. Nikt nie pokazuje **objętości**: są liczby, CO₂ i planeta. Drabina od szklanki do oceanów to wyróżnik.
4. Wiarygodność wymaga jawnej metodologii (CarbonBit ją wersjonuje). U nas jest `core/woda.json` z opisem i
   źródłami. Warto dodać numer wersji przelicznika i link do niego z podpowiedzi.
5. Nikt nie łączy wtyczki z kontem i rankingiem. U nas to dochodzi przez agenta.

## 4. Backend: NestJS czy Next.js?

**Zostajemy przy route handlerach Next.js**, logika w `web/src/lib/*`.

- NestJS nie jest „pod Next.js”. To osobny framework serwerowy (Express/Fastify + DI). Obok Nexta
  oznacza drugi proces, drugie wdrożenie, proxy albo CORS i drugą warstwę logowania (Better Auth jest w Nexcie).
- Hosting to cPanel/Passenger z jedną aplikacją Node (`web/server.js`). Dokument architektury
  (`ud.md`) świadomie wybrał monolit.
- Rozszerzenie działa w Node (extension host), więc CORS go nie dotyczy. Klucz API agenta już jest.
- NestJS miałby sens przy osobnym API dla wielu klientów, kolejkach i workerach oraz osobnym zespole backendowym.

## 5. Koszt: liczenie lokalne czy pytanie serwera?

| | Lokalnie + agent co godzinę (wybrane) | Plugin odpytuje API |
|---|---|---|
| Żądania (1000 osób) | ~1000/h (agent) | ~60 000/h przy odpytywaniu co minutę |
| Koszt żądania | upsert paczki promptów | weryfikacja klucza + `getTurns()` czytające **całą** historię użytkownika |
| Świeżość | 1–2 s | do 1 h (serwer wie tyle, ile wysłał agent) |
| Offline | tak | nie |
| Koszt napisania | ~300 linii TS + test zgodności | ~40 linii w Nexcie |

Pomiar na danych autora (19 transkryptów, 70 MB): pełne przeliczenie trwa ~0,3 s, kolejne skany
czytają tylko dopisane bajty (~6 ms). Wynik zgodny z agentem w Pythonie co do 0,0001%
(`npm run parity`).

**Faza 2:** `GET /api/me/summary` tylko dla danych, których nie ma lokalnie (ranking, suma
z wielu komputerów). Pobierać przy otwarciu panelu albo co 15–60 min. Liczyć agregacją SQL
(`SUM(JSON_EXTRACT(data, '$.h2o'))`, dzień po `started_at`), nie przez `getTurns()`. Klucz z nagłówka:
wyciągnąć `readKey` z `web/src/app/api/ingest/route.ts` do `web/src/lib/api-key.ts`.
