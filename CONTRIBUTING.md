# Contributing

Thanks for helping. / Dziękujemy za pomoc.

- **Branches:** work on a branch from `develop` and open the pull request into `develop`.
  `deploy` is production: it only receives release pull requests from `develop` (merge commit, not squash).
- **Before a pull request:** run the tests of the part you changed, the same ones CI runs
  (`.github/workflows/ci.yml`):
  - web: `cd web && npx tsc --noEmit && node --test 'tests/*.test.mjs'`; database tests:
    `node --import ./tests/db/ts-resolve.mjs --test 'tests/db/*.test.mjs'` with `TEST_DATABASE_URL` set
    (a MariaDB, e.g. `docker compose -f deploy/docker-compose.dev.yml up db`)
  - agent (macOS / Linux): `python agent/unix/tests/test_agent.py` (and the other `test_*.py` there)
  - desktop app: `cd agent/desktop && npm test`
- **Commits:** short, in English, conventional style (`feat(web): ...`, `fix(agent): ...`).
- **Never commit** personal data or secrets: `web/.env`, your own `raport.html` / `prompty.csv` / `cache/`
  (they contain the text of your prompts), tokens, keys. They are in `.gitignore`; check `git status` anyway.
- By contributing you agree that your contribution is licensed under the [AGPL-3.0](LICENSE) (or later).
