# Ringkasan Perubahan — Mode Demo Lokal + Objective Corporate Development

Tanggal: 18 Desember 2026
Basis: branch `fe/redigma-bdpm-tracker-rev1-d-pm` (kerjaan atasan, belum di-merge ke `main`)
Objective: transkrip meeting Corporate Development 17 Desember 2026.
Keputusan user: mode lokal dulu tanpa Supabase.

## Cara menjalankan di Antigravity (Windows)

Dari folder repo `redigma-bdpm-tracker` di terminal Antigravity:

```powershell
Copy-Item .env.example .env.local
# buka .env.local, set baris ini: NEXT_PUBLIC_BDPM_DEMO=1
pnpm install
pnpm dev
```

Lalu buka:

- Dasbor tracker proyek: http://localhost:3000/bdpm
- Weekly follow-up (Kamis 12.00–13.00): http://localhost:3000/bdpm/weekly
- Pipeline: http://localhost:3000/bdpm/pipeline
- Ide baru: http://localhost:3000/bdpm/ide/baru

Tidak perlu login dan tidak perlu key Supabase di mode demo. Banner
"Mode demo lokal — data contoh, bukan data asli" selalu tampil.
Data demo tersimpan hanya di localStorage browser; menghapus data situs
di browser mengembalikan seed contoh awal. Untuk mode asli, kosongkan
`NEXT_PUBLIC_BDPM_DEMO` di `.env.local` dan isi publishable key Supabase.
Jangan set `NEXT_PUBLIC_BDPM_DEMO=1` di production.

## Yang dibangun

1. **Mode demo lokal** hanya aktif bila `NEXT_PUBLIC_BDPM_DEMO=1`:
   auth guard dilewati, sesi contoh "Demo Corporate Development", dan
   seluruh API diganti demo API in-memory + localStorage. Seed 7 proyek:
   Motion Craft (Mojo, 80%, pelaksanaan, contoh Hold), Pondok Pesantren
   (Riski, 75%), UNISA (Hilal & Mojo, 80%, pemantauan), TikTok Ads Scrape
   (Hilal, 90%), Susu Kuda (Rifqi, 100%, selesai), VITAMI (wawancara),
   THREADS (saring). Nama/PIC/progress dari data user; tanggal, jenis,
   divisi, user penerima, prioritas, hold, dan weekly report adalah
   data contoh berlabel contoh. Semua operasi UI berfungsi di demo:
   dasbor, pipeline, detail, intake, transisi tahap, wawancara, SCQA,
   dokumen program, board/sprint/backlog/task/risk, monitoring/weekly/
   biaya/RAG, perubahan scope, eskalasi, penutupan/sign-off.
2. **Field objective proyek** (opsional di tipe, API asli tetap kompatibel):
   jenis proyek (produk jualan/alat internal/sistem/SOP), tanggal mulai,
   tanggal target, divisi terlibat, user penerima, prioritas
   (tinggi/sedang/rendah), hold, progress %, nama PIC.
3. **Dasbor tracker proyek**: tabel Proyek, PIC, Tahap, Progress % (bar),
   Mulai, Target, Prioritas, Status (+ badge Hold), RAG, dengan filter
   pencarian, PIC, tahap, status/hold. Field kosong tampil "—".
4. **Halaman Weekly** `/bdpm/weekly` + menu Weekly: agenda Kamis
   12.00–13.00, proyek aktif, proyek hold terpisah, weekly report terakhir
   (selesai/berikutnya/blocker), dan keputusan menunggu (eskalasi terbuka).
5. **Panel Objective proyek** di detail ide: tampil + form edit, simpan
   lewat `updateIdea`. Di mode asli, bila server menolak field baru,
   pesan error jujur ditampilkan, tidak crash.
6. **Intake ide baru**: field objective opsional ringkas (PIC, jenis,
   tanggal target, prioritas, divisi terlibat, user penerima); hanya
   dikirim bila diisi.

## File diubah / dibuat

Baru:

