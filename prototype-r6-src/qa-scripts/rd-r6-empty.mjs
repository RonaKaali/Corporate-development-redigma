// r6: empty first load, r5 key ignored, Isi data contoh / Kosongkan data, CSV 0-row.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:3146";
const OUT = process.env.OUT || "/workspace/redigma/bdpm-tracker/prototype-r6-shots";
const R5_KEY = "rd-tracker-proto-r5";
const R6_KEY = "rd-tracker-proto-r6";
const EXPECT_SEEDED = { ideMasuk: 15, inisiasi: 6, perencanaan: 1, eksekusi: 2, pemantauan: 2, penutupan: 2, noGo: 1, ditunda: 1 };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(`${OUT}/csv`, { recursive: true });

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const bad = [];
const log = [];
const t0 = Date.now();
const L = (m) => { const line = `[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`; log.push(line); console.log(line); };
const check = (cond, msg) => { L(`${cond ? "OK  " : "FAIL"} ${msg}`); if (!cond) bad.push(msg); };

async function newPage(w) {
  const h = w > 500 ? 860 : 812;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, locale: "id-ID" });
  const page = await ctx.newPage();
  const dialogs = [];
  page.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  page.on("console", (m) => { if (m.type() === "error") bad.push(`console.error ${m.text()} (page ${page.url()})`); });
  page.on("pageerror", (e) => bad.push("pageerror " + e.message));
  page.on("dialog", (d) => { dialogs.push(d.message()); L(`dialog accept: ${d.message()}`); d.accept(); });
  return { ctx, page, dialogs };
}

async function settle(page) { await page.waitForLoadState("networkidle"); await page.waitForTimeout(300); }
async function go(page, path) { L(`goto ${path}`); await page.goto(BASE + path, { waitUntil: "networkidle" }); await settle(page); }

async function noHScroll(page, name) {
  const m = await page.evaluate(() => {
    const d = document.documentElement;
    const s = document.querySelector(".app-scroll");
    return { doc: d.scrollWidth - d.clientWidth, app: s ? s.scrollWidth - s.clientWidth : 0 };
  });
  check(m.doc <= 0 && m.app <= 0, `tanpa scroll horizontal @ ${name} (doc ${m.doc}, app ${m.app})`);
}

async function shot(page, name, w) {
  await settle(page);
  await noHScroll(page, name);
  const file = `${OUT}/${name}-${w}.png`;
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".app-column,.app-scroll,.side-nav")) {
      el.dataset.h = el.style.height;
      el.style.height = "auto";
      el.style.overflow = "visible";
    }
    document.querySelectorAll(".bottom-nav").forEach((e) => { e.dataset.d = e.style.display; e.style.display = "none"; });
  });
  await page.screenshot({ path: file, fullPage: true });
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".app-column,.app-scroll,.side-nav")) {
      el.style.height = el.dataset.h || "";
      el.style.overflow = "";
    }
    document.querySelectorAll(".bottom-nav").forEach((e) => { e.style.display = e.dataset.d || ""; });
  });
  L(`shot ${file.split("/").pop()}`);
  return file;
}

