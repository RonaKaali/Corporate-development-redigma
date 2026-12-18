import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-xl font-extrabold">Halaman tidak ditemukan</h1>
      <p className="max-w-[300px] text-sm text-muted-foreground">Alamat ini tidak ada di R&amp;D Tracker.</p>
      <Link href="/" className="btn-yellow no-underline">
        Ke dasbor
      </Link>
    </main>
  );
}
