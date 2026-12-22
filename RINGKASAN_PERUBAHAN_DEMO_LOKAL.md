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

---

# Tambahan 22 Desember 2026 — Rencana kerja proyek (sisa poin transkrip)

Basis: `main` (isinya sama dengan `fe/...-d-pm` + folder prototype-r6) + kerja demo 18 Des.
Masih lokal, belum di-push.

## Yang ditambahkan

Di halaman detail proyek (`/bdpm/ide/<id>`), di bawah "Objective proyek":

1. **Kejelasan ide** — sumber ide, penerima ide di tim, dan 4 pertanyaan wajib wawancara:
   objektifnya apa, ide dari mana, adakah yang sudah berhasil, masalah apa di divisi user / user butuh atau tidak.
   Badge "x pertanyaan belum dijawab".
2. **Objektif & tim** — objektif satu kalimat, anggaran (Rp), orang per divisi (cth. ADV: siapa, CS: siapa),
   link repo GitHub (tombol "Lihat push/commit terbaru"), dan tombol
   **"Permintaan fitur baru → jadikan ide baru"** (satu proyek = satu objektif).
3. **Keputusan lanjut / hold** — hold wajib dengan alasan + siapa yang memutuskan + sejak kapan,
   supaya keputusan atasan sampai ke tim (kasus Motion Craft). Checkbox hold di panel Objective dipindah ke sini.
4. **Alur kerja berurutan** — langkah 1, 2, 3 …; hanya langkah sekarang yang bisa dicentang, langkah sesudahnya
   terkunci 🔒. Bisa tambah, geser naik/turun, hapus langkah yang belum selesai, dan batal langkah terakhir.
   Bila progress manual kosong, tracker memakai persen alur kerja.
5. **Update progres** — catatan tanggal + isi + oleh (bukan wajib harian). Proyek aktif tanpa update > 7 hari
   ditandai **Perlu follow-up**.
6. **Serah terima ke user** (muncul di tahap Pemantauan/Penutupan/Selesai) — tanggal demo ke user,
   hitungan hari pemantauan (1–2 minggu), "sudah dipakai user", "maintenance diserahkan ke Data IT".

Lainnya:

- **Ide baru**: kolom sumber ide & penerima ide; dari tombol fitur baru, form otomatis mencatat ide asal.
- **Weekly**: tanggal Kamis berikutnya, daftar "Tanya dulu" (proyek tanpa update > 7 hari), alasan hold,
  objektif, langkah sekarang, update terakhir, status serah terima.
- **Tracker dasbor**: badge "Follow-up" di kolom status.
- **Seed demo**: contoh alur kerja Motion Craft sesuai transkrip (observasi kompetitor → duplikat video → web →
  UI/UX → demo → harga), alasan hold, serah terima UNISA, ide baru "Alat rekam meeting" dari transkrip.
  Data demo lama di browser tidak dihapus: otomatis dilengkapi.
- `tsconfig.json` & `eslint.config.mjs`: folder `prototype-r6*` (commit Grok Bot di `main`) dikecualikan karena
  bikin `pnpm typecheck` gagal; kode aplikasi tidak berubah.

Semua data rencana kerja disimpan sebagai **satu objek `workplan`** → nanti cukup satu kolom `jsonb`
di tabel ide pada database asli (migrasi + validator API belum dibuat; mode asli bisa menolak simpan dengan pesan jelas).

## Verifikasi (22 Des 2026)

- `pnpm test` — 271 test lulus (16 test baru: alur kerja, follow-up, Kamis WIB, serah terima, link GitHub, demo API)
- `pnpm typecheck` & `pnpm lint` — bersih
- `pnpm build` mode demo — sukses
- Dicoba di browser (mode demo): centang langkah, langkah terkunci, catat update, weekly, ide turunan — tanpa error konsol.

## Belum dikerjakan (perlu keputusan)

- Audit push GitHub otomatis per proyek (butuh token GitHub di server) — sementara berupa link ke halaman commit.
- Migrasi kolom `workplan jsonb` + validator API untuk mode asli (butuh persetujuan atasan/Data IT).
- Akses untuk semua SPV/HO (perlu member & peran di Supabase).

---

# Tambahan 22 Desember 2026 (siang) — Rombak gaya Super App + pipeline 5 langkah + operasional

