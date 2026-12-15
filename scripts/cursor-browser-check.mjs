import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(html);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: "load" });
  const cursor = page.locator("#virtual-cursor");
  assert.equal(await cursor.getAttribute("aria-label"), "Draggable virtual cursor. Drag to move; use arrow keys for fine movement.");
  // Keep the initial app window out of the way so pointer interaction targets the desktop cursor.
  await page.locator(".task-item").filter({ hasText: "File Explorer" }).click();
  const initial = await cursor.boundingBox();
  assert.ok(initial, "cursor should render");

  await page.mouse.move(initial.x + initial.width / 2, initial.y + initial.height / 2);
  await page.mouse.down();
  await page.mouse.move(initial.x + 130, initial.y + 95, { steps: 6 });
  await page.mouse.up();
  const dragged = await cursor.boundingBox();
  assert.ok(dragged && (Math.abs(dragged.x - initial.x) > 20 || Math.abs(dragged.y - initial.y) > 20), "pointer drag should move cursor");

  await page.evaluate(() => {
    const element = document.querySelector("#virtual-cursor");
    element.addEventListener("pointerdown", event => { window.__cursorPointerId = event.pointerId; }, { once: true });
  });
  const beforeLostCapture = await cursor.boundingBox();
  await page.mouse.move(beforeLostCapture.x + 20, beforeLostCapture.y + 20);
  await page.mouse.down();
  const pointerId = await page.evaluate(() => window.__cursorPointerId);
  await page.evaluate(id => {
    document.querySelector("#virtual-cursor").dispatchEvent(
      new PointerEvent("lostpointercapture", { pointerId: id, bubbles: true }),
    );
  }, pointerId);
  await page.mouse.move(beforeLostCapture.x + 20, beforeLostCapture.y + 20);
  const afterLostCapture = await cursor.boundingBox();
  await page.mouse.move(beforeLostCapture.x + 70, beforeLostCapture.y + 70);
  const afterPostLossMove = await cursor.boundingBox();
  await page.mouse.up();
  assert.ok(Math.abs(afterLostCapture.x - beforeLostCapture.x) < 1 && Math.abs(afterLostCapture.y - beforeLostCapture.y) < 1, "lost pointer capture should stop the active drag");
  assert.ok(Math.abs(afterPostLossMove.x - afterLostCapture.x) < 1 && Math.abs(afterPostLossMove.y - afterLostCapture.y) < 1, "stale drag state must not move cursor after capture loss");

  await cursor.focus();
  const beforeKeys = await cursor.boundingBox();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  const afterKeys = await cursor.boundingBox();
  assert.ok(afterKeys.x >= beforeKeys.x + 4, "ArrowRight should nudge cursor");
  assert.ok(afterKeys.y >= beforeKeys.y + 19, "Shift+ArrowDown should use the larger nudge");

  const desktop = await page.locator("#desktop").boundingBox();
  assert.ok(desktop);
  await page.mouse.move(afterKeys.x + 20, afterKeys.y + 20);
  await page.mouse.down();
  await page.mouse.move(desktop.x + desktop.width - 1, desktop.y + desktop.height - 49, { steps: 8 });
  await page.mouse.up();
  const bounded = await cursor.boundingBox();
  assert.ok(bounded.x >= desktop.x, "cursor must not cross left edge");
  assert.ok(bounded.y >= desktop.y, "cursor must not cross top edge");
  assert.ok(Math.abs((bounded.x + bounded.width) - (desktop.x + desktop.width)) <= 1, "drag must reach and clamp at right edge");
  assert.ok(Math.abs((bounded.y + bounded.height) - (desktop.y + desktop.height - 48)) <= 1, "drag must reach and clamp above taskbar");
  assert.ok(await cursor.evaluate(el => el.classList.contains("tip-left")), "drag hint should flip inward near the right edge");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(50);
  const mobileDesktop = await page.locator("#desktop").boundingBox();
  const mobileCursor = await cursor.boundingBox();
  assert.ok(mobileDesktop && mobileCursor);
  assert.ok(mobileCursor.x + mobileCursor.width <= mobileDesktop.width + 1, "cursor should remain visible at mobile width");
  assert.ok(mobileCursor.y + mobileCursor.height <= mobileDesktop.height - 48 + 1, "cursor should remain above mobile taskbar");

  const beforeResizeDrag = await cursor.boundingBox();
  await page.mouse.move(beforeResizeDrag.x + 20, beforeResizeDrag.y + 20);
  await page.mouse.down();
  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForTimeout(50);
  const afterResizeClamp = await cursor.boundingBox();
  await page.mouse.move(afterResizeClamp.x + 35, afterResizeClamp.y + 35);
  const afterResizePointerMove = await cursor.boundingBox();
  await page.mouse.up();
  assert.ok(Math.abs(afterResizePointerMove.x - afterResizeClamp.x) < 1 && Math.abs(afterResizePointerMove.y - afterResizeClamp.y) < 1, "resize should cancel and rebase an active drag");

  const notepadIcon = page.locator(".desktop-icon").filter({ hasText: "Notepad" });
  await notepadIcon.dblclick();
  const note = page.locator("textarea[aria-label='Document contents']");
  await note.click();
  await note.fill("mobile input remains interactive");
  assert.equal(await note.inputValue(), "mobile input remains interactive", "cursor must not intercept app input");

  // Regression: an existing zero-byte file must remain renameable.
  const explorerWindow = page.locator(".window").filter({ hasText: "File Explorer" });
  // The cursor test minimized Explorer and resized the viewport; restore it before exercising file operations.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator(".task-item").filter({ hasText: "File Explorer" }).click();
  await explorerWindow.waitFor({ state: "visible" });
  page.once("dialog", async dialog => {
    assert.equal(dialog.type(), "prompt");
    await dialog.accept("Empty.txt");
  });
  await explorerWindow.locator("[data-new-file]").click();
  const emptyFile = explorerWindow.locator(".file-entry").filter({ hasText: "Empty.txt" });
  assert.equal(await emptyFile.count(), 1, "new empty file should appear in Explorer");

  const renameAnswers = ["rename", "Renamed-empty.txt"];
  const answerRenamePrompts = async dialog => {
    assert.equal(dialog.type(), "prompt");
    await dialog.accept(renameAnswers.shift());
  };
  page.on("dialog", answerRenamePrompts);
  await emptyFile.click({ button: "right" });
  await page.locator(".file-entry").filter({ hasText: "Renamed-empty.txt" }).waitFor();
  page.off("dialog", answerRenamePrompts);
  assert.equal(await explorerWindow.locator(".file-entry").filter({ hasText: "Renamed-empty.txt" }).count(), 1,
    "renaming a zero-byte file should succeed");

  console.log("PASS: drag, lost-capture cleanup, keyboard, exact bounds, resize cancellation, mobile app input and empty-file rename, hint placement, and accessibility");
} finally {
  await browser.close();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
