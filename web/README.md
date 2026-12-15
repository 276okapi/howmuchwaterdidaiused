# howmuchwaterdidaiused – wersja webowa

Aplikacja Next.js z logowaniem (Better Auth) i bazą MySQL/MariaDB. Po zalogowaniu
pokazuje ten sam interaktywny raport co wersja lokalna (`../report/report-template.html`),
ale z danymi zapisanymi na serwerze dla danego użytkownika.

Wersja lokalna (`../report/build-report.ps1`, opis w [../report/README.md](../report/README.md)) działa dalej
bez zmian: służy do podglądu własnego raportu bez serwera. Przegląd całego projektu: [../README.md](../README.md).

## Co już działa

| Adres | Opis |
|---|---|
| `/register`, `/login` | Rejestracja i logowanie: e-mail + hasło, Google, GitHub (przyciski OAuth pokazują się po ustawieniu kluczy w `.env`) |
| `/welcome` | „Kilka słów o Tobie”: płeć, wiek, zajęcie oraz litry albo galony, pytane raz przed pierwszym Pulpitem (tabela `cw_profile`, zmiana w Koncie) |
| `/forgot-password`, `/reset-password` | „Nie pamiętasz hasła?”: link e-mailem, potem nowe hasło (wymaga SMTP, patrz niżej) |
| `/dashboard`, `/days`, `/prompts` | Raport zalogowanego użytkownika, trzy widoki (szablon z `report-template.html` w ramce `/report/view`) |
| `/agent` | Instalacja agenta: instalator `.exe` z okienkiem albo ręcznie (agent w jednym pliku do skopiowania) |
| `/account` | Dane konta, potwierdzenie adresu e-mail, klucz agenta i „Wygeneruj nowy klucz”, „Usuń konto” |
| `/about`, `/privacy` | Strony publiczne: co jest w serwisie i polityka prywatności |

Po zalogowaniu każda strona ma wysuwane z lewej menu: Pulpit, Raporty (Dni, Prompty), Agent, Konto,
a na dole „Wyloguj” i przełącznik motywu (auto / jasny / ciemny, zapamiętany w przeglądarce).
Nową funkcję dodaje się jako stronę owiniętą w `AppShell` i pozycję w `ITEMS` w `src/components/SideMenu.tsx`.
| `POST /api/ingest` | Odbiór metryk z komputera użytkownika; nagłówek `x-api-key: cw_...` albo `Authorization: Bearer cw_...` |
| `GET /api/agent/download?os=windows` | `howmuchwaterdidaiused-setup.exe` z dopisanym adresem strony i kluczem agenta (`&key=0`: bez nich) |
| `GET /api/agent/file/<nazwa>` | Plik agenta (publiczny), `?download=1`: pobiera go instalator |
| `GET /api/agent/script` | Agent w jednym pliku (`howmuchwaterdidaiused.ps1`) z wpisanym kluczem; `?download=1`: do zapisania; `?os=unix`: agent dla macOS / Linux (`howmuchwaterdidaiused.py`) |
| `POST /api/agent/pair` | Aplikacja na macOS / Linux prosi o kod parowania (bez logowania); zwraca `{id, code, secret, url}` |
| `GET /api/agent/pair/<id>` | Nagłówek `x-pair-secret`: `pending`, albo raz `approved` z kluczem agenta |
| `POST /api/agent/pair/approve` | Zalogowany użytkownik potwierdza kod (strona `/agent/connect?code=…`) |
| `GET /api/agent/app/<plik>` | Aplikacja na macOS / Linux (`.dmg`, `.AppImage`, `.deb`) z `agent-dist/desktop/`, albo przekierowanie: na `AGENT_APP_URL`, na podpisany link z prywatnego repozytorium (`AGENT_RELEASES_TOKEN`) albo na publiczne wydanie |
| `POST /api/agent/key` | Nowy klucz agenta (unieważnia wszystkie dotychczasowe klucze użytkownika) |
| `/api/auth/*` | Endpointy Better Auth |

