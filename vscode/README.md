# vscode: rozszerzenie VS Code

Licznik wody na żywo tam, gdzie pracujesz z Claude Code:

- **pasek stanu**: `💧 1,24 l` (dzisiaj, ten projekt albo cała historia), w podpowiedzi porównanie
  („= 4,96 × szklanka”) i następny zbiornik z drabiny;
- **panel „Drabina”** (ikona kropli na pasku aktywności): ta sama drabina zbiorników i scena 3D co
  `/bucket` na stronie, zasilana lokalnymi liczbami;
- **powiadomienie**, gdy woda z całej historii napełni kolejny zbiornik.

Rozszerzenie **niczego nie wysyła**. Czyta transkrypty z `~/.claude/projects` (albo
`$CLAUDE_CONFIG_DIR/projects`) i liczy wodę tymi samymi regułami co agent
(`agent/unix/howmuchwaterdidaiused.py`) i przelicznikiem z `report/woda.json`. Komenda
„Wyślij dane na konto teraz” uruchamia zainstalowanego agenta. Jeśli agenta nie ma, otwiera stronę `/agent`.

## Uruchomienie

```sh
cd vscode
npm install
npm run build      # typecheck + out/extension.js, out/webview.js, out/cli.js
```

W VS Code otwórz folder `vscode/` i naciśnij **F5** (Extension Development Host).

Paczka do instalacji: `npm run package`, potem *Extensions → … → Install from VSIX*.

## Jak to działa

| Plik | Co robi |
|---|---|
| `src/usage/reader.ts` | Przyrostowy odczyt JSONL (offset bajtowy na plik), port części `to_event` / `water_of` z agenta |
| `src/usage/store.ts` | Stan czytnika w `globalStorage/state.json` (offsety, sumy dzienne i per katalog) |
| `src/extension.ts` | Watcher plików + zapasowe odpytywanie co 30 s, komendy, powiadomienia |
| `src/statusBar.ts` | Licznik i podpowiedź |
| `src/ladderView.ts`, `webview/` | Panel: bundluje `web/src/app/bucket/WaterLadder.tsx` bez kopiowania |
| `src/agent.ts` | Wykrywa agenta (Linux: `~/.local/share/howmuchwaterdidaiused/`, Windows: `%LOCALAPPDATA%\howmuchwaterdidaiused\`) |
| `scripts/copy-shared.mjs` | Kopiuje `report/woda.json` do `media/` (paczka `.vsix` zawiera tylko `vscode/`) |
| `scripts/check-parity.mjs` | Porównuje litry rozszerzenia z `compute()` agenta |

Woda jest przypisana do **lokalnego dnia promptu**, tak jak na `/bucket`. Odpowiedzi subagentów
liczą się do promptu, który je uruchomił. Każda wiadomość API jest liczona raz.

## Zgodność z agentem

Zmieniasz liczenie w agencie albo w `report/`? Zmień też `src/usage/reader.ts` i uruchom:

```sh
npm run parity     # różnica sumy musi być < 0,1 %
```

Skrypt uruchamia `compute()` agenta na tymczasowym folderze (bez pobierania cennika i bez
dotykania prawdziwego cache) i porównuje sumy, także dzień po dniu.

## Ustawienia

| Klucz | Domyślnie | Znaczenie |
|---|---|---|
| `howmuchwater.statusBar.value` | `today` | `today`, `project`, `total` albo `hidden` |
| `howmuchwater.notifyUnlock` | `true` | Powiadomienie o odblokowanym zbiorniku |
| `howmuchwater.language` | `auto` | `auto` (język VS Code), `pl`, `en` |
| `howmuchwater.server` | puste | Adres strony. Puste = adres z zainstalowanego agenta |

Drabina pochodzi z `web/src/app/bucket/`, więc zmiany tam trafiają do panelu przy następnym `npm run build`.
