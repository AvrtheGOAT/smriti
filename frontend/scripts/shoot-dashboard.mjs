// Takes real screenshots of the running dashboard (demo data) for the landing page.
//   node frontend/scripts/shoot-dashboard.mjs
// Needs the backend on :8000, the frontend on :5173 and the seeded demo data. Uses Microsoft Edge
// headless through the DevTools protocol (Node's built-in WebSocket), so no extra packages.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const API = "http://localhost:8000";
const APP = "http://localhost:5173";
const OUT = new URL("../public/shots/", import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const login = await fetch(`${API}/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "family@smriti.demo", password: "smriti-demo-123" }), // seeded local demo login
}).then((r) => r.json());
const token = login.access_token;
const elders = await fetch(`${API}/elders`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
const ramesh = elders.find((e) => e.name.startsWith("Ramesh"));
if (!ramesh) throw new Error("Seed the demo data first");

const profile = mkdtempSync(join(tmpdir(), "smriti-shot-"));
const port = 9333;
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });

try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* starting */ }
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); });
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });
  await send("Page.navigate", { url: `${APP}/login` });
  await sleep(1500);
  for (const theme of ["light", "dark"]) {
    await send("Runtime.evaluate", { expression: `localStorage.setItem("smriti_token", ${JSON.stringify(token)}); localStorage.setItem("smriti-theme", "${theme}");` });
    await send("Page.navigate", { url: `${APP}/elders/${ramesh.id}` });
    await sleep(3500);
    // quiet the page for a still: no motion, hover state or caret
    await send("Runtime.evaluate", { expression: `document.head.insertAdjacentHTML("beforeend","<style>*{animation:none!important;transition:none!important;caret-color:transparent}</style>")` });
    await sleep(400);
    const shot = await send("Page.captureScreenshot", { format: "webp", quality: 86, clip: { x: 0, y: 0, width: 1440, height: 900, scale: 1 } });
    writeFileSync(new URL(`overview-${theme}.webp`, OUT), Buffer.from(shot.result.data, "base64"));
    console.log(`saved public/shots/overview-${theme}.webp`);
  }
  ws.close();
} finally {
  edge.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may still hold a lock */ }
}
