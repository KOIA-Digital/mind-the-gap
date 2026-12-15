// Films the live page into demo/demo.mp4: node scripts/demo.mjs [url]. Needs Google Chrome and ffmpeg.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const URL_ = process.argv[2] || "https://mind-the-gap.corium-launch.workers.dev/", FPS = 30, PORT = 9377;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mtg-"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--hide-scrollbars", `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}/p`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page; for (let i = 0; i < 50 && !page; i++) { await sleep(200); try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page"); } catch {} }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } };
const cdp = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => { const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await cdp("Page.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
// the page's clock follows the film, not the render
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "const t0=Date.now();window.__t=0;Date.now=()=>t0+window.__t;" });
await cdp("Page.navigate", { url: URL_ });
for (let i = 0; i < 60; i++) { await sleep(250); if (await run("typeof B!=='undefined' && !!B && !!document.querySelector('.pair')")) break; }
await run(`document.fonts.ready.then(()=>{
  const c=document.createElement("div");c.id="cap";
  c.style.cssText="position:fixed;left:50%;bottom:30px;transform:translateX(-50%);background:#d6ff14;color:#0b0d0e;font:400 25px/1.25 var(--display);padding:13px 24px;border-radius:12px;z-index:99;white-space:nowrap;box-shadow:0 10px 34px rgba(0,0,0,.45)";
  document.body.append(c);document.body.style.paddingBottom="0";
  window.top_=(s,o)=>document.querySelector(s).getBoundingClientRect().top+scrollY-o;1})`);
await sleep(2000);
const N = await run("({dec:B.overall.decided.toLocaleString('en-US'),wk:document.querySelector('.pair h2').textContent})");
const pos = await run("({tape:top_('#tape',-36),rec:top_('.record',90),list:top_('#list',250),wk:top_('.pair',10)})");
const hover = (a, b) => (p) => `(()=>{const e=document.querySelector('#tape .tape'),r=e.getBoundingClientRect();e.onpointermove({clientX:r.left+r.width*${a + (b - a) * p}})})()`;
// [seconds, scroll to, caption, {at: js once}, per-frame js]
const scenes = [
  [6.5, 0, "Wall Street closes at 4 pm. Stock tokens keep trading."],
  [8.5, pos.tape, "The bright line: hours when only the tokens trade", {}, (p) => p > .2 && p < .95 ? hover(.18, .72)((p - .2) / .75) : ""],
  [4.5, pos.tape, "Every stock has its own line", { .12: `document.querySelector('[data-pick="NVDA"]').click()`, .58: `document.querySelector('[data-pick="TSLA"]').click()` }],
  [7, pos.rec, `The last price before the bell is a call. We scored ${N.dec}.`],
  [4.5, pos.list, "Live calls on the next open, from the CoinGecko API"],
  [5, pos.list, "Tap a stock for its week", { .1: `document.querySelectorAll('#list .row')[0].click()` }],
  [6.5, "document.querySelector('.pair').getBoundingClientRect().top+scrollY-10", "What Solana said, and how each stock opened"],
  [6, 0, "Mind the Gap. Day and night.", { .42: "setTheme('light')" }],
];
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", FPS, "-i", "-", "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-movflags", "+faststart", "demo/demo.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
const ease = (x) => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
let f = 0, y = 0;
for (const [sec, to, cap, once = {}, each] of scenes) {
  const n = Math.round(sec * FPS), from = y, dest = typeof to === "number" ? to : await run(to), move = from === dest ? 0 : 1.3 * FPS, left = Object.entries(once);
  await run(`document.querySelector('#cap').textContent=${JSON.stringify(cap)};const h_=document.querySelector('#tape .tape');h_?.onpointerleave?.()`.replace("const h_", "var h_"));
  for (let i = 0; i < n; i++, f++) {
    const p = i / n; let js = `window.__t=${Math.round(f / FPS * 1000)};tick();`;
    if (move) { y = from + (dest - from) * ease(Math.min(1, i / move)); js += `scrollTo({top:${y},behavior:"instant"});`; }
    while (left.length && p >= +left[0][0]) js += left.shift()[1] + ";";
    if (each) js += each(p);
    await run(js + ";1");
    const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 94 });
    if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
  }
  y = dest;
}
ff.stdin.end(); await new Promise((r) => ff.on("close", r));
ws.close(); chrome.kill(); console.log("demo/demo.mp4", (f / FPS).toFixed(1) + "s");
