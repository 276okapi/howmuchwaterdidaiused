# Architektura Multi-Agent (Orkiestrator + Adaptery Źródeł)

Dokument opisuje docelową architekturę zbierania metryk z wielu asystentów AI (**Claude Code**, **OpenAI Codex CLI**, **Antigravity**, **Cursor** i opcjonalnie wtyczek IDE) tak, aby:
1. Instalator / aplikacja pozostały lekkie (model **Orkiestrator + pobierane na żądanie adaptery**).
2. Wszystkie obliczenia, anonimizacja i filtrowanie prywatności działy się **lokalnie na komputerze użytkownika**.
3. Każda wysłana tura była jednoznacznie otagowana źródłem (`source` / `src`) aż do bazy danych i raportu.
4. Ten sam kontrakt był w 100% powtarzalny na **Windows**, **macOS** i **Linux** (kolejne platformy implementują dokładnie te same interfejsy).

---

## 1. Ogólny model: Orkiestrator + Core + Source Adapters

Zamiast budować jeden wielki instalator zawierający obsługę wszystkich narzędzi, system składa się z trzech warstw:

```text
[Serwer WWW: /api/agent/...]
   ├── Core (wspólny silnik: liczenie, ceny, woda, korekty, prywatność, wysyłka)
   └── Adaptery źródeł (małe moduły per narzędzie, pobierane tylko gdy wybrane)
          │
          ▼  (instalator / orkiestrator pobiera Core + wybrane adaptery)
[Komputer użytkownika: folder roboczy agenta]
   ├── config.json          (server, apiKey, sources: [...], interval, shareText, shareProjects, lang)
   ├── Core + reguly.json + woda.json + ceny.json
   ├── sources/
   │     ├── claude-code.<ext>
   │     ├── codex.<ext>
   │     ├── antigravity.<ext>
   │     └── cursor.<ext>
   ├── cache/
   │     ├── claude-code.json
   │     ├── codex.json
   │     └── ...
   └── stan.json            (lastSync, lastEndPerSource / lastEnd, shareText, shareProjects)
          │
          ▼  POST /api/ingest  (tylko zanonimizowane metryki + pole `src`)
[Backend Next.js + MySQL/MariaDB (`cw_turn`)]
```

### Zasady kluczowe
- **Selektywne pobieranie**: orkiestrator (na Windows `howmuchwaterdidaiused-setup.exe`, na Unix `agent/desktop` / `howmuchwaterdidaiused.py`) pozwala wybrać źródła (checkboxy + auto-wykrywanie na dysku) i pobiera ze strony **wyłącznie Core oraz wybrane adaptery**. Przy zmianie ustawień dogrywa nowo zaznaczone adaptery i usuwa odznaczone.
- **Lokalna prywatność (Zero-Leak)**: adapter czyta lokalne logi i przekazuje ujednolicone dane wyłącznie lokalnie do Core. **Tylko Core** podejmuje decyzję o wycięciu treści promptów (`x`, `tw` gdy `shareText = false`) i anonimizacji nazw projektów (`p -> "projekt N"` w `projekty.json` gdy `shareProjects = false`) przed wysłaniem do API.
- **Tagowanie źródłem**: każdy wyprodukowany `Turn` ma obowiązkowe pole `src` (np. `"claude-code"`, `"codex"`, `"antigravity"`, `"cursor"`).

---

## 2. Kontrakt Backend & Baza Danych (`web/`)

### 2.1. Tabela `cw_turn` (`web/db/schema.sql` + `web/scripts/migrate.mjs`)
Każdy wiersz reprezentuje jedną turę (jeden prompt użytkownika + odpowiedzi asystenta do kolejnego promptu).

Wymagane zmiany schematu:
- Dodanie kolumny `source VARCHAR(32) NOT NULL DEFAULT 'claude-code'` w `cw_turn`.
- Zmiana klucza unikalnego na:
  `UNIQUE KEY uq_cw_turn (user_id, source, sid, started_at)`
  *(dwa różne narzędzia nigdy nie wejdą w kolizję nawet przy identycznym formacie ID sesji)*.