Każdy użytkownik ma jeden **klucz agenta**: strona wpisuje go w instalator i w agenta w jednym pliku,
więc nikt nie musi go kopiować. Better Auth trzyma klucze API tylko jako skrót, dlatego jawny klucz agenta
jest dodatkowo zapisany zaszyfrowany (AES-256-GCM, klucz z `BETTER_AUTH_SECRET`) w `cw_agent_key`, żeby przy
każdym pobraniu wpisać ten sam. Po wycieku: Konto → „Wygeneruj nowy klucz” unieważnia wszystkie klucze
użytkownika; agenta trzeba wtedy zainstalować ponownie. Zmiana `BETTER_AUTH_SECRET` też wymusza nowy klucz.

### Agent (Windows)

Agent tylko wysyła dane: nic nie wyświetla i nie zapisuje raportów na komputerze użytkownika.

- `../agent/windows/setup/Setup.cs`: instalator z okienkiem (Windows Forms, C# 5). Użytkownik wybiera
  źródło danych (na razie tylko Claude Code), częstotliwość (30 min / 1 h / 6 h / raz dziennie)
  i czy udostępnia treść promptów oraz nazwy projektów. Instalator pobiera ze strony aktualne pliki
  agenta do `%LOCALAPPDATA%\howmuchwaterdidaiused`, zapisuje `config.json`, tworzy zadanie w Harmonogramie
  zadań, wysyła pierwsze dane i dodaje skrót „howmuchwaterdidaiused” w menu Start (zmiana ustawień,
  odinstalowanie). Adres strony i klucz API strona dopisuje na końcu `.exe` przy pobieraniu.
- Budowanie: `..\agent\windows\setup\build.cmd` (kompilator C# wbudowany w Windows, nic nie trzeba
  instalować). Wynik `howmuchwaterdidaiused-setup.exe` jest w repozytorium. Przebudować trzeba tylko po zmianie
  `Setup.cs`, bo skrypty agenta instalator pobiera ze strony.
- `../agent/windows/sync.ps1`: liczy (`build-report.ps1 -JsonOut`, bez raportu; źródło: `../report/`), anonimizuje i wysyła.
- `../agent/windows/register-task.ps1`: zadanie w Harmonogramie (instalator; przy ręcznej konfiguracji).

Ręcznie: strona składa z `sync.ps1`, `build-report.ps1` i plików reguł jeden `howmuchwaterdidaiused.ps1`
(`src/lib/agent-script.ts`) z wpisanym adresem strony i kluczem agenta. Plik jest w czystym ASCII, bo kod
wklejony do Notatnika zapisuje się bez BOM, a Windows PowerShell 5.1 źle czyta wtedy polskie znaki.
Ustawienia (treść promptów, nazwy projektów) są na początku pliku; użytkownik ustawia uruchamianie co godzinę.

**macOS i Linux:** `../agent/unix/howmuchwaterdidaiused.py`, jeden plik w Pythonie 3.8+ bez zewnętrznych
bibliotek. Liczy dokładnie to samo co `build-report.ps1` + `sync.ps1` (te same pola, ceny, woda, reguły poprawek,
anonimizacja, przyrostowy cache), więc raporty z różnych komputerów się zgadzają. Strona wpisuje w niego adres,
klucz agenta i pliki reguł (`buildPythonAgent` w `src/lib/agent-script.ts`). Użytkownik uruchamia
`python3 howmuchwaterdidaiused.py --install`: pytania w terminalu (co ile, treść promptów, nazwy projektów),
kopia agenta w `~/Library/Application Support/howmuchwaterdidaiused` (macOS) albo `~/.local/share/howmuchwaterdidaiused`
(Linux) i wysyłanie w tle: launchd na macOS, timer `systemd --user` albo cron na Linuksie, bez uprawnień
administratora. Dalej: `--status`, `--all`, `--uninstall`. Testy: `python3 ../agent/unix/tests/test_agent.py`
(liczenie na przygotowanych transkryptach) i `test_schedule.py` (launchd / systemd).

**Aplikacja na macOS i Linux:** `../agent/desktop` (Electron), tak samo prosta jak instalator `.exe`:
„Połącz z kontem” pokazuje kod i otwiera `/agent/connect?code=…`, użytkownik potwierdza go zalogowany
(tabela `cw_agent_pair`, kod ważny 15 minut, klucz wydawany raz), potem wybiera opcje i klika Zainstaluj.
Aplikacja bierze z `/api/agent/file/` najnowszego agenta w Pythonie i reguły, wpisuje w niego adres i klucz
i uruchamia jego własne `--install --yes`. Budowanie: GitHub Actions (`.github/workflows/desktop-app.yml`)
przy każdym pushu, który zmienia aplikację, webhook albo reguły: testy, `.dmg` (arm64 i x64) na macOS,
`.AppImage` i `.deb` na Linuksie, oraz build `.exe` ze sprawdzeniem API .NET. Tag `v<wersja>` (np. `v1.0.0`,
zgodny z `agent/VERSION`, opis w `../README.md`, „Wydania”) publikuje pliki jako GitHub Release (latest), a strona linkuje do `…/releases/download/v<AGENT_VERSION>/<plik>`
(nazwy plików zawierają wersję); nic dużego nie
trafia do repozytorium ani na serwer. `AGENT_APP_URL` w `.env` zmienia to źródło (`off`: tylko pliki
z `web/agent-dist/desktop/`, np. z lokalnego `npm run dist`). Przy prywatnym repozytorium ustaw `AGENT_RELEASES_TOKEN`
(token tylko do odczytu, opis w `.env.example` i `../README.md`, „Wydania”): strona odsyła wtedy na krótko
ważne, podpisane linki z GitHuba (`src/lib/github-release.mjs`).

`scripts/copy-shared.mjs` kopiuje instalator i pliki agenta do `web/agent-dist/windows/`, agenta dla macOS / Linux
do `web/agent-dist/unix/`, a zbudowaną aplikację (jeśli jest) do `web/agent-dist/desktop/`.

### Prywatność

Agent zawsze wysyła liczby (tokeny, czasy, koszt, woda, model). Treść promptów (`x`, `tw`)
i nazwy projektów wysyła tylko za zgodą użytkownika wyrażoną w instalatorze; bez zgody usuwa
treść i zamienia nazwy na „projekt 1”, „projekt 2”… **na komputerze użytkownika**, przed wysłaniem.
Bez treści widok Prompty nie pokazuje statystyk słów ani podglądu promptów. Treść widzi tylko jej
właściciel w swoim raporcie. Skrypt `scripts/import-raport.mjs` zawsze usuwa treść promptów.

## Baza danych

Wszystkie tabele mają prefiks `cw_`, więc aplikacja może korzystać z istniejącej
bazy na hostingu obok innych aplikacji:

- `cw_user`, `cw_session`, `cw_account`, `cw_verification`, `cw_apikey`: Better Auth
- `cw_turn`: metryki promptów (jeden wiersz = jeden prompt; definicja w `db/schema.sql`)
- `cw_agent_key`: zaszyfrowany klucz agenta każdego użytkownika

Baza powinna mieć kodowanie `utf8mb4`. Działa na MySQL 8 i MariaDB 10.5+.

## Szybki start lokalnie (Windows)

Potrzebne: Node.js 20.12+ i działający MySQL/MariaDB (np. usługa MariaDB albo XAMPP).

Kliknij dwukrotnie `web\start-local.cmd` albo w PowerShellu:

```powershell
cd web
.\start-local.ps1
```

Za pierwszym razem skrypt zapyta o dane do bazy i zapisze je w `web\.env`, potem:
instaluje zależności, tworzy bazę i tabele, zakłada konto demo z danymi z `..\report\raport.html`,
uruchamia stronę i otwiera http://localhost:3000.

- Konto demo: `demo@example.com` / `demo-haslo-123`
- `-Port 3001`: inny port, `-Prod`: wersja produkcyjna jak na hostingu,
  `-NoDemo`: bez konta demo, `-NoBrowser`: bez otwierania przeglądarki,
  `-ResetConfig`: zapytaj ponownie o dane do bazy
- Na macOS/Linux: `npm install`, uzupełnij `.env`, `node scripts/setup-local.mjs`, `npm run dev`

## Uruchomienie lokalne krok po kroku

1. Utwórz bazę i użytkownika (phpMyAdmin albo konsola):
   ```sql
   CREATE DATABASE cw_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'cw'@'localhost' IDENTIFIED BY 'haslo';
   GRANT ALL ON cw_dev.* TO 'cw'@'localhost';
   ```
2. Skopiuj `.env.example` do `.env` i uzupełnij `DATABASE_URL` oraz `BETTER_AUTH_SECRET`.
3. Zainstaluj zależności i utwórz tabele:
   ```powershell
   cd web
   npm install
   npm run migrate
   ```
4. Uruchom: `npm run dev` i otwórz http://localhost:3000
5. Załóż konto, na stronie **Konto** utwórz klucz API i wyślij dane z lokalnego raportu:
   ```powershell
   node scripts/import-raport.mjs --url http://localhost:3000 --key cw_... ..\report\raport.html
   ```

`npm run migrate` można uruchamiać wielokrotnie: dodaje tylko brakujące tabele i kolumny.
`npm run migrate -- --sql` wypisuje SQL bez zmieniania bazy.

## Logowanie przez Google i GitHub

Przycisk danego dostawcy pojawia się, gdy w `.env` są oba klucze.

- **Google**: Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web).
  Authorized redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google`
- **GitHub**: Settings → Developer settings → OAuth Apps → New.
  Authorization callback URL: `<BETTER_AUTH_URL>/api/auth/callback/github`

Lokalnie `BETTER_AUTH_URL` to `http://localhost:3000`; na produkcji adres strony.
Do każdego środowiska najlepiej utworzyć osobną aplikację OAuth.
Konta z tym samym, zweryfikowanym adresem e-mail są łączone, więc ta sama osoba może
się logować na kilka sposobów.