async function readCounts(page) {
  return page.evaluate((keys) => {
    const [r5, r6] = keys;
    const ideEl = document.querySelector("[data-testid='ide-masuk']");
    const ideText = (ideEl?.innerText || "").replace(/\s+/g, " ").trim();
    const ideN = Number((ideEl?.querySelector(".pipeline-ide-count")?.textContent || "NaN").trim());
    const arrows = [...document.querySelectorAll("nav[aria-label='Tahap pipeline'] a")].map((a) => {
      const label = a.getAttribute("aria-label") || "";
      const m = label.match(/^(\d+)\s+(\S+).*?,\s*(\d+)\s+proyek/i);
      const keyMap = { Inisiasi: "inisiasi", Perencanaan: "perencanaan", Eksekusi: "eksekusi", Pemantauan: "pemantauan", Penutupan: "penutupan" };
      return { href: a.getAttribute("href"), label, stage: m ? keyMap[m[2]] : null, count: m ? Number(m[3]) : null };
    });
    const note = (document.querySelector(".pipeline-track")?.parentElement?.innerText || "").includes("Tidak dihitung")
      ? (document.querySelector("nav[aria-label='Tahap pipeline'] + p, .pipeline-track + p, nav[aria-label='Tahap pipeline'] ~ p")?.innerText || "note present")
      : null;
    const body = document.body.innerText;
    const raw5 = localStorage.getItem(r5);
    const raw6 = localStorage.getItem(r6);
    let p5 = null, p6 = null;
    try { p5 = raw5 ? JSON.parse(raw5) : null; } catch { p5 = "invalid"; }
    try { p6 = raw6 ? JSON.parse(raw6) : null; } catch { p6 = "invalid"; }
    return {
      ideText, ideMasuk: ideN,
      arrows: Object.fromEntries(arrows.filter((a) => a.stage).map((a) => [a.stage, a.count])),
      aria: arrows.map((a) => a.label),
      excludedNote: note,
      emptyTitle: body.includes("Belum ada ide"),
      leftoverTitle: body.includes("R5 SEED SHOULD NOT APPEAR"),
      r5Key: raw5 == null ? null : { bytes: raw5.length, projects: Array.isArray(p5?.projects) ? p5.projects.length : "?", title0: p5?.projects?.[0]?.title },
      r6Key: raw6 == null ? null : { bytes: raw6.length, projects: Array.isArray(p6?.projects) ? p6.projects.length : "?", version: p6?.version },
    };
  }, [R5_KEY, R6_KEY]);
}

function expectZero(c, label) {
  check(c.ideMasuk === 0 && c.ideText.replace(/\s+/g, " ").includes("0"), `${label}: Ide masuk ${c.ideMasuk} (text ${JSON.stringify(c.ideText)})`);
  for (const k of ["inisiasi", "perencanaan", "eksekusi", "pemantauan", "penutupan"]) {
    check(c.arrows[k] === 0, `${label}: panah ${k} = ${c.arrows[k]}`);
  }
  check(!c.excludedNote, `${label}: catatan no-go/ditunda tersembunyi (${c.excludedNote})`);
  check(c.emptyTitle, `${label}: teks 'Belum ada ide' tampil`);
  check(!c.leftoverTitle, `${label}: tidak ada judul leftover r5`);
  check(c.r6Key && c.r6Key.projects === 0, `${label}: kunci r6 punya 0 proyek (${JSON.stringify(c.r6Key)})`);
}

function expectSeeded(c, label) {
  check(c.ideMasuk === 15, `${label}: Ide masuk ${c.ideMasuk} = 15`);
  for (const [k, n] of Object.entries(EXPECT_SEEDED)) {
    if (k === "ideMasuk" || k === "noGo" || k === "ditunda") continue;
    check(c.arrows[k] === n, `${label}: panah ${k} = ${c.arrows[k]} (harus ${n})`);
  }
  check(!c.emptyTitle, `${label}: bukan empty state`);
}

const counts = { empty: {}, afterNewIdea: {}, seeded: {}, afterClear: {}, preSeededR5: {}, csvEmpty: {} };
const shots = [];

