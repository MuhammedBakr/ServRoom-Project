# ServRoom Project

ServRoom UI automation (Playwright + TypeScript).

## Folders

| Folder | What is in it |
|---|---|
| `tests/staging/` | Tests that run on staging: `login`, `signup`, `services`, `units` |
| `tests/production/` | Tests that run on production, same four areas |
| `src/pages/` | Page objects: `auth`, `common`, `units`, `services`, `guest` |
| `src/flows/` | Multi-page steps shared by several tests |
| `src/utils/` | Helpers: random data, Gmail OTP, file text, reports |
| `src/fixtures/` | Playwright fixtures (`test`, `expect`) |
| `test-data/` | Settings and input data (`testData.json`, instructions, Servy questions) |
| `test-data/uploads/` | Files the tests upload |
| `test-data/state/` | Written by the tests: unit and sign-up counters, saved house manual instructions |
| `scripts/` | `npm run check:location`, `npm run run:current` |
| `docs/` | Lists of run commands |

The tests create real data (units, services, accounts) on the environment they run against.

## Run

```
npx playwright test tests/staging/login/Login.spec.ts --headed
npx playwright test tests/staging/units --headed
npx playwright test --list
```

All commands: `docs/TDH_Test_Commands.txt` and `docs/Test_Run_Commands.xlsx`.

## First-time setup

1. `npm install`
2. Copy `test-data/testData.example.json` to `test-data/testData.json` and fill in the logins.
3. For the sign-up tests, add `GMAIL_APP_PASSWORD=...` to a `.env` file.
