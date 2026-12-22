import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Deploy ke Cloudflare Workers lewat OpenNext. Tanpa cache tambahan (R2/KV) —
// semua halaman dashboard dirender dinamis, jadi tidak perlu incremental cache.
export default defineCloudflareConfig();