// ---------- 1. Fresh empty at 1280 and 375 ----------
for (const w of [1280, 375]) {
  const { ctx, page } = await newPage(w);
  await go(page, "/");
  // first load must write empty r6 and not seed
  const c = await readCounts(page);
  L(`empty-${w} ${JSON.stringify({ ide: c.ideText, arrows: c.arrows, r5: c.r5Key, r6: c.r6Key, note: c.excludedNote })}`);
  expectZero(c, `fresh dasbor ${w}`);
  counts.empty[w] = c;
  shots.push(await shot(page, "01-dasbor-kosong", w));
  await page.locator("nav[aria-label='Tahap pipeline']").screenshot({ path: `${OUT}/01b-panah-kosong-${w}.png` });
  shots.push(`01b-panah-kosong-${w}.png`);

  await go(page, "/projects/");
  const pText = await page.locator("body").innerText();
  check(/Belum ada ide/.test(pText) && /Mulai dari Ide baru/.test(pText), `proyek kosong ${w}: empty state`);
  check(!/R5 SEED/.test(pText), `proyek kosong ${w}: no leftover`);
  shots.push(await shot(page, "02-proyek-kosong", w));

  await go(page, "/reports/");
  const rText = await page.locator("body").innerText();
  check(/Belum ada ide/.test(rText) && /Ide baru/.test(rText), `laporan kosong ${w}: empty state`);
  check((await page.getByRole("button", { name: "Unduh CSV ringkasan" }).count()) === 1, `laporan ${w}: tombol CSV ringkasan ada`);
  check((await page.getByRole("button", { name: "Unduh CSV aktivitas" }).count()) === 1, `laporan ${w}: tombol CSV aktivitas ada`);
  shots.push(await shot(page, "03-laporan-kosong", w));

  if (w === 1280) {
    // CSV 0-row downloads
    for (const label of ["Unduh CSV ringkasan", "Unduh CSV aktivitas"]) {
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: label }).click()]);
      const dest = `${OUT}/csv/${dl.suggestedFilename()}`;
      await dl.saveAs(dest);
      const buf = fs.readFileSync(dest);
      const text = buf.toString("utf8");
      const hasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      const lines = text.replace(/^\uFEFF/, "").replace(/\r\n$/, "").split("\r\n");
      const ok = hasBom && lines.length === 1 && lines[0].includes(",") && !/NaN|undefined/.test(text);
      check(ok, `CSV 0-baris ${label}: ${dl.suggestedFilename()} ${buf.length} byte, bom=${hasBom}, lines=${lines.length}, header=${lines[0]}`);
      counts.csvEmpty[label] = { file: dl.suggestedFilename(), bytes: buf.length, bom: hasBom, lines: lines.length, header: lines[0] };
    }
  }
  await ctx.close();
}

// ---------- 2. Browser pre-seeded with r5 key ----------
{
  const { ctx, page } = await newPage(1280);
  await go(page, "/"); // ensure origin
  const planted = await page.evaluate(({ r5, r6 }) => {
    localStorage.removeItem(r6);
    const projects = Array.from({ length: 15 }, (_, i) => ({
      id: `r5-old-${i}`,
      title: "R5 SEED SHOULD NOT APPEAR",
      stage: "selesai",
      archived: false,
    }));
    localStorage.setItem(r5, JSON.stringify({ version: 1, members: [{ id: "m-x", name: "R5 Leftover", roles: ["bd"] }], projects }));
    return { r5: !!localStorage.getItem(r5), r6: localStorage.getItem(r6), n: projects.length };
  }, { r5: R5_KEY, r6: R6_KEY });
  L(`planted r5 key: ${JSON.stringify(planted)}`);
  check(planted.r5 && planted.n === 15 && planted.r6 == null, "pra-seed: kunci r5 ada, kunci r6 belum");
  await go(page, "/");
  const c = await readCounts(page);
  L(`after r6 load with r5 leftover: ${JSON.stringify({ ide: c.ideText, arrows: c.arrows, r5: c.r5Key, r6: c.r6Key })}`);
  expectZero(c, "pra-seed r5 → r6");
  check(c.r5Key === null, `pra-seed: kunci r5 dihapus setelah init r6 (${JSON.stringify(c.r5Key)})`);
  counts.preSeededR5 = { planted, after: c };
  shots.push(await shot(page, "04-pra-seed-r5-diabaikan", 1280));
  await ctx.close();
}