- Dodanie indeksu:
  `KEY ix_cw_turn_user_source_time (user_id, source, started_at)`
  *(szybkie filtrowanie i statystyki per narzędzie w SQL)*.
- Ponieważ `migrate.mjs` dotychczas wykonywał tylko `CREATE TABLE IF NOT EXISTS`, musi mieć idempotentny krok sprawdzający `INFORMATION_SCHEMA` (kompatybilny z MySQL 5.7+/8.x i MariaDB 10.5+) i wykonujący `ALTER TABLE` na istniejącej tabeli `cw_turn`.

### 2.2. Endpoint `POST /api/ingest` (`web/src/app/api/ingest/route.ts`, `web/src/lib/turns.ts`)
Payload:
```json
{
  "turns": [
    {
      "src": "codex",
      "s": "2026-12-01T10:12:00.000+00:00",
      "e": "2026-12-01T10:12:45.000+00:00",
      "sid": "01a09fd0-4d0b-7ee2-a2aa-3fb7381f5068",
      "p": "moj-projekt",
      "m": "gpt-5-codex",
      "in": 12000,
      "cr": 4000,
      "cw": 0,
      "o": 850,
      "h2o": 0.333,
      "usd": 0.042,
      "a": 45,
      "r": 2,
      "t": 3,
      "c": 120,
      "w": 20,
      "img": 0,
      "i": false,
      "k": 0,
      "nx": true
    }
  ],
  "agent": {
    "version": "1.1.0",
    "os": "windows",
    "sources": ["claude-code", "codex"]
  }
}
```
Zasady walidacji w `sanitizeTurn()`:
- Pole `src` (do 32 znaków, `[a-z0-9-]+`): trafia do `STR` (oraz fallback z `body.agent.source`, a ostatecznie `'claude-code'` dla kompatybilności ze starszymi agentami).
- `sid`: nadal walidowane `/^[\w-]{1,64}$/` — adaptery, których źródłowe ID zawiera znaki spoza `[\w-]` (np. dwukropki/kropki) lub ma > 64 znaki, muszą je znormalizować lub skrócić stabilnym hashem SHA-256 (pierwsze 32 znaki hex).
- `upsertTurns(userId, turns)` zapisuje `source = t.src` do kolumny `cw_turn.source` oraz komplet obiektu `t` do `cw_turn.data`.

### 2.3. Dystrybucja plików agenta (`/api/agent/file/<name>`)
Serwer udostępnia statyczny rejestr plików w `web/src/lib/agent.ts`:
- **Pliki Core** (pobierane zawsze dla danego OS):
  - Windows: `sync.ps1`, `core.ps1`, `register-task.ps1`, `reguly.json`, `woda.json`, `ceny.json`
  - Unix (przyszłość): `howmuchwaterdidaiused.py` (rdzeń) + reguły
- **Pliki Adapterów** (pobierane tylko gdy użytkownik wybierze dane źródło):
  - `sources/claude-code.ps1` (lub `.py` na Unix)
  - `sources/codex.ps1`
  - `sources/antigravity.ps1`
  - `sources/cursor.ps1`
- **Manifest źródeł** (np. `sources.json` albo endpoint `/api/agent/sources`): zwraca listę obsługiwanych źródeł z `id`, nazwą wyświetlaną, listą plików wymaganych per OS (`windows` / `unix`) oraz domyślnymi ścieżkami detekcji. Dzięki temu orkiestrator nie musi mieć zakodowanej na twardo listy plików każdego przyszłego źródła.

---

## 3. Kontrakt wewnętrzny: Core ↔ Adapter Źródła

Każdy adapter produkuje zdarzenia lub tury w jednym wspólnym schemacie. Preferowane są **dwa tryby pracy adaptera**, zależnie od charakteru źródła:

