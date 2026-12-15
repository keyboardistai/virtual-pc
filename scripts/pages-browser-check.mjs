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
  page.once("dialog", async d => { assert.equal(d.type(), "prompt"); await d.accept("<img src=x onerror=alert(1)>.txt"); });
  await initialExplorer.locator("[data-new-file]").click();
  const hostileName = initialExplorer.locator(".file-entry").filter({ hasText: "<img src=x onerror=alert(1)>.txt" });
  assert.equal(await hostileName.count(), 1, "HTML-like filenames should remain visible as text");
  assert.equal(await hostileName.locator("img").count(), 0, "HTML-like filenames must not create DOM elements");

  const openApp = async name => {
    await page.locator("#start").click();
    await page.locator("#launcher button").filter({ hasText: name }).click();
    const appWindow = page.locator(".window").filter({ hasText: name }).last();
    await appWindow.waitFor({ state: "visible" });
    return appWindow;
  };

  // Window manager: stacking, maximize/restore, minimize/taskbar restore, close/reopen, and drag bounds.
  let lifecycle = await openApp("Calculator");
  const lifecycleTask = () => page.locator("#task-items .task-item").filter({ hasText: "Calculator" }).last();
  const lifecycleBox = await lifecycle.boundingBox();
  assert.ok(lifecycleBox, "calculator window should be visible");
  await lifecycle.locator("[data-act=max]").click();
  assert.ok(await lifecycle.evaluate(el => el.classList.contains("maximized")), "maximize control should maximize the window");
  await lifecycle.locator("[data-act=max]").click();
  assert.ok(!(await lifecycle.evaluate(el => el.classList.contains("maximized"))), "second maximize action should restore the prior window geometry");
  await lifecycle.locator("[data-act=min]").click();
  await lifecycle.waitFor({ state: "hidden" });
  await lifecycleTask().click();
  await lifecycle.waitFor({ state: "visible" });
  const terminalForStack = await openApp("Terminal");
  await lifecycle.click({ position: { x: 20, y: 20 } });
  const calcZ = Number(await lifecycle.evaluate(el => getComputedStyle(el).zIndex));
  const terminalZ = Number(await terminalForStack.evaluate(el => getComputedStyle(el).zIndex));
  assert.ok(calcZ > terminalZ, "interacting with a window should bring it to the front");
  await lifecycle.locator("[data-act=close]").click();
  await lifecycle.waitFor({ state: "detached" });
  lifecycle = await openApp("Calculator");
  await lifecycle.waitFor({ state: "visible" });
  const titlebar = lifecycle.locator(".titlebar");
  const dragStart = await titlebar.boundingBox();
  const desktopBounds = await page.locator("#desktop").boundingBox();
  const taskbarBounds = await page.locator("#taskbar").boundingBox();
  assert.ok(dragStart && desktopBounds && taskbarBounds);
  await page.mouse.move(dragStart.x + dragStart.width / 2, dragStart.y + dragStart.height / 2);
  await page.mouse.down();
  await page.mouse.move(desktopBounds.x + desktopBounds.width + 500, desktopBounds.y + desktopBounds.height + 500, { steps: 10 });
  await page.mouse.up();
  const draggedWindow = await lifecycle.boundingBox();
  const draggedTitlebar = await titlebar.boundingBox();
  assert.ok(draggedWindow && draggedTitlebar);
  assert.ok(draggedWindow.x >= desktopBounds.x - 1, "dragged window must remain inside the desktop's left edge");
  assert.ok(draggedWindow.x + draggedWindow.width <= desktopBounds.x + desktopBounds.width + 1, "dragged window must remain fully inside the desktop's right edge");
  assert.ok(draggedTitlebar.y + draggedTitlebar.height <= taskbarBounds.y + 1, "window titlebar must remain above the taskbar");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(50);
  const mobileWindow = await lifecycle.boundingBox();
  const mobileDesktop = await page.locator("#desktop").boundingBox();
  assert.ok(mobileWindow && mobileDesktop);
  assert.ok(mobileWindow.x >= mobileDesktop.x - 1 && mobileWindow.x + mobileWindow.width <= mobileDesktop.x + mobileDesktop.width + 1, "mobile window should remain within viewport width");
  assert.ok(mobileWindow.y >= mobileDesktop.y - 1, "mobile window should remain within viewport top");
  await page.setViewportSize({ width: 1280, height: 800 });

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
  await run("mkdir ../../escape");
  await run("ls");
  assert.ok((await output.textContent()).includes("escape"), "path traversal must normalize inside the virtual root");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("virtual-pc-fs-v1")).files["/escape/.virtual-folder"]), "", "traversal-like paths must not create keys outside the virtual root");
  await run("touch remove-me.txt");
  const removeConfirmation = page.waitForEvent("dialog").then(async dialog => {
    assert.equal(dialog.type(), "confirm", "rm must require confirmation");
    await dialog.accept();
    return dialog.type();
  });
  await run("rm remove-me.txt");
  assert.equal(await removeConfirmation, "confirm");
  await run("ls");
  assert.equal(await page.evaluate(() => Object.prototype.hasOwnProperty.call(JSON.parse(localStorage.getItem("virtual-pc-fs-v1")).files, "/remove-me.txt")), false, "confirmed rm should remove only the virtual file");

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
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "virtual-pc-workspace.json");
  const exportedPath = await download.path();
  assert.ok(exportedPath);
  assert.ok((await readFile(exportedPath, "utf8")).includes(noteText), "workspace export should contain saved file content");

  const malformedPromise = page.waitForEvent("filechooser");
  await settings.locator("[data-import]").click();
  await (await malformedPromise).setFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{bad json") });
  await page.locator("#notice").filter({ hasText: "Import failed" }).waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("virtual-pc-fs-v1")).files["/Documents/Notes.txt"]), noteText, "malformed import must not replace the existing workspace");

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

  // Migrate an older persisted workspace whose keys did not start with a slash.
  const legacyPage = await context.newPage();
  await legacyPage.addInitScript(() => localStorage.setItem("virtual-pc-fs-v1", JSON.stringify({ version: 1, files: { "Documents/Legacy.txt": "legacy workspace content" } })));
  await legacyPage.goto(base + "/desktop.html", { waitUntil: "load" });
  const legacyExplorer = legacyPage.locator(".window").filter({ hasText: "File Explorer" }).last();
  await legacyExplorer.locator(".file-entry").filter({ hasText: "Documents" }).waitFor();
  await legacyExplorer.locator(".file-entry").filter({ hasText: "Documents" }).dblclick();
  assert.equal(await legacyExplorer.locator(".file-entry").filter({ hasText: "Legacy.txt" }).count(), 1, "legacy relative-path data must migrate into the virtual root");
  await legacyPage.close();

  for (const path of ["README.md", "architecture/ARCHITECTURE.md", "docs/INSTALLATION.md", "docs/SECURITY.md", "docs/TEST_PLAN.md", "native/chatgpt-cpp/README.md"]) {
    const response = await page.request.get(base + "/" + path);
    assert.equal(response.status(), 200, "published documentation route must resolve: " + path);
  }

  assert.deepEqual(errors, [], "generated Pages site must not emit uncaught page errors");
  console.log("PASS: Pages landing route, desktop launch, Explorer CRUD, Notepad persistence, Terminal allowlist, Calculator, sandboxed preview, workspace export/import/reset, and runtime errors");
} finally {
  await browser.close();
  await new Promise((done, fail) => server.close(error => error ? fail(error) : done()));
}
