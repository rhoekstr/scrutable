// Opens the notebook in a real JupyterLab on this computer, runs it, and uses the charts.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const token = randomBytes(24).toString("hex"), port = 8931, here = fileURLToPath(new URL("..", import.meta.url));
// Jupyter leaves files behind, so it gets a copy in a temporary folder.
const folder = await mkdtemp(join(tmpdir(), "scrutable-"));
await cp(join(here, "proof/notebook.ipynb"), join(folder, "proof/notebook.ipynb"));
await cp(join(here, "dist/notebook.js"), join(folder, "dist/notebook.js"));
const lab = spawn(process.env.JUPYTER ?? "jupyter", ["lab", "--no-browser", "--ServerApp.ip=127.0.0.1", `--port=${port}`, "--ServerApp.port_retries=0", `--ServerApp.root_dir=${folder}`],
  { env: { ...process.env, JUPYTER_TOKEN: token }, cwd: folder, stdio: "ignore", detached: true });
/** Stops JupyterLab and clears up. It can run code, so it must never be left behind. */
let cleaning;
const clean = () => cleaning ??= (async () => {
  const ended = new Promise(done => lab.once("exit", done)), running = () => lab.exitCode === null && lab.signalCode === null;
  const stop = signal => { try { process.kill(-lab.pid, signal); } catch { /* It already stopped. */ } };
  if (running()) { stop("SIGTERM"); await Promise.race([ended, new Promise(r => setTimeout(r, 5000))]); }
  if (running()) stop("SIGKILL");
  await rm(folder, { recursive: true, force: true });
})();
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void clean().finally(() => process.exit(1)));
lab.once("error", () => { console.error("JupyterLab isn't installed, or JUPYTER points to the wrong place."); void rm(folder, { recursive: true, force: true }).finally(() => process.exit(1)); });

let browser, page;
try {
  // The cleanup above handles Ctrl-C, so the browser must not end the program first.
  browser = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false });
  const home = `http://127.0.0.1:${port}`;
  for (let i = 0; !await fetch(`${home}/api`).then(r => r.ok, () => false); i++) { if (i > 200) throw new Error("JupyterLab didn't start."); await new Promise(r => setTimeout(r, 500)); }
  page = await browser.newPage({ viewport: { width: 1300, height: 1400 } });
  page.setDefaultTimeout(60000);
  await page.goto(`${home}/lab/tree/proof/notebook.ipynb?token=${token}&reset`);
  await page.locator(".jp-NotebookPanel .jp-CodeCell").first().waitFor();
  await page.locator(".jp-Notebook-ExecutionIndicator[data-status=idle]").first().waitFor({ state: "attached" });
  await page.locator(".jp-NotebookPanel .jp-CodeCell .cm-content").first().click();
  await page.keyboard.press("Shift+Enter");
  const number = page.locator(".number").first();
  await number.waitFor();
  const before = await number.textContent();
  await page.getByRole("button", { name: /^Water/ }).first().click();
  await page.getByText(/^Filtered to Water\. Employees: 134\.$/).waitFor();
  console.log(`Works in JupyterLab: ${before} employees, then ${await number.textContent()} after choosing Water.`);
} catch (error) { console.error(String(error.message).split("\n")[0]); process.exitCode = 1; } finally {
  await clean();
  if (process.argv[2]) await page?.screenshot({ path: process.argv[2] }).catch(() => {});
  await browser?.close();
}
