1. [x] Zbadać i naprawić biały ekran na `/days/` (`ReportFrame.tsx` zmieniał hash na `about:blank` przed załadowaniem `/report/view`, przerywając pobieranie iframe; dodana blokada do `onLoad` i normalizacja ścieżek z `/`)
2. dodac statystyki dla usera w dniach, pulpicie rankingu jakich agentow jak czesto uzywa overall / danego dnia, Dodac z ikonkmai danego agenta by ladnie to wygladalo
3. dodac do grup by bylo info o najczesciej uzywanym agencie overall i o ilosci godzin dzialania agenta pod rzad
4. [x] Patch Windows Harmonogramu zadań: uruchamianie `sync.ps1` przez `wscript.exe` + `sync-hidden.vbs`, żeby nie migało okno PowerShell/CMD (`agent/windows/register-task.ps1`)
5. [x] Pomijanie zapytań HTTP przy braku lokalnych zmian (pre-check metadanych źródeł + SHA-256 ładunku w `sync.ps1` i `howmuchwaterdidaiused.py`)
6. [x] Ochrona przed duplikatami i zbędną wysyłką po reinstalacji / na serwerze (deterministyczne nazwy projektów `projekt-<hash>`, uzgadnianie dziennych skrótów przez `GET /api/ingest/state`, pomijanie niezmienionych wierszy w `upsertTurns`)


po wykonaniu wszystkich elementow usun plik przed mergem do develop
