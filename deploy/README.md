# Wdrożenie (gałąź `deploy`)

Dwa skrypty, zależnie od serwera:
- **hosting z cPanelem i Node.js Selector (CloudLinux)**, bez dostępu root: `bash deploy/cpanel.sh`
- **własny serwer Ubuntu (VPS) z root:** `sudo bash deploy/install.sh` (opis niżej)

## Hosting z cPanelem (np. howmuchwaterdidaiused.sikorajakub.pl)

1. Domena (albo subdomena) musi już być dodana w cPanelu.
2. W terminalu (cPanel → Terminal albo SSH), w katalogu domowym, **nie** w katalogu domeny:
   ```bash
   cd ~
   git clone -b deploy https://github.com/276okapi/howmuchwaterdidaiused.git
   cd howmuchwaterdidaiused
   bash deploy/cpanel.sh --domain howmuchwaterdidaiused.sikorajakub.pl
   ```
   Katalog domeny (np. `~/howmuchwaterdidaiused.sikorajakub.pl`) jest publiczny: nie klonuj tam repozytorium,
   bo plik `web/.env` z hasłami dałoby się pobrać. Skrypt odmówi pracy w takim miejscu.

Skrypt sam:
- zakłada bazę i użytkownika `<użytkownik cPanel>_hmw` z losowym hasłem (uapi),
- tworzy aplikację Node.js 22 (Setup Node.js App) na tej domenie: katalog `~/howmuchwaterdidaiused/web`, plik `server.js`,
- zapisuje `web/.env` (adres strony, baza, losowy sekret),
- instaluje zależności, buduje aplikację, zakłada tabele i restartuje aplikację.

Aktualizacje idą automatycznie z GitHub Actions (niżej). Ręcznie, z przerwą na czas budowania:
`cd ~/howmuchwaterdidaiused && git pull && bash deploy/cpanel.sh` (domena jest zapamiętana w `.env`).

## Wydania: gałąź `deploy` → produkcja (GitHub Actions)

`develop` służy do integracji: po scaleniu PR-a działa tylko CI, nic nie trafia na produkcję.

1. **Wydanie:** pull request `develop` → `deploy` i scalenie.
2. CI sprawdza `deploy`, potem workflow **Deploy (cPanel)** czeka na zatwierdzenie (środowisko `production`).
3. Po zatwierdzeniu łączy się z serwerem przez SSH i uruchamia `deploy/cpanel-release.sh`:
   - buduje nową wersję w drugiej kopii repozytorium (`~/howmuchwaterdidaiused-build`), a strona przez ten czas
     działa na starej; jeśli budowanie albo migracja się nie uda, strona zostaje bez zmian,
   - podmienia build (`web/.next`, poprzedni zostaje jako `web/.next-prev`) i restartuje aplikację,
   - czeka (do ok. minuty), aż `GET /api/health` odpowie identyfikatorem nowego wydania; jeśli nie,
     przywraca poprzedni commit i build, restartuje i kończy się błędem.
4. Nieudane wdrożenie zakłada issue z etykietą `deploy-failed` (z linkiem do logu); kolejne udane je zamyka.

**Wycofanie ręczne:** Actions → Deploy (cPanel) → Run workflow, w polu `ref` starszy commit albo tag.

`GET /api/health` zwraca `{"ok":true,"release":"<commit>-<czas>","db":true}`: działa poza ochroną przed botami
(ścieżki `/api/`), więc nadaje się też do zewnętrznego monitoringu.

### Jednorazowa konfiguracja w GitHub

- **Settings → Environments → New environment** `production` → *Required reviewers*: kto zatwierdza wydania.
  Bez tego środowisko powstanie samo przy pierwszym wdrożeniu, ale bez zatwierdzania.
- **Settings → Secrets and variables → Actions:** sekrety `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY`
  (opcjonalnie `DEPLOY_PORT`), zmienna `DEPLOY_DIR`, jeśli kopia strony nie leży w `~/howmuchwaterdidaiused`.
- Warto też włączyć ochronę gałęzi `deploy` (Settings → Branches): scalanie tylko przez PR z zielonym CI.

Na serwerze nic nie trzeba przygotowywać: kopia do budowania (`<DEPLOY_DIR>-build`, git worktree kopii strony)
powstaje przy pierwszym wdrożeniu. Zajmuje dodatkowe miejsce na dysku: drugi build i pamięć podręczną budowania.

### Instalki z folderu na serwerze

Instalki (aplikacja na macOS / Linux i instalator Windows) leżą w `~/installers`, poza repozytorium,
więc wdrożenia ich nie ruszają. `deploy/cpanel.sh` i `deploy/cpanel-release.sh` same zakładają ten folder
i wpisują do `web/.env` `AGENT_INSTALLERS_DIR=~/installers` (jeśli go tam nie ma).

Wypełnia go GitHub Actions (`.github/workflows/desktop-app.yml`, skrypt `.github/scripts/server.sh`):
- **każdy build** (push zmieniający aplikację lub agenta, na dowolnej gałęzi, i tag) wysyła pliki przez SSH
  do `~/installers-builds/<gałąź>-<commit>/`. Zostaje 5 ostatnich buildów (ok. 400 MB każdy: pilnuj miejsca
  na hostingu). Zamiast artefaktów GitHuba, więc bez limitu miejsca Actions. Wersje testowe są tam do
  pobrania przez Menedżer plików albo scp.