## Tampilan (gaya Redigma Super App)
- Sidebar navy gelap seperti Super App, menu aktif berupa pil biru, logo Re.digma putih-kuning.
- Kanvas abu sejuk `#e9edf3`, kartu putih membulat (rounded-3xl) dengan bayangan, aksen biru `#07569D` & kuning `#FEC701`.
- Font sama dengan Super App (self-hosted di `public/fonts`): Funnel Display untuk judul, Roboto untuk teks.
- Tombol utama biru, tombol "Ide baru" kuning, chip/badge/tabel/form disamakan.

## Pipeline = 5 langkah
Kolom: Ide Masuk → Inisiasi → Perencanaan → Pelaksanaan → Pemantauan & Penutupan (sama dengan dasbor).
Kartu ala kanban Super App: tahap rinci, Hold / Perlu update / RAG, langkah alur kerja sekarang, chip PIC berwarna,
tanggal target (kuning ≤ 7 hari, merah bila telat), progress bar. Filter cari & PIC, tombol tampilkan/sembunyikan yang selesai,
"Tidak dilanjutkan" dilipat di bawah.

## Fitur operasional baru
- **Dasbor**: kartu sapaan + angka (berjalan, hold, perlu tindakan, rata-rata progress) + jadwal weekly berikutnya.
- **Perlu tindakan**: satu baris per proyek — terlambat, target ≤ 7 hari, tanpa PIC, hold tanpa alasan,
  pemantauan > 2 minggu, kejelasan ide belum lengkap, tidak ada update > 7 hari (hanya proyek yang sudah dikerjakan).
- **Beban kerja PIC**: jumlah proyek jalan/hold per orang, rata-rata progress (nama gabungan "Hilal & Mojo" dihitung ke dua orang).
- **Timeline proyek**: batang mulai→target, garis hari ini, warna telat/hold/selesai, progress di dalam batang.
- **Weekly**: notulen keputusan per proyek (Lanjut / Hold / Usul stop + alasan + oleh) — Hold langsung mengubah status hold;
  bagian terpisah untuk "Ide masuk & inisiasi"; **Salin ringkasan** untuk ditempel ke grup WhatsApp.
- **Detail proyek**: kepala proyek (PIC, target, progress), tab Ringkasan / Rencana kerja / Dokumen BD / Eksekusi PM / Riwayat,
  panel "Lima langkah proyek" di samping, riwayat keputusan weekly di kartu Keputusan.

## Verifikasi
- `pnpm test` 277 lulus, `pnpm typecheck` & `pnpm lint` bersih, `pnpm build` (demo) sukses,
  dicoba di browser desktop 1440px & HP 390px tanpa error.

---

# Tambahan 22 Desember 2026 — Timeline lebih jelas + Notulen rapat

- **Timeline proyek** (dasbor): sumbu bulan + tanggal tiap Senin, label "Hari ini", batang mulai → target (⚑ tanggal),
  isi warna tua = progress (angka % di dalam batang), keterangan "x hari lagi / Telat x hari / Hold / Selesai" per proyek,
  urut berdasarkan target, tombol sembunyikan yang selesai.
- **Notulen rapat** (halaman Weekly, menggantikan "Ringkasan untuk grup"): tempel atau unggah transkrip (.txt Whisper, .srt, .vtt)
  → tombol **Buat notulen** → notulen lengkap: tanggal (default Kamis terakhir), waktu, peserta, notulis, sumber transkrip,
  tabel status proyek, pembahasan per proyek (status, langkah, alasan hold, keputusan rapat, kutipan transkrip yang menyebut
  nama proyek), keputusan & tindak lanjut, catatan lain, lampiran transkrip lengkap.
  Bisa **Unduh Word (.doc)**, unduh .md, salin teks, dan simpan ke arsip (di browser ini).
  Tombol "Salin ringkasan singkat (WA)" tetap ada.
- Keputusan weekly kini dicatat ke tanggal Kamis rapat (hari Kamis sepanjang hari, atau Kamis berikutnya).
- Belum ada AI peringkas: pembahasan diambil dari baris transkrip yang menyebut nama proyek. Alat rekam + transkrip otomatis
  adalah proyek terpisah ("Alat rekam meeting").
