# REDIGMA BD/PM Tracker

Standalone Next.js app (App Router, Tailwind, pnpm) for the REDIGMA BD/PM idea pipeline.

- Supabase project `jccxekakcysnuwfybdle` (shared with Super App v2), schema `bdpm` only.
- Auth: existing Supabase auth (email + password). The login page belongs to Frontend.
- Access: members of `bdpm.members` only. No dependency on any other schema (`ops.*` etc.).
- Server code uses the cookie session client (publishable key + RLS). Never the service_role key.

## Layout

| Path | Owner | What |
| --- | --- | --- |
| `supabase/migrations/` | Backend | `bdpm` schema, RLS, RPCs (`apply_transition`, `create_idea`), `monthly_cost` view |
| `supabase/tests/`, `scripts/test-bdpm.sh` | Backend | SQL tests on a scratch Postgres |
| `lib/bdpm/` | Backend | stage machine, types, validators, repository |
| `app/api/bdpm/` | Backend | route handlers (see `docs/api-contract.md`) |
| `lib/supabase/`, `lib/auth/`, `proxy.ts` | Backend | session client, API session guard, page auth guard |
| `app/` pages, components | Frontend | UI, `/login` |

## Develop

```bash
cp .env.example .env.local   # fill NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
pnpm install
pnpm dev
```

## Mode demo lokal (tanpa Supabase)

Untuk melihat dan menilai dashboard di komputer lokal (mis. Antigravity di
Windows) tanpa akses Supabase: mode ini memakai data contoh 7 proyek
Corporate Development, tersimpan hanya di localStorage browser, dan
ditandai banner "Mode demo lokal — data contoh, bukan data asli".
Mode asli (Supabase) tetap default dan tidak berubah.

Di terminal, dari folder repo ini:

```powershell
Copy-Item .env.example .env.local
# buka .env.local, set: NEXT_PUBLIC_BDPM_DEMO=1
pnpm install
pnpm dev
```

Lalu buka http://localhost:3000/bdpm (dasbor tracker proyek) dan
http://localhost:3000/bdpm/weekly (agenda weekly Kamis 12.00–13.00).
Di macOS/Linux perintah salinnya: `cp .env.example .env.local`.
Untuk kembali ke mode asli, kosongkan `NEXT_PUBLIC_BDPM_DEMO` di
`.env.local` dan isi publishable key Supabase seperti bagian Develop.
Jangan set `NEXT_PUBLIC_BDPM_DEMO=1` di production.

## Checks (same as CI)

```bash
pnpm typecheck
pnpm lint
pnpm test
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres pnpm test:sql   # scratch DB only
pnpm build
```

## Rules

- Migrations are applied as SQL by DevOps after approval (e.g. `psql -v ON_ERROR_STOP=1 -1 -f supabase/migrations/<file>.sql` on a preview/branch DB first, then live). Never `supabase db push` or `supabase config push` from this repo: the Supabase project is shared with Super App v2.
- Members are seeded after the migration with `supabase/ops/seed-member.sql` (`psql -v email=... -v name=... [-v roles=bd,pm,atasan]`). Then expose schema `bdpm` in the Dashboard (Data API settings) without removing existing schemas.
- `scripts/test-bdpm.sh` refuses any non-local `DATABASE_URL` (it drops `bdpm` and wipes the auth stub).
- Never commit secrets. `lib/supabase/env.ts` refuses `service_role` and `sb_secret_` keys.
