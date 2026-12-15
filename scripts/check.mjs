import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
function checkInlineScript(source, label, tempName) {
  const match = source.match(/<script>([\\s\\S]*?)<\\/script>/i);
  if (!match) throw new Error("No inline application script found in " + label);
  const temp = resolve(tempName);
  try {
    writeFileSync(temp, match[1]);
    const check = spawnSync(process.execPath, ["--check", temp], { encoding: "utf8" });
    if (check.status !== 0) throw new Error(check.stderr || check.stdout || "JavaScript syntax check failed: " + label);
  } finally { try { unlinkSync(temp); } catch {} }
  return match[1];
}
const html = readFileSync(resolve("index.html"), "utf8");
const appScript = checkInlineScript(html, "index.html", ".virtual-pc-check.js");
for (const required of ['id="desktop"', 'sandbox', 'localStorage', 'function safeMath', 'function mkdir', 'id="virtual-cursor"', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'setPointerCapture', 'ArrowLeft']) {
  if (!html.includes(required)) throw new Error("Required Virtual PC feature marker missing: " + required);
}
if (/\\beval\\s*\\(|\\bnew\\s+Function\\b/.test(appScript)) throw new Error("Dynamic code evaluation is prohibited");
if (/allow-same-origin|allow-top-navigation/.test(html)) throw new Error("Preview iframe has unsafe sandbox permissions");
const commandCenter = readFileSync(resolve("command-center.html"), "utf8");
const centerScript = checkInlineScript(commandCenter, "command-center.html", ".command-center-check.js");
for (const required of ['id="launch-desktop"', 'native/chatgpt-cpp/README.md', 'localStorage', 'PointerEvent', 'cannot be detected']) {
  if (!commandCenter.includes(required)) throw new Error("Required command-center contract marker missing: " + required);
}
if (/\\beval\\s*\\(|\\bnew\\s+Function\\b/.test(centerScript)) throw new Error("Dynamic code evaluation is prohibited in command center");
console.log("Virtual PC and Command Center static checks passed.");
