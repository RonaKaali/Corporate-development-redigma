# R&D Tracker: prototype r6 (mulai kosong)

Static click-through prototype. Dummy data only, saved in this browser's localStorage (key `rd-tracker-proto-r6`). No backend, no login.

First load is empty: 0 ideas, 0 projects, all arrow counts 0, Ide masuk 0. The 15 sample projects from r5 are loaded only when you click **Isi data contoh**. **Kosongkan data** returns to empty. Both buttons ask for confirmation (Isi data contoh only if data already exists).

The leftover r5 key (`rd-tracker-proto-r5`) is ignored and removed on first r6 init, so a browser that already ran r5 still starts empty.

Use the "Peran" switcher in the yellow banner to act as BD, PM, Atasan, Anggota, or "Semua peran".

Spec: `/workspace/redigma/bdpm-tracker/cut-r6-empty-20261202.md`. Flow and screens otherwise match r5 (see that README).

## Config (`lib/rd/config.ts`)

- `STORAGE_KEY = "rd-tracker-proto-r6"`
- `PREVIOUS_STORAGE_KEY = "rd-tracker-proto-r5"` (never read; dropped on first r6 init)
- Same flow constants as r5 (`PEMANTAUAN_STARTS_AT_LAST_PHASE`, etc.)

## Templates

Same Word files as r5: `public/templates/template-brainstorm-scqa.docx` and `template-identitas-proyek.docx`. Regenerate with `pnpm templates`.

## Run

    cd /workspace/redigma/bdpm-tracker/prototype-r6
    python3 -m http.server 3146
    # open http://127.0.0.1:3146/

## Build from source

    cd /workspace/redigma/bdpm-tracker/prototype-r6-src
    pnpm install --frozen-lockfile
    pnpm typecheck && pnpm lint && pnpm test && pnpm build

QA: `node qa-scripts/rd-r6-empty.mjs` (needs the build served on :3146 and /usr/bin/google-chrome).

Screenshots and logs: `/workspace/redigma/bdpm-tracker/prototype-r6-shots/`.
