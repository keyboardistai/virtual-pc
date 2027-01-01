# Virtual PC — browser desktop and native companion

A coordinated project with three separately testable deliverables:

1. **Virtual PC Desktop** — self-contained HTML/CSS/JavaScript desktop simulation.
2. **ChatGPT.cpp** — optional native Windows C++17 application hosting the official ChatGPT website through WebView2.
3. **Command Center** — a lightweight browser dashboard linking the two deliverables and reporting only capabilities it can actually observe.

## GitHub Pages

The repository uses one curated GitHub Actions deployment pipeline. Before the first deployment, a repository administrator must enable GitHub Pages once: open **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**, and save. The deployment workflow cannot perform this one-time administrative setup with the repository-scoped Actions token.

After Pages is enabled, every push to `main` builds and validates a clean `_site/` artifact, then deploys it to GitHub Pages. You can also run **Actions → Deploy Virtual PC to GitHub Pages → Run workflow** manually. The Command Center is published as the landing page and the browser desktop at /desktop.html. No custom domain is configured. A successful Actions deployment confirms publication, but the public site still requires a separate browser check for live rendering and runtime behavior.

## Start here

Published site: [Command Center](https://keyboardistai.github.io/virtual-pc/) · [Virtual PC Desktop](https://keyboardistai.github.io/virtual-pc/desktop.html). For local development, serve the repository with `python -m http.server 8000` and visit `http://localhost:8000/command-center.html`; open `http://localhost:8000/index.html` for the desktop source directly.

## Virtual PC Desktop

- Desktop, launcher, taskbar, clock, movable application windows.
- Virtual file explorer and file/folder create, rename, delete, and open operations.
- Notepad, allowlisted simulated terminal, arithmetic calculator, sandboxed HTML Studio.
- Workspace persistence in browser localStorage, JSON import/export, reset.
- Draggable virtual cursor with pointer/touch input and keyboard nudging.

## Native ChatGPT.cpp

The native application is an independent Windows executable. See [native build and runtime instructions](native/chatgpt-cpp/README.md). It requires Windows 10/11 x64, Visual Studio 2022 C++ tooling, the Windows SDK, NuGet restore access, and Microsoft Edge WebView2 Evergreen Runtime.

## MCP Desktop Tools

The native toolchain includes a local Node.js MCP client for the Nuphus desktop/browser automation server. See [MCP Desktop Tools](native/chatgpt-cpp/mcp-desktop-tools/README.md). It launches Nuphus over stdio, discovers the server's actual tool catalog, and requires explicit operator confirmation for every tool not explicitly annotated read-only. The client is a developer/operator bridge; it is not yet embedded in the ChatGPT.cpp WebView2 window.

## Integration boundaries

The browser desktop, command center, and native application are separate runtimes. Browser JavaScript cannot launch or inspect the native Windows process, read its WebView2 profile, or claim native telemetry. Browser localStorage and the native WebView2 profile are independent. The command center does not fabricate native availability or process state.

The browser version cannot boot Windows, execute native applications, access host files, run arbitrary shell commands, or control the user's computer. Terminal commands operate only on the virtual file tree. The HTML preview iframe is sandboxed but is not a guarantee against hostile content.

## Checks and evidence

- npm run check — static JavaScript and application contract checks.
- npm run test:browser — Playwright cursor, pointer-capture, bounds, and mobile-input acceptance against the source desktop.
- npm run test:pages — end-to-end Chromium acceptance against the generated `_site/` artifact, including application workflows and persistence.
- npm run build:pages and npm run check:pages — reproducible static deployment build and route/documentation assertions.
- Windows Actions workflow — native Release x64 compilation and executable artifact verification.

A successful native CI build proves compilation and artifact production only. It does not establish interactive runtime acceptance, sign-in, WebView2 installation on a particular machine, or end-to-end native/browser integration.

See [Architecture](architecture/ARCHITECTURE.md), [Security](docs/SECURITY.md), [Installation](docs/INSTALLATION.md), and [Test plan](docs/TEST_PLAN.md).
