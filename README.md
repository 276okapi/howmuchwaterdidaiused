# howmuchwaterdidaiused

Ile wody zużyła Twoja praca z AI? Projekt liczy statystyki pracy z Claude Code z lokalnych
transkryptów (`~/.claude/projects`): prompty, czas pracy agenta, koszt według cen API i szacowaną
ilość wody. Pokazuje je w interaktywnym raporcie na stronie.

Strona: https://howmuchwaterdidaiused.sikorajakub.pl

Wszystkie wskaźniki są liczone deterministycznie, regułami w kodzie: nic nie wywołuje modelu
językowego. Woda to szacunek z jawnego przelicznika (`report/woda.json`), nie pomiar.

## Jak to działa

```
 komputer użytkownika                                serwer
┌────────────────────────────┐                      ┌─────────────────────────────────┐
│ ~/.claude/projects/*.jsonl │                      │ web/ (Next.js + MySQL/MariaDB)  │
│             │              │  POST /api/ingest    │ ├─ konto, klucz agenta          │
│             ▼              │  (klucz agenta)      │ ├─ raport: Pulpit/Dni/Prompty   │
│ agent: liczy, anonimizuje  ├─────────────────────►│ └─ pobieranie agentów           │
└────────────────────────────┘                      └─────────────────────────────────┘
```

Agent (na stronie nazywany „Webhook”) działa w tle i wysyła tylko liczby. Treść promptów i nazwy
projektów wysyła jedynie za zgodą użytkownika (szczegóły w „Prywatność” niżej).

## Części projektu