- `lib/bdpm/demo-mode.ts` — saklar `NEXT_PUBLIC_BDPM_DEMO=1` + teks banner/sesi demo
- `lib/bdpm/demo-api.ts` — demo API lengkap + seed 7 proyek contoh
- `lib/bdpm/tracker.ts` — filter tracker, format tanggal Indonesia, progress
- `lib/bdpm/demo-api.test.ts`, `lib/bdpm/tracker.test.ts` — test baru
- `components/bdpm/project-tracker.tsx` — tabel tracker + filter di dasbor
- `components/bdpm/weekly-screen.tsx`, `app/bdpm/weekly/page.tsx` — halaman Weekly
- `components/bdpm/objective-panel.tsx` — panel objective di detail ide
- `RINGKASAN_PERUBAHAN_DEMO_LOKAL.md` — file ini

Diubah:

- `proxy.ts` — mode demo melewati auth guard; default tidak berubah
- `lib/bdpm/auth.ts` — sesi contoh demo; auth Supabase tetap default
- `lib/bdpm/source.ts` — memilih demo API hanya saat demo aktif
- `lib/bdpm/types.ts` — field objective opsional + `weekly`/`openEscalations` opsional di dashboard
- `lib/bdpm/labels.ts` — label jenis proyek & prioritas
- `lib/bdpm/nav.ts`, `components/bdpm/shell.tsx`, `components/bdpm/nav-icons.tsx` — menu Weekly + banner demo
- `components/bdpm/dashboard-screen.tsx` — pasang tabel tracker (kartu lama dipertahankan)
- `components/bdpm/idea-detail-screen.tsx` — pasang panel objective
- `components/bdpm/intake-screen.tsx` — field objective opsional
- `lib/bdpm/shell-nav.test.ts` — daftar nav kini Dasbor, Pipeline, Weekly, Ide baru
- `.env.example`, `README.md` — dokumentasi mode demo

Tidak diubah: migrasi Supabase, skema database, API route server,
validator server, dan seluruh jalur mode asli.

## Verifikasi (18 Des 2026, lokal)

- `pnpm test` — 254 test lulus (27 file; baseline 241 + 13 test baru)
- `pnpm typecheck` — bersih
- `pnpm lint` — bersih
- `pnpm build` mode asli (demo mati, dummy publishable key) — sukses, rute `/bdpm/weekly` terdaftar
- `pnpm build` mode demo tanpa key Supabase — sukses
- Dev server mode demo tanpa key Supabase: `GET /bdpm` 200, `GET /bdpm/weekly` 200, lalu server dimatikan
- Screenshot dasbor demo: TIDAK berhasil diambil — Chromium di mesin ini
  menolak jalan headless (policy), jadi belum ada bukti visual dari sini;
  user menilai langsung di Antigravity lokal.

## Batasan jujur & risiko tersisa

- Semua data demo adalah contoh. Tanggal/jenis/divisi/prioritas/hold/
  weekly seed bukan data operasional asli dan tidak boleh dikutip sebagai fakta.
- Field objective baru BELUM ada di database asli: belum ada migrasi baru,
  dan validator/API server asli belum menerima field tersebut. Di mode
  asli field tampil kosong ("—") dan simpan objective bisa ditolak server
  dengan pesan error. Migrasi + perubahan API adalah langkah terpisah
  yang butuh persetujuan atasan/Data IT (project Supabase bersama).
- Mode asli tetap default dan tidak berubah perilakunya selama
  `NEXT_PUBLIC_BDPM_DEMO` kosong. Risiko utama: env demo tidak sengaja
  ter-set di production — mitigasi: banner mencolok + dokumentasi, dan
  jangan set env itu di Coolify/production.
- Data demo per-browser (localStorage), tidak sinkron antar orang/perangkat.
- Belum ada UI kelola member; akses data asli tetap butuh project
  Supabase yang benar, migrasi dijalankan, skema `bdpm` diekspos, dan
  member di-seed.
- 6 PR atasan masih belum di-merge; `main` masih README saja. Perubahan
  ini belum di-commit/push ke GitHub.

## Langkah berikutnya untuk data asli

1. User menilai mode demo lokal; revisi objective/tampilan sesuai arahan.
2. Minta akses project Supabase tracker yang benar ke atasan/Data IT
   (bukan project BIG DATA produksi), konfirmasi status migrasi `bdpm`,
   eksposur skema, dan seed member tim.
3. Sepakati migrasi field objective + perubahan API/validator dengan
   atasan, jalankan di preview/branch DB dulu, baru live.
4. Push perubahan ke branch baru di atas branch ujung atasan setelah user
   setuju, lalu user pull di Antigravity; merge PR tetap keputusan atasan.
