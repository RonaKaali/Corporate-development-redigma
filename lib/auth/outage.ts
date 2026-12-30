/** Batas menunggu cek login. Normalnya jauh di bawah satu detik; saat database kantor macet bisa 90 detik. */
export const AUTH_TIMEOUT_MS = 8_000;

/** Database kantor tidak menjawab: beda dari "belum login", jadi pemakai jangan dilempar ke halaman login. */
export class AuthUnavailableError extends Error {
  constructor() {
    super("Auth service unavailable.");
    this.name = "AuthUnavailableError";
  }
}

export async function withAuthTimeout<T>(work: Promise<T>, ms: number = AUTH_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AuthUnavailableError()), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Gangguan jaringan/server (bisa dicoba lagi), bukan sesi yang ditolak. */
export function isAuthOutage(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { name, status } = error as { name?: unknown; status?: unknown };
  return name === "AuthRetryableFetchError" || (typeof status === "number" && status >= 500);
}

const HEADERS = { "cache-control": "no-store", "retry-after": "30" };

const PAGE = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Database kantor sedang gangguan</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f1f5f9;color:#0f172a;font-family:Roboto,system-ui,sans-serif}
main{max-width:26rem;margin:1rem;padding:2rem;background:#fff;border-radius:1rem;border-top:4px solid #FEC701}
h1{margin:0 0 .75rem;font-size:1.35rem}
p{margin:0 0 1rem;line-height:1.55;color:#475569}
a{display:inline-block;padding:.65rem 1.1rem;border-radius:.6rem;background:#07569D;color:#fff;font-weight:600;text-decoration:none}
</style>
</head>
<body>
<main>
<h1>Database kantor sedang gangguan</h1>
<p>Dashboard belum bisa dibuka karena database kantor tidak menjawab. Aplikasi kantor lain mungkin ikut terkena.</p>
<p>Coba lagi beberapa menit lagi. Kalau masih begini, kabari Data IT.</p>
<a href="">Coba lagi</a>
</main>
</body>
</html>`;

export function outageResponse(pathname: string): Response {
  if (pathname.startsWith("/api/")) {
    return Response.json({ status: "unavailable" }, { status: 503, headers: HEADERS });
  }
  return new Response(PAGE, { status: 503, headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
}