## Wysyłka e-maili (SMTP)

Strona wysyła dwa rodzaje wiadomości: 6-cyfrowy kod potwierdzający adres (po rejestracji formularz
przesuwa się na pole do wpisania kodu; to samo w zakładce Konto) oraz link do ustawienia nowego hasła
(„Nie pamiętasz hasła?” przy logowaniu). Kod działa 10 minut, 3 próby. Język wiadomości jest
taki, jak język strony u osoby, która ją wywołała.

Ustawienia serwera pocztowego są na razie w bazie danych, w tabeli `cw_smtp` (jeden wiersz, `id = 1`).
Tabela tworzy się sama; ustawienia wpisz np. w phpMyAdmin:

```sql
INSERT INTO cw_smtp (id, host, port, secure, username, password, from_address, from_name)
VALUES (1, 'mail.twojadomena.pl', 465, 1, 'no-reply@twojadomena.pl', 'HASLO',
        'no-reply@twojadomena.pl', 'howmuchwaterdidaiused')
ON DUPLICATE KEY UPDATE host = VALUES(host), port = VALUES(port), secure = VALUES(secure),
  username = VALUES(username), password = VALUES(password),
  from_address = VALUES(from_address), from_name = VALUES(from_name);
```

- `secure = 1` dla portu 465 (SSL), `secure = 0` dla 587 (STARTTLS).
- `enabled = 0` wyłącza wysyłkę bez kasowania ustawień.
- Zmiany działają po najwyżej minucie, bez restartu aplikacji.
- Bez wiersza (albo z `enabled = 0`) linki trafiają do logu serwera (`[mail] SMTP is not set …`),
  co wystarcza do testów lokalnych.