### Wariant A — Zdarzenia (`Event`) przekazywane do Core (zalecane dla logów strumieniowych: Claude Code, Codex, Antigravity)
Adapter czyta przyrostowo nowe dane z dysku (utrzymując własny cache offsetów w `cache/<source>.json`) i zwraca tablicę obiektów `Event`:

| Pole | Typ | Opis |
| :--- | :--- | :--- |
| `Src` | `string` | Identyfikator źródła (`claude-code`, `codex`, `antigravity`, ...) |
| `U` | `string` | Unikalne ID zdarzenia w ramach źródła (do deduplikacji) |
| `Sid` | `string` | ID sesji (zgodne z `^[\w-]{1,64}$`) |
| `T` | `long` | Czas zdarzenia w UTC .NET ticks (`[DateTimeOffset]::UtcTicks`) |
| `Ts` | `string` | Oryginalny timestamp ISO-8601 |
| `K` | `string` | Typ: `"prompt"` \| `"assistant"` \| `"sub"` \| `"interrupt"` |
| `Text` | `string` | (dla `prompt`) Surowy tekst promptu (wycinany przez Core jeśli `shareText=false`) |
| `Img` | `int` | (dla `prompt`) Liczba obrazków |
| `Cwd` | `string` | (dla `prompt`) Pełna ścieżka projektu/workspace (anonimizowana przez Core jeśli `shareProjects=false`) |
| `Dir` | `string` | (opcjonalnie) Nazwa katalogu/fallback projektu |
| `Mid` | `string` | (dla `assistant`/`sub`) ID wiadomości API (do deduplikacji wieloblokowych odpowiedzi) |
| `Model` | `string` | ID modelu (np. `claude-opus-4-6`, `gpt-5-codex`, `gemini-4-hydrogen-high`) |
| `In`, `Out`, `CR`, `CW5`, `CW1` | `int` | Liczniki tokenów (wejście, wyjście, cache read, cache write 5m, cache write 1h) |
| `Tools` | `int` | Liczba wywołań narzędzi w tej odpowiedzi |
| `Err` | `bool` | Czy odpowiedź zakończyła się błędem API |
| `IT` | `string` | (dla `interrupt`) `"tool"` jeśli przerwano na narzędziu |

Core grupuje eventy po `(Src, Sid)`, składa z nich tury (`prompt` -> odpowiedzi aż do następnego `prompt`), wylicza:
- segmenty aktywnego czasu (`IdleGapMinutes = 15`),
- koszt w USD z `ceny.json`,
- litry wody `h2o` z `woda.json`,
- flagi korekt `k` / `kr` z `reguly.json`,
- słowa i wycinki tekstu (`x`, `tw`) — a następnie przed wysyłką stosuje `shareText` i `shareProjects`.

### Wariant B — Gotowe tury (`Turn`) (opcjonalnie dla źródeł bez strumienia zdarzeń, np. Cursor SQLite)
Jeśli narzędzie zapisuje zgrupowane pary pytanie–odpowiedź lub rekordy z gotowymi czasami i tokenami, adapter może zwrócić gotowe obiekty `Turn` w tym samym formacie co Core (z `src`, `s`, `e`, `sid`, `p`, `m`, `in`, `cr`, `cw`, `o`, `c`, `w`, `x`, `tw`, `k`, `nx`), a Core jedynie uzupełnia brakujące `h2o` / `usd` (jeśli niepoliczone), nakłada prywatność (`shareText`, `shareProjects`) i wysyła do API.

---

## 4. Specyfikacja obsługiwanych źródeł

### 4.1. `claude-code`
- **Ścieżki**: `%USERPROFILE%\.claude\projects\**\*.jsonl` (Windows), `$CLAUDE_CONFIG_DIR/projects` lub `~/.claude/projects` (Unix).
- **Format**: JSONL linia po linii (`type: "user" | "assistant"`, `isSidechain`, `message.usage`, `cwd`, `sessionId`, `uuid`, `timestamp`).
- **Inkrementalność**: bajtowy offset per plik w `cache/claude-code.json`.

