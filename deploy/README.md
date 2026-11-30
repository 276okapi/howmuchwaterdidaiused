# Wdrożenie na serwer Ubuntu (gałąź `deploy`)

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