- Hasło SMTP leży w tabeli jawnym tekstem: daj do niej dostęp tylko aplikacji.

Potwierdzenie adresu nie jest wymagane do logowania; niepotwierdzony adres widać w zakładce Konto
z przyciskiem do ponownego wysłania linku.

## Wdrożenie na hosting z cPanelem

Hosting musi mieć w cPanelu **Setup Node.js App** (Node.js 20.12 lub nowszy).
Bez tego Next.js z logowaniem i API nie zadziała na zwykłym hostingu PHP.

1. Lokalnie zbuduj aplikację (na hostingu zwykle brakuje pamięci na build):
   ```powershell
   cd web
   npm ci
   npm run build
   ```
2. Wgraj na serwer (np. do `~/woda-app`) zawartość folderu `web` **bez** `node_modules`
   i `.env`: `.next/`, `public/`, `templates/`, `agent-dist/`, `src/lib/`, `scripts/`, `db/`,
   `server.js`, `next.config.mjs`, `package.json`, `package-lock.json`.
3. cPanel → Setup Node.js App → Create Application:
   - Node.js version: 20 lub nowsza
   - Application mode: Production
   - Application root: `woda-app`
   - Application URL: domena / subdomena
   - Application startup file: `server.js`
   - Environment variables: te same co w `.env.example`
     (`BETTER_AUTH_URL` = adres strony z `https://`)