### 4.2. `codex` (OpenAI Codex CLI)
- **Ścieżki**: `%USERPROFILE%\.codex\sessions\**\*.jsonl` (Windows) / `~/.codex/sessions` (Unix).
- **Uwaga na archiwa `.jsonl.zst`**: Codex starsze sesje kompresuje Zstandardem (`.jsonl.zst`). Aktywne/bieżące sesje są w `.jsonl`, a starsze archiwa mogą wymagać dekompresji (na Unix od Pythona 3.14 w `compression.zstd` lub zewnętrzny moduł; na Windows w pierwszym etapie czytamy `.jsonl` natywnie + opcjonalnie `.jsonl.zst`, jeśli dostępny jest `zstd`/`python` lub lekki dekompresor).
- **Mapowanie pól**:
  - `session_meta`: `payload.session_id` -> `Sid`, `payload.cwd` -> `Cwd`.
  - `turn_context`: `payload.model` -> `Model`, `payload.cwd` -> `Cwd`, `payload.turn_id`.
  - `response_item` (`payload.type == "message"`): `role == "user"` -> `prompt` (wyciągnięcie tekstu z `content`), `role == "assistant"` -> `assistant`.
  - `event_msg` (`payload.type == "token_count"`): używać **`payload.info.last_token_usage`** (delta dla danego kroku!), **nie** `total_token_usage` (które jest sumą narastającą całej sesji i podwoiłoby tokeny!):
    - `input_tokens` -> `In` (uwaga: sprawdzić czy w Codex `input_tokens` zawiera już `cached_input_tokens` — jeśli `cached_input_tokens <= input_tokens`, odjąć `cached_input_tokens` od `In`, aby nie liczyć cache read podwójnie jako świeżego inputu!)
    - `cached_input_tokens` -> `CR`
    - `cache_write_input_tokens` -> `CW5`
    - `output_tokens` (+ ew. `reasoning_output_tokens`, jeśli nie jest już wliczone w `output_tokens` — wg weryfikacji na logu `143` vs `125`, `output_tokens` obejmuje `reasoning_output_tokens`) -> `Out`.

### 4.3. `antigravity`
- **Ścieżki**:
  - Transkrypty: `%USERPROFILE%\.gemini\antigravity\brain\<conversation-id>\.system_generated\logs\transcript.jsonl` (Unix: `~/.gemini/antigravity/brain/...`).
  - Metadane projektów (opcjonalnie): `%USERPROFILE%\.gemini\antigravity\conversation_summaries.db` (tabela `conversation_summaries`, kolumny `conversation_id`, `workspace_uris`).
- **Format**: czysty JSONL.
- **Mapowanie pól**:
  - `Sid`: `<conversation-id>` (nazwa folderu w `brain/`).
  - `type == "USER_INPUT"` i `source == "USER_EXPLICIT"`:
    - `K = "prompt"`, `T/Ts = created_at`, `Text = content`, `U = "<sid>:<step_index>"`.
  - `type == "PLANNER_RESPONSE"` i `source == "MODEL"`:
    - `K = "assistant"`, `T/Ts = created_at`, `Model = model` (np. `gemini-4-hydrogen-high`),
    - `In = input_tokens`, `CR = cache_read_tokens`, `Out = output_tokens`,
    - `Tools = len(tool_calls)` (jeśli tablica niepusta), `Mid = "<sid>:<step_index>"`.
  - Projekt (`Cwd`/`Dir`): z `workspace_uris` w `conversation_summaries.db` (jeśli dostępne) lub fallback `"antigravity-" + sid[:8]`.

### 4.4. `cursor`
- **Ścieżki**:
  - Windows: `%APPDATA%\Cursor\User\globalStorage\state.vscdb` (oraz ewentualnie `workspaceStorage`).
  - macOS: `~/Library/Application Support/Cursor/User/globalStorage/state.vscdb`.
  - Linux: `~/.config/Cursor/User/globalStorage/state.vscdb`.