- **publikacja** (zadanie `publish-installers`: push na `deploy` albo tag `v<wersja>` bez `-rc`, po zatwierdzeniu
  w środowisku `production`) kopiuje ten build na serwerze do `~/installers`, skąd pobiera go strona.
- **GitHub Release** (tag) bierze pliki z tego samego folderu na serwerze.

Wszystko tymi samymi sekretami co wdrożenie (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY`, `DEPLOY_PORT`).
Inne foldery: zmienne Actions `BUILDS_DIR` i `INSTALLERS_DIR` (ta druga z tą samą ścieżką w
`AGENT_INSTALLERS_DIR`).

Ręcznie też można (Menedżer plików, scp). Nazwy muszą mieć bieżącą wersję agenta, np.
`howmuchwaterdidaiused-1.1.0-macos-arm64.dmg`, `howmuchwaterdidaiused-1.1.0-linux-x86_64.AppImage`,
`howmuchwaterdidaiused_1.1.0_amd64.deb`, a Windows: `howmuchwaterdidaiused-setup.exe`. Plików, których nie
ma w folderze, strona szuka w GitHub Release; `AGENT_APP_URL=off` w `.env` = tylko folder.
Pliki starszych wersji zostają w folderze: usuwaj je ręcznie, gdy zajmują miejsce.

Jeśli budowanie skończy się błędem braku pamięci (limit hostingu), zbuduj aplikację na swoim komputerze
(`npm run build` w `web/`) i wgraj katalog `web/.next` na serwer, potem w panelu Setup Node.js App: Restart.

# Serwer Ubuntu z root (VPS)

Działa na czystym Ubuntu 22.04 lub 24.04 (VPS, min. 1 GB RAM; przy mniejszej pamięci skrypt sam doda swap).

## Pierwsza instalacja

1. Jeśli strona ma działać pod domeną, najpierw ustaw w DNS rekord **A** domeny na adres IP serwera.
2. Na serwerze:
   ```bash
   sudo apt install -y git
   git clone -b deploy https://github.com/276okapi/howmuchwaterdidaiused.git
   cd howmuchwaterdidaiused
   sudo bash deploy/install.sh
   ```
   Skrypt zapyta o domenę. Enter bez domeny = strona pod `http://IP-serwera:3000`.
   Bez pytań: `sudo bash deploy/install.sh --domain howmuchwaterdidaiused.com` albo `--yes`.

   Repozytorium jest prywatne? Do `git clone` użyj tokenu GitHub (Settings → Developer settings →
   Personal access tokens, uprawnienie Contents: read) jako hasła albo klucza SSH dodanego jako deploy key.

Skrypt sam:
- instaluje Node.js 22 i MariaDB (jeśli ich nie ma),
- zakłada bazę `howmuchwater` z losowym hasłem i plik `/opt/howmuchwaterdidaiused/web/.env` z losowym sekretem,
- kopiuje aplikację do `/opt/howmuchwaterdidaiused`, buduje ją i zakłada tabele,
- uruchamia ją jako usługę `howmuchwaterdidaiused` (startuje też po restarcie serwera),
- z domeną: stawia Caddy z darmowym certyfikatem HTTPS (Let's Encrypt),
- otwiera porty w zaporze ufw, jeśli jest włączona.

Na końcu wypisuje adres strony. Załóż konto przez Rejestrację i zainstaluj agenta w zakładce Agent.

## Aktualizacja

```bash
cd howmuchwaterdidaiused
git pull
sudo bash deploy/install.sh
```
Baza i `.env` zostają bez zmian. Nowe tabele i kolumny dochodzą same.

## Opcje

| Opcja | Znaczenie |
|---|---|
| `--domain example.com` | HTTPS pod tą domeną (Caddy) |
| `--port 3000` | port aplikacji (bez domeny: port strony) |
| `--db-url mysql://u:h@host:3306/baza` | istniejąca baza zamiast lokalnej MariaDB |
| `--dir /opt/howmuchwaterdidaiused` | katalog instalacji |
| `--yes` | bez pytań |

## Po instalacji

- **Logowanie przez Google / GitHub:** wpisz klucze w `/opt/howmuchwaterdidaiused/web/.env`
  (adresy zwrotne: `https://TWOJA-DOMENA/api/auth/callback/google` i `.../github`), potem
  `sudo systemctl restart howmuchwaterdidaiused`.
- **E-maile (reset hasła, potwierdzenie adresu):** wpisz serwer SMTP do tabeli `cw_smtp`:
  ```sql
  -- sudo mariadb howmuchwater
  INSERT INTO cw_smtp (id, host, port, secure, username, password, from_address, from_name)
  VALUES (1, 'smtp.twojadomena.pl', 465, 1, 'no-reply@twojadomena.pl', 'HASLO',
          'no-reply@twojadomena.pl', 'howmuchwaterdidaiused');
  ```
  Bez tego linki z e-maili są tylko w logach.
- **Logi:** `sudo journalctl -u howmuchwaterdidaiused -f`
- **Kopia bazy:** `sudo mariadb-dump howmuchwater > kopia.sql`
