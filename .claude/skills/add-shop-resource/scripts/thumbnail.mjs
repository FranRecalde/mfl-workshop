// Makes a 1200 x 630 shop thumbnail from a resource's first page.
//
//   node thumbnail.mjs --input <file.pdf|.png|.jpg|.html> --out <thumb.png>
//                      --title "School subjects sentence builder" --kicker "Free · Spanish · KS3"
//
// Prints one JSON line: { "pages": <PDF page count or null>, "out": "<path>" }.
// Uses headless Microsoft Edge (or Chrome) and pdf.js from cdnjs, so it needs the internet.
// Word and PowerPoint files: convert them to PDF first with office-to-pdf.ps1.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";
import { pathToFileURL } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? acc.concat([[a.slice(2), all[i + 1]]]) : acc), []));
const input = resolve(args.input || "");
const out = resolve(args.out || "thumbnail.png");
const title = args.title || "";
const kicker = args.kicker || "";
if (!existsSync(input)) { console.error(`Input not found: ${input}`); process.exit(1); }

const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
];
const browser = BROWSERS.find(existsSync);
if (!browser) { console.error("No Edge or Chrome found."); process.exit(1); }

const port = 9700 + Math.floor(Math.random() * 200);
const proc = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "thumbprof-"))}`,
  "--no-first-run", "--disable-extensions", "--hide-scrollbars", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws, id = 0;
const pend = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result.result.value;
};
const load = async url => { await send("Page.navigate", { url }); await sleep(1500); };

try {
  let list;
  for (let i = 0; i < 60 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
  ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => (ws.onopen = r));
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await send("Page.enable");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });

  // 1. Get the first page as an image (data URL).
  const ext = extname(input).toLowerCase();
  let pageImage = null, pages = null;
  if (ext === ".pdf") {
    await load("about:blank");
    await ev(`new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); })`);
    const b64 = readFileSync(input).toString("base64");
    const r = await ev(`(async () => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), c => c.charCodeAt(0));
      const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
      const page = await doc.getPage(1);
      const vp0 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 1100 / vp0.width });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      return JSON.stringify({ pages: doc.numPages, img: c.toDataURL('image/png') });
    })()`);
    ({ pages, img: pageImage } = JSON.parse(r));
  } else if (ext === ".html" || ext === ".htm") {
    await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await load(pathToFileURL(input).href);
    await sleep(1500);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    pageImage = "data:image/png;base64," + shot.result.data;
  } else if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    pageImage = `data:image/${ext === ".jpg" ? "jpeg" : ext.slice(1)};base64,` + readFileSync(input).toString("base64");
  } else {
    console.error(`Can't make a picture from ${ext}. Convert Word/PowerPoint to PDF first (office-to-pdf.ps1).`);
    process.exit(1);
  }

  // 2. Lay it out in the site's style and screenshot at 1200 x 630.
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const landscape = ext === ".html" || ext === ".htm";
  const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600&family=Poppins:wght@700&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:#EFF4EE;font-family:Inter,"Segoe UI",sans-serif;color:#123029;overflow:hidden;position:relative}
  .page{position:absolute;left:64px;top:48px;width:${landscape ? 560 : 420}px;height:${landscape ? 420 : 582}px;background:#fff;border-radius:10px;
        box-shadow:0 18px 40px rgba(18,48,41,.18);overflow:hidden;transform:rotate(-2deg);border:1px solid #D3DED6}
  .page img{width:100%;height:100%;object-fit:cover;object-position:top}
  .text{position:absolute;left:${landscape ? 680 : 560}px;right:64px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:22px}
  .kicker{align-self:flex-start;background:#F3B43C;color:#5E3F00;font-weight:600;font-size:22px;padding:8px 18px;border-radius:999px}
  h1{font-family:Poppins,"Segoe UI",sans-serif;font-weight:700;font-size:${title.length > 48 ? 44 : 54}px;line-height:1.12;letter-spacing:-.01em}
  .brand{position:absolute;right:64px;bottom:40px;font-family:Poppins,sans-serif;font-weight:700;font-size:22px;color:#0D6B58}
</style></head><body>
  <div class="page"><img src="${pageImage}"></div>
  <div class="text">${kicker ? `<span class="kicker">${esc(kicker)}</span>` : ""}<h1>${esc(title)}</h1></div>
  <div class="brand">MFL Workshop</div>
</body></html>`;
  const tpl = join(mkdtempSync(join(tmpdir(), "thumb-")), "thumb.html");
  writeFileSync(tpl, html);
  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await load(pathToFileURL(tpl).href);
  await ev(`document.fonts.ready.then(() => true)`);
  await sleep(500);
  const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
  writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log(JSON.stringify({ pages, out }));
} finally {
  try { ws && ws.close(); } catch {}
  proc.kill();
}
process.exit(0);