- **Format**: baza SQLite, tabela `cursorDiskKV` (`key`, `value` jako JSON):
  - `composerData:<composerId>`: metadane konwersacji (`createdAt`, `lastUpdatedAt`, `name`, `usageData`).
  - `bubbleId:<composerId>:<bubbleId>`: poszczególne wiadomości (`type: 1` = user, `type: 2` = assistant), `tokenCount: { inputTokens, outputTokens }`, `timingInfo: { clientRpcSendTime, clientEndTime }`, `modelInfo`, `text` / `richText`.
- **Zależność SQLite bez ciężkiej instalki**:
  - **Windows 10/11**: w systemie jest wbudowana natywna biblioteka `C:\Windows\System32\winsqlite3.dll`. Adapter `cursor.ps1` używa lekkiego wrappera P/Invoke w C# (kompilowanego w locie przez `Add-Type` w trybie read-only `sqlite3_open_v2` z `SQLITE_OPEN_READONLY`), **bez żadnych zewnętrznych plików `.exe` ani `.dll`**.
  - **Linux/macOS**: Python ma `sqlite3` w bibliotece standardowej.
- **Uwaga na ograniczenie Cursora**: w części trybów (np. wbudowane zapytania po stronie chmury bez lokalnego licznika) `tokenCount` może wynosić `{ inputTokens: 0, outputTokens: 0 }` — takie bąbelki rejestrujemy jako turę z czasem pracy i promptem (tokeny `0`, o ile nie ma dokładnych danych).

---

## 5. Cennik wielomodelowy (`ceny.json`)

Obecny `update_prices` odrzuca wszystko poza `^claude-[a-z0-9-]+$`. Wymagane zmiany:
1. Dopuścić z cennika LiteLLM modele używane przez nowe źródła:
   - Anthropic: `^claude-`
   - OpenAI / Codex: `^gpt-`, `^o[134]`, `^codex-`
   - Google / Antigravity: `^gemini-`
2. Zachować sekcję `override` z najwyższym priorytetem dla nazw specyficznych dla IDE (np. `codex-auto-review`, `gemini-4-hydrogen-high`), których nie ma wprost w LiteLLM.
3. W `Pricer`: próba dopasowania po pełnej nazwie -> po odcięciu sufiksu daty (`-\d{8}`) -> po odcięciu wariantu wysiłku (`-(low|medium|high)$`), zanim model zostanie oznaczony jako `unknown`.

---

## 6. Wymagania systemowe na Windows (start po resecie i łatwe usuwanie)