// ---------- 3. New idea from zero, then Isi / Kosongkan ----------
{
  const { ctx, page, dialogs } = await newPage(1280);
  await go(page, "/");
  expectZero(await readCounts(page), "sebelum ide baru");
  // Isi data contoh on empty should NOT confirm
  dialogs.length = 0;
  L('click "Isi data contoh" on empty (should not confirm)');
  // we'll do new idea first per acceptance, then Isi (will confirm because data exists), then clear, then Isi without confirm

  await go(page, "/projects/new/");
  await page.locator("#bigIdea").fill("Uji ide pertama dari nol");
  await page.locator("#proposer").fill("Ayu");
  await page.getByRole("button", { name: "Kirim ide" }).click();
  await page.waitForURL(/\/projects\/p-\d+\//);
  await settle(page);
  await go(page, "/");
  const afterIdea = await readCounts(page);
  L(`after new idea: ${JSON.stringify({ ide: afterIdea.ideText, arrows: afterIdea.arrows, r6: afterIdea.r6Key })}`);
  check(afterIdea.ideMasuk === 1, `ide baru: Ide masuk ${afterIdea.ideMasuk} = 1`);
  check(afterIdea.arrows.inisiasi === 1, `ide baru: Inisiasi ${afterIdea.arrows.inisiasi} = 1`);
  check(["perencanaan", "eksekusi", "pemantauan", "penutupan"].every((k) => afterIdea.arrows[k] === 0), "ide baru: panah lain tetap 0");
  counts.afterNewIdea = afterIdea;
  shots.push(await shot(page, "05-ide-baru-dari-nol", 1280));

  dialogs.length = 0;
  L('click "Isi data contoh" (data exists → confirm)');
  await page.getByRole("button", { name: "Isi data contoh" }).click();
  await settle(page);
  check(dialogs.some((d) => /15 proyek contoh/.test(d)), `Isi data contoh minta konfirmasi: ${JSON.stringify(dialogs)}`);
  const seeded = await readCounts(page);
  L(`seeded: ${JSON.stringify({ ide: seeded.ideText, arrows: seeded.arrows, r6: seeded.r6Key })}`);
  expectSeeded(seeded, "isi data contoh");
  check(seeded.r6Key.projects === 15, `isi data contoh: r6 punya 15 proyek`);
  counts.seeded = seeded;
  shots.push(await shot(page, "06-isi-data-contoh", 1280));

  dialogs.length = 0;
  L('click "Kosongkan data"');
  await page.getByRole("button", { name: "Kosongkan data" }).click();
  await settle(page);
  check(dialogs.length === 1 && /mengosongkan/.test(dialogs[0]), `Kosongkan data minta konfirmasi: ${JSON.stringify(dialogs)}`);
  const cleared = await readCounts(page);
  L(`cleared: ${JSON.stringify({ ide: cleared.ideText, arrows: cleared.arrows, r6: cleared.r6Key })}`);
  expectZero(cleared, "setelah kosongkan data");
  counts.afterClear = cleared;
  shots.push(await shot(page, "07-kosongkan-data", 1280));

  // Isi again from empty: no confirm
  dialogs.length = 0;
  L('click "Isi data contoh" on empty (no confirm)');
  await page.getByRole("button", { name: "Isi data contoh" }).click();
  await settle(page);
  check(dialogs.length === 0, `Isi data contoh dari kosong tanpa dialog (${JSON.stringify(dialogs)})`);
  expectSeeded(await readCounts(page), "isi ulang dari kosong");

  await ctx.close();
}

// also a 375 shot of seeded dasbor for completeness (quick)
{
  const { ctx, page } = await newPage(375);
  await go(page, "/");
  await page.evaluate((key) => {
    // already may be empty in this fresh context; load sample via button
    void key;
  }, R6_KEY);
  await page.getByRole("button", { name: "Isi data contoh" }).click();
  await settle(page);
  expectSeeded(await readCounts(page), "isi data contoh 375");
  shots.push(await shot(page, "06-isi-data-contoh", 375));
  await ctx.close();
}

fs.writeFileSync(
  `${OUT}/counts.json`,
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      expectedSeeded: EXPECT_SEEDED,
      empty: Object.fromEntries(Object.entries(counts.empty).map(([w, c]) => [w, { ideMasuk: c.ideMasuk, arrows: c.arrows, r6Projects: c.r6Key?.projects, excludedNote: c.excludedNote }])),
      afterNewIdea: { ideMasuk: counts.afterNewIdea.ideMasuk, arrows: counts.afterNewIdea.arrows },
      seeded: { ideMasuk: counts.seeded.ideMasuk, arrows: counts.seeded.arrows, r6Projects: counts.seeded.r6Key?.projects },
      afterClear: { ideMasuk: counts.afterClear.ideMasuk, arrows: counts.afterClear.arrows, r6Projects: counts.afterClear.r6Key?.projects },
      preSeededR5: counts.preSeededR5,
      csvEmpty: counts.csvEmpty,
      bad,
    },
    null,
    2,
  ),
);
fs.writeFileSync(`${OUT}/walk-log.txt`, log.join("\n") + `\n\nBAD ${JSON.stringify(bad, null, 2)}\n`);
L(`BAD count ${bad.length}`);
console.log("BAD", JSON.stringify(bad, null, 2));
await b.close();
process.exit(bad.length ? 1 : 0);
