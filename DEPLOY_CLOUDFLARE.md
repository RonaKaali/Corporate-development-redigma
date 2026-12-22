# Deploy Dashboard Corporate Development

> **Status 22 Des 2026:** sudah live di https://corporate-development-redigma.redigma-cd.workers.dev —
> schema `bdpm` sudah dibuat di Supabase kantor, Workers Builds sudah tersambung ke repo ini
> (push ke `main` = deploy otomatis). Langkah di bawah hanya untuk referensi / setup ulang.

Database: **Supabase kantor** (`ktcaomyimlntsiipsxik`, sama dengan Redigma Super App), schema `bdpm`.
Hosting: **Cloudflare Workers** (lewat OpenNext), otomatis build tiap push ke `main`.
Login: akun Super App (email + password) yang sudah didaftarkan sebagai anggota tim.

## 1. Supabase kantor (sekali saja)

1. Supabase Dashboard → project `ktcaomyimlntsiipsxik` → **SQL Editor** → New query →
   tempel seluruh isi `supabase/setup/01_schema_bdpm.sql` → **Run**.
   Hanya membuat schema baru `bdpm` & `bdpm_private`; schema lain tidak disentuh. Aman dijalankan ulang.
2. **Settings → API (Data API) → Exposed schemas** → *tambahkan* `bdpm` → Save.
   Jangan hapus schema lain yang sudah ada di daftar (dipakai Super App).
3. Buka `supabase/setup/02_daftar_member.sql`, ganti email contoh dengan email akun Super App
   tiap anggota + perannya (`bd`, `pm`, `atasan`) → jalankan di SQL Editor.
   Hasilnya tampil di bawah (nama, email, peran).
4. Catat **Publishable key** di Settings → API Keys (awal `sb_publishable_...`, atau anon key lama).
   Jangan pernah memakai `service_role` / `sb_secret_` — aplikasi menolaknya.

## 2. Cloudflare (sekali saja)

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository** →
   pilih GitHub `RonaKaali/Corporate-development-redigma`, branch `main`.
2. Isian build:
   - Build command: `pnpm run cf:build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
   - Root directory: `/` (kosong)
3. **Variables (Build variables & runtime)** — isi keduanya, nilainya sama:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://ktcaomyimlntsiipsxik.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = publishable key dari langkah 1.4
   - **Jangan** isi `NEXT_PUBLIC_BDPM_DEMO` di Cloudflare (itu hanya untuk demo lokal).
4. Deploy. Alamat web: `https://corporate-development-redigma.<subdomain-akun>.workers.dev`
   (terlihat di halaman Worker). Domain sendiri (mis. `cd.redigma.id`) bisa ditambah di
   Worker → Settings → Domains & Routes.

Setelah itu setiap `git push` ke `main` otomatis build & deploy ulang.

## Perintah lokal

```bash
pnpm install
pnpm dev            # pengembangan (bisa mode demo: NEXT_PUBLIC_BDPM_DEMO=1 di .env.local)
pnpm cf:preview     # coba versi Cloudflare (workerd) di laptop
pnpm cf:deploy      # deploy manual (butuh `npx wrangler login` ke akun Cloudflare)
```

## Catatan teknis

- `middleware.ts` (bukan `proxy.ts`) karena adapter OpenNext Cloudflare belum mendukung `proxy.ts` Node runtime.
- Next.js 16.5.3 (minimal yang didukung `@opennextjs/cloudflare` 1.21).
- Migrasi ada di `supabase/migrations/` (urut); `supabase/setup/01_schema_bdpm.sql` = gabungan keduanya untuk SQL Editor.
