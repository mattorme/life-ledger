# Running Life Ledger

Everything runs locally. Nothing is deployed, and no cloud account is required
to use it.

## Prerequisites

| Need | Why | Check |
|---|---|---|
| Node 20+ | The app and tooling | `node --version` |
| Docker Desktop, running | Local Supabase runs in containers | `docker info` |
| Xcode (macOS) | Only for the iOS simulator | `xcode-select -p` |

## First run

```bash
npm install
cp .env.example .env
npm run db:start
```

`npm run db:start` prints an `ANON_KEY`. Put it in `.env` along with the API URL:

```
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54341
EXPO_PUBLIC_SUPABASE_ANON_KEY=<the ANON_KEY it printed>
```

Then load 18 months of sample history so the analytics have something to work on:

```bash
SUPABASE_SERVICE_ROLE_KEY=<the SERVICE_ROLE_KEY it printed> npm run db:seed
```

Start the app:

```bash
npm run web
```

Sign in with **demo@lifeledger.dev** / **demo-password-1234**.

To start with an empty ledger instead, skip the seed step and create your own
account on the sign-up screen. Every screen has a designed empty state.

## Every run after that

```bash
npm run db:start   # only if Docker was restarted
npm run web
```

## On a phone or simulator

```bash
npx expo start
```

Press `i` for the iOS simulator, or scan the QR code with **Expo Go** on a real
device. On a real device, change `EXPO_PUBLIC_SUPABASE_URL` in `.env` from
`127.0.0.1` to your Mac's LAN IP — the phone cannot reach your laptop's
loopback address.

## Optional pieces

### The Ask screen (AI analyst)

Needs an Anthropic API key. Without one it says so plainly rather than failing
oddly.

```bash
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npm run functions
```

To check the tool layer without spending a token, call the function with
`{"dry_run": true}` — it exercises every accessor and returns the evidence.

### Cross-domain correlations

The correlation matrix runs as a scheduled job rather than on demand. To run it
now:

```bash
npm run functions          # in one terminal
SUPABASE_SERVICE_ROLE_KEY=<key> npm run correlate
```

The Insights screen reads the cache this writes. Without it, that screen still
shows trends and changes — only the correlation list will be empty.

## Useful commands

| Command | Does |
|---|---|
| `npm run verify` | Typecheck, lint, tests, dependency check, edge-copy check |
| `npm run test:db` | 32 pgTAP tests, including the RLS proofs |
| `npm run db:reset` | Rebuild the database from migrations (destroys local data) |
| `npm run db:types` | Regenerate `src/types/database.ts` after a migration |
| `npm run db:stop` | Stop the containers |

## Ports

This project uses **54341–54349** rather than Supabase's defaults, so it does
not collide with another local Supabase project. Studio is at
<http://127.0.0.1:54343>.

## Going beyond local

The schema is portable. To use a hosted Supabase project:

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
```

Then point `.env` at the hosted URL and anon key. The anon key is safe to ship
in the client **only because RLS is correct** — `npm run test:db` is what proves
that, and it should pass against the hosted database too.
