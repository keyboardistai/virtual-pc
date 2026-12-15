import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const required = [
  "index.html",
  "desktop.html",
  "README.md",
  "architecture/ARCHITECTURE.md",
  "docs/INSTALLATION.md",
  "docs/SECURITY.md",
  "docs/TEST_PLAN.md",
  "native/chatgpt-cpp/README.md",
];
for (const file of required) assert.ok(existsSync("_site/" + file), "missing Pages output: " + file);
const landing = readFileSync("_site/index.html", "utf8");
assert.ok(landing.includes('href="./desktop.html"'), "landing page must link to the deployed desktop path");
assert.ok(landing.includes("Native build and install instructions") || landing.includes("native/chatgpt-cpp/README.md"), "landing page must retain native setup instructions");
const desktop = readFileSync("_site/desktop.html", "utf8");
assert.ok(desktop.includes('id="desktop"'), "desktop application must be present in Pages output");
const readme = readFileSync("_site/README.md", "utf8");
assert.ok(readme.includes("https://keyboardistai.github.io/virtual-pc/"), "README must link to the published Command Center route");
assert.ok(readme.includes("https://keyboardistai.github.io/virtual-pc/desktop.html"), "README must link to the published desktop route");
assert.ok(!readme.includes("[Command Center](command-center.html)"), "README must not advertise an unpublished Pages route");
console.log("GitHub Pages output contract passed.");
