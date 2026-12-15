import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const output = resolve(root, "_site");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

function copy(source, destination) {
  const target = resolve(output, destination);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(resolve(root, source), target, { recursive: true });
}

copy("index.html", "desktop.html");
const commandCenter = readFileSync(resolve(root, "command-center.html"), "utf8")
  .replaceAll("./index.html", "./desktop.html");
writeFileSync(resolve(output, "index.html"), commandCenter, "utf8");
copy("architecture", "architecture");
copy("docs", "docs");
copy("native/chatgpt-cpp/README.md", "native/chatgpt-cpp/README.md");
copy("README.md", "README.md");

const required = [
  "index.html",
  "desktop.html",
  "architecture/ARCHITECTURE.md",
  "docs/INSTALLATION.md",
  "docs/SECURITY.md",
  "docs/TEST_PLAN.md",
  "native/chatgpt-cpp/README.md",
];
for (const file of required) {
  const { existsSync } = await import("node:fs");
  if (!existsSync(resolve(output, file))) throw new Error("Pages output missing required file: " + file);
}
console.log("GitHub Pages site built at _site/ with Command Center as the landing page.");