| Część | Folder | Opis |
|---|---|---|
| Strona | [`web/`](web/) | Logowanie, raport, klucz agenta, pobieranie instalatorów. [web/README.md](web/README.md) |
| Instalator dla Windows | [`agent/windows/`](agent/windows/) | `howmuchwaterdidaiused-setup.exe` (C#, okienko) + `sync.ps1` i `register-task.ps1`; liczy przez `report/build-report.ps1` |
| Agent dla macOS / Linux | [`agent/unix/`](agent/unix/) | `howmuchwaterdidaiused.py`, jeden plik, Python 3.8+ bez zewnętrznych bibliotek; liczy to samo co wersja Windows |
| Aplikacja dla macOS / Linux | [`agent/desktop/`](agent/desktop/) | Electron: paruje komputer z kontem i instaluje agenta w Pythonie. [agent/desktop/README.md](agent/desktop/README.md) |
| Rozszerzenie VS Code | [`vscode/`](vscode/) | Licznik wody w pasku stanu i drabina zbiorników z `/bucket` w panelu. Liczy lokalnie tymi samymi regułami co agent, niczego nie wysyła. [vscode/README.md](vscode/README.md) |
| Lokalny raport | [`report/`](report/) | Raport HTML + CSV bez serwera (Windows, PowerShell) i reguły liczenia wspólne dla wszystkich agentów. [report/README.md](report/README.md) |
| Dokumentacja | [`docs/`](docs/) | [WHATNEXT.md](docs/WHATNEXT.md): architektura i założenia |

## Struktura repozytorium

```
report/              lokalny raport + wspólne reguły liczenia
  build-report.ps1     liczenie z transkryptów (też silnik agenta na Windows)
  report-template.html szablon raportu (lokalnie i na stronie, /report/view)
  reguly.json          reguły wykrywania poprawek
  woda.json            przelicznik tokenów na litry
  ceny.json            historia cen modeli
agent/
  VERSION              wersja wszystkiego, co trafia do wydania
  set-version.mjs      wpisuje / sprawdza wersję we wszystkich plikach
  windows/             instalator .exe (setup/Setup.cs) + skrypty agenta
  unix/                agent w Pythonie + testy
  desktop/             aplikacja Electron
vscode/              rozszerzenie VS Code (licznik wody, drabina zbiorników)
web/                 strona (Next.js); scripts/copy-shared.mjs kopiuje tu report/ i agent/ przed buildem
deploy/              Docker (docker-compose.dev.yml, docker-compose.local.yml, Dockerfile)
docs/                dokumenty projektowe
system-design/       analizy i projekty (np. vscode-plugin.md)
.github/workflows/   CI (ci.yml) i budowanie aplikacji + wydania (desktop-app.yml)
```

## Uruchomienie lokalnie

**Strona** (szczegóły, baza danych, OAuth, SMTP, wdrożenie: [web/README.md](web/README.md)):

```powershell
cd web
.\start-local.ps1          # Windows: pyta o bazę, tworzy tabele i konto demo, uruchamia stronę
```

macOS / Linux: `cd web && npm install`, uzupełnij `.env` (wzór: `.env.example`), `node scripts/setup-local.mjs`, `npm run dev`.

**Docker** (bez instalowania Node.js i bazy; potrzebny Docker z Compose v2). Pliki w `deploy/`:

| Plik | Do czego | Adres |
|---|---|---|
| `docker-compose.dev.yml` | programowanie: MariaDB + `next dev` z przeładowaniem na żywo, repozytorium zamontowane, konto demo | http://localhost:3000 |
| `docker-compose.local.yml` | test wersji produkcyjnej przed wdrożeniem: `next build` + `node server.js`, jak na serwerze | http://localhost:3001 |

```bash
docker compose -f deploy/docker-compose.dev.yml up              # programowanie
docker compose -f deploy/docker-compose.local.yml up --build    # wersja produkcyjna lokalnie
docker compose -f deploy/docker-compose.dev.yml down -v         # zatrzymaj i usuń bazę
```

Obie wersje mogą działać naraz (inne porty, osobne bazy). Ustawienia (`WEB_PORT`, `AGENT_RELEASES_TOKEN`
itp.) w `deploy/.env`, który nie trafia do gita. Wersje jak na serwerze: Node.js 22, MariaDB 10.11.

**Lokalny raport** (bez serwera): `powershell -NoProfile -ExecutionPolicy Bypass -File .\report\build-report.ps1`,
potem `report\raport.html`. Opis: [report/README.md](report/README.md).

**Testy:**

```bash
python3 agent/unix/tests/test_agent.py && python3 agent/unix/tests/test_schedule.py
(cd agent/desktop && npm ci && npm test)
(cd web && npm ci && npm run typecheck)
node agent/set-version.mjs --check
```

Wymagania: Node.js 20.12+, Python 3.8+, MySQL / MariaDB (strona), Windows PowerShell 5.1 (agent i raport na Windows),
Mono (`mono-devel`) albo Windows do zbudowania instalatora `.exe`.

## CI

| Workflow | Kiedy | Co robi |
|---|---|---|
| `ci.yml` | każdy push i PR | zgodność wersji, typecheck + build strony, składnia `.ps1` i `report/*.json`, testy agenta (Python 3.8 i 3.12), testy aplikacji desktopowej |
| `desktop-app.yml` | push zmieniający agentów / aplikację / reguły, tag `v*` | build `.dmg`, `.AppImage`, `.deb` i `.exe` (ze sprawdzeniem API .NET); dla tagu GitHub Release |

## Wydania (GitHub Releases)

Aplikacja na macOS / Linux, instalator dla Windows i agenci mają jedną wersję: `agent/VERSION` (teraz `1.0.0`).
Skrypt wpisuje ją we wszystkie pliki (aplikacja, `sync.ps1`, `Setup.cs`, agent w Pythonie, strona),
a CI sprawdza, czy się zgadzają.

```bash
node agent/set-version.mjs 1.1.0                  # wpisuje wersję wszędzie
bash agent/windows/setup/build-mono.sh            # przebuduj instalator (albo build.cmd na Windows)
git commit -am "release: v1.1.0"                  # przez PR do deploy
git tag v1.1.0 && git push origin v1.1.0          # tag na commicie z deploy
```

Tag `v*` uruchamia `desktop-app.yml`: build `.dmg`, `.AppImage`, `.deb` i `.exe`, potem GitHub Release
z tymi plikami, oznaczone jako „latest”. Tag niezgodny z `agent/VERSION` zatrzymuje wydanie.
Tag z myślnikiem (`v1.1.0-rc.1`) daje pre-release, który nie jest „latest”. Każdy build (z tagiem
i bez) trafia od razu na serwer VH do `~/installers-builds/<gałąź>-<commit>/` (5 ostatnich), nie do
artefaktów GitHuba: nie zajmuje limitu miejsca Actions. Opis: [deploy/README.md](deploy/README.md).

Pliki w wydaniu (nazwy według konwencji każdego formatu, zawsze z wersją):

| Plik | System |
|---|---|
| `howmuchwaterdidaiused-1.0.0-macos-arm64.dmg` | macOS, Apple Silicon |
| `howmuchwaterdidaiused-1.0.0-macos-x64.dmg` | macOS, Intel |
| `howmuchwaterdidaiused-1.0.0-linux-x86_64.AppImage` | Linux, każda dystrybucja (konwencja AppImage: `nazwa-wersja-arch`) |
| `howmuchwaterdidaiused_1.0.0_amd64.deb` | Debian, Ubuntu (konwencja Debiana: `pakiet_wersja_arch`) |
| `howmuchwaterdidaiused-1.0.0-windows-setup.exe` | Windows (bez klucza konta; wersja z kluczem: strona) |
| `SHA256SUMS` | sumy kontrolne: `sha256sum -c SHA256SUMS --ignore-missing` |

Pliki nie są pakowane w `.tgz` / `.zip`: `.dmg`, `.AppImage` i `.deb` same są formatami dystrybucji
(`.deb` instaluje się przez `apt install ./plik.deb`, AppImage uruchamia bezpośrednio).

Strona linkuje do wydania swojej wersji: `…/releases/download/v<AGENT_VERSION>/<plik>`. Dlatego najpierw
tag i gotowe wydanie, potem wdrożenie strony z nową wersją. `AGENT_APP_URL` w `web/.env` zmienia to
źródło.

**Prywatny fork:** repozytorium jest publiczne, więc strona linkuje do Releases bezpośrednio. W prywatnej kopii bezpośrednie linki do Releases nie działają dla użytkowników bez dostępu. Wtedy
ustaw w `web/.env` na serwerze `AGENT_RELEASES_TOKEN`: token „fine-grained” tylko do tego repozytorium,
z uprawnieniem *Contents: Read-only* (instrukcja w `web/.env.example`). Strona pyta wtedy GitHub API
o wydanie swojej wersji i odsyła użytkownika na jednorazowy, ważny kilka minut link do pliku. Token nie trafia
do przeglądarki, a pliki nie przechodzą przez serwer. Po restarcie aplikacji pobieranie działa od razu.
Token ma datę ważności: odnów go przed jej upływem, inaczej pobieranie aplikacji zwróci błąd 502.

## Prywatność

- Agent zawsze wysyła liczby: tokeny, czasy, koszt, wodę, model.
- Treść promptów i nazwy projektów wysyła tylko za zgodą wyrażoną przy instalacji. Bez zgody usuwa treść
  i zamienia nazwy na „projekt 1”, „projekt 2”… **na komputerze użytkownika**, przed wysłaniem.
- Treść widzi tylko jej właściciel w swoim raporcie.
- Lokalny `raport.html` i `prompty.csv` zawierają fragmenty promptów, dlatego są w `.gitignore`.

## Licencja

[GNU AGPL-3.0](LICENSE) (lub nowsza). Możesz używać, zmieniać i rozpowszechniać kod; jeśli udostępniasz
zmienioną wersję strony innym przez sieć, udostępnij im też jej kod źródłowy. Zasady współpracy:
[CONTRIBUTING.md](CONTRIBUTING.md), zgłaszanie luk bezpieczeństwa: [SECURITY.md](SECURITY.md).