4. **Run NPM Install**, a następnie raz utwórz tabele: w terminalu cPanelu
   (polecenie aktywujące środowisko widać na górze strony aplikacji)
   `npm run migrate`, albo w „Run JS script” wybierz `migrate`.
5. **Restart** aplikacji. Przy kolejnych wdrożeniach: wgraj nowy `.next/`,
   uruchom `npm run migrate`, zrestartuj.

## Struktura

```
web/
├── start-local.ps1 / .cmd    # uruchamia wszystko lokalnie
├── server.js                  # plik startowy dla Passengera (cPanel)
├── db/schema.sql              # tabele aplikacji (cw_turn)
├── scripts/
│   ├── migrate.mjs            # tworzy/aktualizuje tabele (Better Auth + schema.sql)
│   ├── import-raport.mjs      # wysyła dane z lokalnego raport.html (tymczasowo zamiast agenta)
│   ├── setup-local.mjs        # lokalnie: baza + tabele + konto demo
│   ├── copy-shared.mjs        # kopiuje szablon raportu i paczkę agenta z repozytorium
│   └── lib/raport-data.mjs    # odczyt danych z raport.html (bez treści promptów)
└── src/
    ├── lib/
    │   ├── auth-options.mjs   # konfiguracja Better Auth (wspólna dla aplikacji i migracji)
    │   ├── auth.ts            # instancja Better Auth + getSession()
    │   ├── db.mjs             # pula połączeń MySQL
    │   ├── agent-key.ts       # klucz agenta (jeden na konto, zaszyfrowany)
    │   ├── agent-script.ts    # agent w jednym pliku
    │   └── turns.ts           # walidacja i zapis metryk
    ├── components/            # AppShell + SideMenu (menu po zalogowaniu)
    └── app/
        ├── (auth)/            # login, register, forgot-password, reset-password
        ├── (report)/          # /dashboard, /days, /prompts: wspólna ramka z raportem
        ├── report/view/       # HTML raportu z danymi użytkownika (zawartość ramki)
        ├── agent/             # instalacja agenta
        ├── api/agent/         # instalator, pliki agenta, agent w jednym pliku, nowy klucz
        ├── account/           # dane konta, potwierdzenie e-maila, usuwanie konta
        ├── about/, privacy/   # strony publiczne
        └── api/ingest, api/auth
```

## Do zrobienia później

- Ustawienia SMTP w panelu administratora (teraz tylko w bazie, tabela `cw_smtp`)
- Podpis aplikacji (Apple Developer ID, Authenticode dla `.exe`) i kolejne źródła (Codex CLI, Gemini CLI, Cursor, Copilot)
- Wspólny przelicznik wody liczony na serwerze (teraz wartość `h2o` przychodzi z komputera)
- Rankingi i grupy
