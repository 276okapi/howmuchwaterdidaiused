# howmuchwaterdidaiused: aplikacja na macOS i Linux

Okno tak samo proste jak instalator `.exe` na Windows (PL / EN w prawym górnym rogu):

1. **Połącz z kontem**: aplikacja prosi stronę o kod (`POST /api/agent/pair`), pokazuje go i otwiera
   `/agent/connect?code=…`. Użytkownik loguje się i potwierdza kod, a aplikacja odbiera klucz agenta
   (raz, sekretem znanym tylko jej). Klucz jest w pęku kluczy systemu (`safeStorage`), a bez niego
   w pliku dostępnym tylko dla użytkownika.
2. **Opcje**: jak często wysyłać dane, treść promptów, nazwy projektów.
3. **Zainstaluj**: aplikacja pobiera ze strony najnowszego agenta w Pythonie (`agent/unix`) i reguły
   liczenia (gdy strona nie odpowiada: kopie dołączone do aplikacji), wpisuje w niego adres, klucz i opcje
   i uruchamia jego własne `--install --yes` (launchd / systemd --user / cron, bez uprawnień administratora).
4. Potem: ostatnie wysłanie, „Wyślij teraz”, „Zmień ustawienia”, „Odinstaluj agenta”, „Otwórz raport”.

Agent potrzebuje Pythona 3.8+. Na Macu bez niego aplikacja proponuje instalację narzędzi Apple
(`xcode-select --install`).

## Budowanie

GitHub Actions (`.github/workflows/desktop-app.yml`) buduje aplikację przy każdym pushu, który ją zmienia:
`.dmg` (arm64 i x64) na macOS i `.AppImage` + `.deb` na Linuksie, po testach. Pliki trafiają na serwer VH
do `~/installers-builds/<gałąź>-<commit>/` (5 ostatnich buildów; nie do artefaktów GitHuba). Tag `v<wersja>` (zgodny z `agent/VERSION`) publikuje je jako GitHub
Release (latest), skąd pobiera je strona; opis wydań: [../../README.md](../../README.md#wydania-github-releases).
Wersja aplikacji (`package.json`) jest ustawiana przez `node agent/set-version.mjs`, nie ręcznie.

Lokalnie, do prób:

```bash
cd agent/desktop
npm install
npm start            # uruchomienie z kodu
npm test             # testy lib/agent.js
npm run dist:mac     # na Macu: dist/howmuchwaterdidaiused-<wersja>-macos-arm64.dmg i -macos-x64.dmg
npm run dist:linux   # na Linuksie: dist/howmuchwaterdidaiused-<wersja>-linux-x86_64.AppImage i howmuchwaterdidaiused_<wersja>_amd64.deb
```

Domyślna strona: `https://howmuchwaterdidaiused.sikorajakub.pl` (`DEFAULT_SERVER` w `main.js`; w oknie
„zmień” pod przyciskiem Połącz).

Aplikacja nie jest podpisana: na macOS za pierwszym razem prawy przycisk → Otwórz → Otwórz.
