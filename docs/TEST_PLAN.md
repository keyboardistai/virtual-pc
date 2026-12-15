# Test plan

## Automated CI checks

- `node scripts/check.mjs`: embedded desktop and command-center JavaScript syntax plus key security/feature contracts.
- `node scripts/cursor-browser-check.mjs`: Chromium pointer drag, lost-capture cleanup, keyboard movement, viewport/taskbar bounds, resize cancellation, mobile input, and accessibility label against source desktop.
- `node scripts/pages-browser-check.mjs`: Chromium end-to-end checks against the generated `_site/` artifact: Command Center route, desktop launch, seeded Explorer folders, file create/rename/delete, Notepad persistence, Terminal allowlist, Calculator, sandboxed preview isolation, workspace export/import/reset, and uncaught page errors.
- `node scripts/build-pages.mjs` and `node scripts/check-pages.mjs`: clean Pages artifact generation, required-file checks, published URL assertions, and README route consistency.
- GitHub Actions lint validates workflow syntax and permissions.
- Windows workflow restores and builds Release x64 and verifies the native executable artifact.

## Manual browser smoke tests

1. Open the command center and launch the browser desktop.
2. Confirm desktop icons, launcher, taskbar and clock render.
3. Open each app; open an already-running app and verify its window is restored.
4. Drag a window; minimize, restore, maximize and close it.
5. Explorer: create folder/file, navigate, rename, delete, open a text file.
6. Notepad: edit/save, reload browser, verify persistence.
7. Terminal: run help, pwd, ls, mkdir, touch, cat, echo and date; verify unknown commands are rejected.
8. Verify terminal cannot execute arbitrary OS commands.
9. Calculator: evaluate 2+3*4 and (12+3)*4; reject malformed expressions and division by zero.
10. HTML Studio: preview a basic heading and script in sandbox; verify preview cannot access parent DOM.
11. Settings: export, reset, import and verify file content.
12. Import malformed JSON and confirm a visible error with no app crash.
13. Test narrow viewport and keyboard focus outlines.
14. On the deployed Pages site, verify the command-center landing page, `desktop.html`, native build instructions, and documentation links.

## Native runtime acceptance — not covered by compile CI

On a Windows 10/11 x64 machine with WebView2 Evergreen Runtime:
- Launch the Release executable and verify first render of `https://chatgpt.com/`.
- Verify sign-in is performed only by the official website and persists after restart.
- Verify Back, Forward, Reload, address navigation, New Chat, resize, close and relaunch.
- Verify missing-runtime/network errors are visible and shutdown does not hang.
- Confirm the browser desktop and native WebView2 profile remain independent.

## Regression/security checks

- Seeded Documents and Projects folders are visible from the virtual root, including after migration from older relative-path localStorage keys.
- Relative paths in imported workspace JSON are normalized to the virtual root; malformed imports are rejected without replacing the current workspace.
- Filenames containing HTML characters render as text, not markup.
- File path traversal such as ../../outside remains inside virtual root after normalization.
- Terminal rm requires confirmation and affects only virtual files.
- Calculator never invokes eval or Function.
- Preview iframe lacks allow-same-origin and allow-top-navigation.
- No external service requests are made by the baseline browser frontend.
- Pages artifact contains only intended static UI and documentation files, not source build outputs or secrets.

## Known coverage gaps

- Non-Chromium browser-engine behavior still needs additional automated coverage or manual acceptance. Window-manager lifecycle now has Chromium regression coverage for stacking, maximize/restore, minimize/taskbar restore, close/reopen, drag bounds, and mobile viewport containment.
- Physical touch hardware and non-Chromium browser engines have not been manually validated.
- Native interactive runtime acceptance requires a real Windows desktop session and is not claimed by CI compile success.