### 6.1. Pewne działanie po restarcie komputera
[`agent/windows/register-task.ps1`](file:///c:/Users/kubsi/Documents/howmuchwaterdidaiused/agent/windows/register-task.ps1) tworzy zadanie w Harmonogramie zadań Windows (bez uprawnień administratora) z **dwoma wyzwalaczami**:
1. Wyzwalacz cykliczny (`30m`, `1h`, `6h`, `1d`) z `-StartWhenAvailable`.
2. Wyzwalacz **`AtLogOn`** (dla bieżącego użytkownika, z lekkim opóźnieniem np. 60 s na inicjalizację sieci).

Dzięki temu po każdym restarcie i zalogowaniu agent uruchamia się automatycznie w tle, wykonuje synchronizację i dalej pilnuje swojego harmonogramu — bez utrzymywania ciężkiego procesu w RAM.

### 6.2. Usuwanie z systemowej listy „Zainstalowane aplikacje”
[`agent/windows/setup/Setup.cs`](file:///c:/Users/kubsi/Documents/howmuchwaterdidaiused/agent/windows/setup/Setup.cs) podczas instalacji:
- Rejestruje wpis w rejestrze użytkownika (bez uprawnień administratora):
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\howmuchwaterdidaiused`
  z polami `DisplayName`, `DisplayVersion`, `Publisher`, `InstallLocation`, `UninstallString` (`"...\howmuchwaterdidaiused.exe" --uninstall`), `QuietUninstallString` (`"...\howmuchwaterdidaiused.exe" --uninstall --quiet`), `NoModify = 1`, `NoRepair = 1`.
- Obsługuje flagi `--uninstall` (z potwierdzeniem lub cicho z `--quiet`):
  1. Usuwa zadanie z Harmonogramu zadań (`register-task.ps1 -Remove`).
  2. Usuwa skrót z Menu Start.
  3. Usuwa wpis z `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\howmuchwaterdidaiused`.
  4. Usuwa folder `%LOCALAPPDATA%\howmuchwaterdidaiused` (wraz z pobranymi adapterami, cache i konfiguracją).

---

## 7. Linux / macOS (zaimplementowane)

Orkiestrator dla macOS i Linuksa to ten sam jeden plik `agent/unix/howmuchwaterdidaiused.py` (Python 3.8+, tylko biblioteka standardowa):
1. **Adaptery wbudowane w plik, bez pobierania na żądanie.** Funkcje `read_claude_code`, `read_codex`, `read_antigravity`, `read_cursor` (rejestr `ADAPTERS`) są portami `agent/windows/sources/source-*.ps1`. Agent Unix był od początku jednym plikiem, do którego strona wpisuje klucz i reguły liczenia, więc dzielenie go na pobierane moduły dałoby tylko więcej miejsc do zepsucia; adaptery razem mają kilkaset linii.
2. **Te same nazwy źródeł** (`claude-code`, `codex`, `antigravity`, `cursor`), te same reguły ekstrakcji tokenów z sekcji 4, to samo pole `src` w turze i normalizacja `sid` do `^[A-Za-z0-9_-]{1,64}$`. Rdzeń (`compute`) uruchamia tylko adaptery z `config.json: sources`, scala zdarzenia z kluczami `src|U` i `src|Mid` (dwa narzędzia nie kolidują), grupuje po `(src, sid)` i wycenia z aliasami modeli jak `Resolve-PriceAlias` (modele lokalne `qwen…`, `llama…`, `…:tag` kosztują 0). Błąd jednego adaptera jest logowany i nie zatrzymuje pozostałych.
3. **Cache per źródło** w `cache/`: `events.json` (Claude Code, jak dotąd), `codex.json`, `antigravity.json`, `cursor.json`. SQLite (Cursor, `conversation_summaries.db` Antigravity) czytany przez moduł `sqlite3` w trybie tylko do odczytu, a przy blokadzie z kopii w katalogu tymczasowym. Archiwa Codex `.jsonl.zst`: `compression.zstd` (Python 3.14+) albo polecenie `zstd`.
4. **Wysyłka** jak w `sync.ps1`: znacznik `lastEndBySource` per źródło (stan sprzed zmian, z samym `lastEnd`, dotyczy tylko Claude Code, więc nowo włączone źródło wysyła całą historię), zmiana listy źródeł wymusza ponowne wysłanie, a `agent.sources` w żądaniu wymienia aktywne źródła.
5. **Wybór źródeł:** `--install` pokazuje, które narzędzia są na komputerze, i pyta o każde (przy pierwszej instalacji zaznaczone są znalezione); aplikacja desktopowa (`agent/desktop`) ma aktywne checkboxy z tym samym domyślnym wyborem (`detectSources` w `lib/agent.js`).
6. **Ścieżki Unix:** Claude Code `$CLAUDE_CONFIG_DIR/projects` lub `~/.claude/projects`; Codex `$CODEX_HOME/sessions` lub `~/.codex/sessions`; Antigravity `~/.gemini/antigravity/brain`; Cursor `~/Library/Application Support/Cursor/User/globalStorage/state.vscdb` (macOS) i `${XDG_CONFIG_HOME:-~/.config}/Cursor/User/globalStorage/state.vscdb` (Linux).
7. **Testy:** `agent/unix/tests/test_sources.py` (adaptery na ręcznie przygotowanych logach i bazach SQLite, wysyłka wielu źródeł do serwera testowego).
