import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve("_site");
const mime = { ".html": "text/html; charset=utf-8", ".md": "text/markdown; charset=utf-8" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = resolve(root, pathname === "/" ? "index.html" : pathname.replace(/^\/+/, ""));
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end("Forbidden");
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end("Not found"); }
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

try {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));

  // Test the generated deployment artifact, not the repository source HTML.
  await page.goto(base + "/", { waitUntil: "load" });
  assert.match(await page.title(), /Virtual PC — Command Center/);
  assert.equal(await page.locator("#launch-desktop").count(), 1);
  assert.ok((await page.locator("#native-status").textContent()).includes("cannot be detected"));
  await page.locator("#launch-desktop").click();
  await page.waitForURL("**/desktop.html");
  assert.equal(await page.locator("#desktop").count(), 1);
  const initialExplorer = page.locator(".window").filter({ hasText: "File Explorer" }).last();
  assert.equal(await initialExplorer.locator(".file-entry").filter({ hasText: "Documents" }).count(), 1, "seed Documents folder must be visible");
  assert.equal(await initialExplorer.locator(".file-entry").filter({ hasText: "Projects" }).count(), 1, "seed Projects folder must be visible");

  const openApp = async name => {
    await page.locator("#start").click();
    await page.locator("#launcher button").filter({ hasText: name }).click();
    const appWindow = page.locator(".window").filter({ hasText: name }).last();
    await appWindow.waitFor({ state: "visible" });
    return appWindow;
  };

  // Explorer: create, rename, and delete a zero-byte file inside a new folder.
  let explorer = await openApp("File Explorer");
  page.once("dialog", async d => { assert.equal(d.type(), "prompt"); await d.accept("ReleaseQA"); });
  await explorer.locator("[data-new-folder]").click();
  explorer = page.locator(".window").filter({ hasText: "File Explorer" }).last();
  await explorer.locator(".file-entry").filter({ hasText: "ReleaseQA" }).dblclick();
  page.once("dialog", async d => { assert.equal(d.type(), "prompt"); await d.accept("empty.txt"); });
  await explorer.locator("[data-new-file]").click();
  explorer = page.locator(".window").filter({ hasText: "File Explorer" }).last();
  const empty = explorer.locator(".file-entry").filter({ hasText: "empty.txt" });
  assert.equal(await empty.count(), 1);
  const renameAnswers = ["rename", "renamed-empty.txt"];
  const answerRename = async d => { assert.equal(d.type(), "prompt"); await d.accept(renameAnswers.shift()); };
  page.on("dialog", answerRename);
  await empty.click({ button: "right" });
  const renamed = explorer.locator(".file-entry").filter({ hasText: "renamed-empty.txt" });
  await renamed.waitFor();
  page.off("dialog", answerRename);
  const answerDelete = async d => {
    if (d.type() === "prompt") await d.accept("delete");
    else { assert.equal(d.type(), "confirm"); await d.accept(); }
  };
  page.on("dialog", answerDelete);
  await renamed.click({ button: "right" });
  await renamed.waitFor({ state: "detached" });
  page.off("dialog", answerDelete);
  await explorer.locator("[data-up]").click();
  assert.equal(await explorer.locator(".file-entry").filter({ hasText: "Documents" }).count(), 1, "Explorer should return to the virtual root");

  // Notepad: save and prove persistence across a reload on the deployed origin.
  let notepad = await openApp("Notepad");
  const noteText = "Pages end-to-end persistence acceptance";
  await notepad.locator("textarea[aria-label='Document contents']").fill(noteText);
  await notepad.locator("[data-save]").click();
  await page.reload({ waitUntil: "load" });
  notepad = await openApp("Notepad");
  assert.equal(await notepad.locator("textarea[aria-label='Document contents']").inputValue(), noteText);

  // Terminal: only the documented virtual command set is accepted.
  const terminal = await openApp("Terminal");
  const command = terminal.locator("input[aria-label='Terminal command']");
  const output = terminal.locator(".terminal-output");
  const run = async value => { await command.fill(value); await command.press("Enter"); };
  await run("help");
  await run("pwd");
  await run("whoami");
  assert.ok((await output.textContent()).includes("Unknown command: whoami"));
  assert.ok((await output.textContent()).includes("help clear pwd ls cd mkdir touch cat echo date rm"));

  // Calculator: operator precedence and division-by-zero handling.
  const calculator = await openApp("Calculator");
  const press = async key => calculator.getByRole("button", { name: key, exact: true }).click();
  for (const key of ["2", "+", "3", "×", "4", "="]) await press(key);
  assert.equal(await calculator.locator(".calc input").inputValue(), "14");
  for (const key of ["C", "1", "÷", "0", "="]) await press(key);
  assert.equal(await calculator.locator(".calc input").inputValue(), "Error");

  // HTML Studio: scripts run in the preview, but cannot read or modify the parent DOM.
  const studio = await openApp("HTML Studio");
  const source = '<h1 id="preview-ok">Preview active</h1><script>try{parent.document.body.dataset.previewEscaped="yes"}catch(e){document.body.dataset.parentBlocked="yes"}</script>';
  await studio.locator("textarea[aria-label='HTML source']").fill(source);
  await studio.locator("[data-run]").click();
  const frame = await studio.locator("iframe.preview").contentFrame();
  await frame.locator("#preview-ok").waitFor();
  assert.equal(await frame.locator("body").getAttribute("data-parent-blocked"), "yes");
  assert.equal(await page.locator("body").getAttribute("data-preview-escaped"), null);
  assert.equal(await studio.locator("iframe.preview").getAttribute("sandbox"), "allow-scripts");

  // Settings: export, reject malformed JSON, import valid data, and confirm reset.
  const settings = await openApp("Settings");
  const downloadPromise = page.waitForEvent("download");
  await settings.locator("[data-export]").click();
  assert.equal((await downloadPromise).suggestedFilename(), "virtual-pc-workspace.json");

  const malformedPromise = page.waitForEvent("filechooser");
  await settings.locator("[data-import]").click();
  await (await malformedPromise).setFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{bad json") });
  await page.locator("#notice").filter({ hasText: "Import failed" }).waitFor();

  const validPromise = page.waitForEvent("filechooser");
  await settings.locator("[data-import]").click();
  await (await validPromise).setFiles({
    name: "workspace.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, files: { "Imported/Restored.txt": "import round trip" } })),
  });
  await page.locator("#notice").filter({ hasText: "Workspace imported" }).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("virtual-pc-fs-v1")).files["/Imported/Restored.txt"]), "import round trip", "relative imported paths must be normalized into the virtual root");

  page.once("dialog", async d => { assert.equal(d.type(), "confirm"); await d.accept(); });
  await settings.locator("[data-reset]").click();
  await page.locator("#notice").filter({ hasText: "Workspace reset" }).waitFor();
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem("virtual-pc-fs-v1")).files["/Documents/Welcome.txt"]?.startsWith("Welcome to Virtual PC.")), "reset should restore normalized seed files");

  assert.deepEqual(errors, [], "generated Pages site must not emit uncaught page errors");
  console.log("PASS: Pages landing route, desktop launch, Explorer CRUD, Notepad persistence, Terminal allowlist, Calculator, sandboxed preview, workspace export/import/reset, and runtime errors");
} finally {
  await browser.close();
  await new Promise((done, fail) => server.close(error => error ? fail(error) : done()));
}
