# Virtual PC — browser desktop and native companion

A coordinated project with three separately testable deliverables:

1. **Virtual PC Desktop** — self-contained HTML/CSS/JavaScript desktop simulation.
2. **ChatGPT.cpp** — optional native Windows C++17 application hosting the official ChatGPT website through WebView2.
3. **Command Center** — a lightweight browser dashboard that links to both deliverables and reports only capabilities it can actually observe.

## Start here

Open [Command Center](command-center.html) for the project entry point, or open [Virtual PC Desktop](index.html) directly. For local development, serve the repository with a static HTTP server (for example, `python -m http.server 8000`) and visit `http://localhost:8000/command-center.html`.

## Virtual PC Desktop

- Desktop, launcher, taskbar, clock, movable application windows.
- Virtual file explorer and file/folder create, rename, delete, and open operations.
- Notepad, allowlisted simulated terminal, arithmetic calculator, sandboxed HTML Studio.
- Workspace persistence in browser localStorage, JSON import/export, reset.
- Draggable virtual cursor with pointer/touch input and keyboard nudging.

## Native ChatGPT.cpp

The native application is an independent Windows executable. See [native build and runtime instructions](native/chatgpt-cpp/README.md). It requires Windows 10/11 x64, Visual Studio 2022 C++ tooling, the Windows SDK, NuGet restore access, and Microsoft Edge WebView2 Evergreen Runtime.

## Integration boundaries

The browser desktop, command center, and native application are separate runtimes. Browser JavaScript cannot launch or inspect the native Windows process, read its WebView2 profile, or claim native telemetry. Browser localStorage and the native WebView2 profile are independent. The command center therefore does not fabricate native availability or process state.

The embedded/browser version cannot boot Windows, execute native applications, access host files, run arbitrary shell commands, or control the user's computer. Terminal commands operate only on the virtual file tree. The HTML preview iframe is sandboxed but is not a guarantee against hostile content.

## Checks and evidence

Run `npm run check` for static JavaScript and project contract checks. Run `npm run test:browser` in an environment with the configured Playwright browser to exercise cursor interactions. The Windows Actions workflow restores and builds the native target in Release x64 and verifies the executable artifact.

A successful native CI build proves compilation and artifact production only. It does not establish interactive runtime acceptance, sign-in, WebView2 installation on a particular machine, or end-to-end native/browser integration.

See [Architecture](architecture/ARCHITECTURE.md), [Security](docs/SECURITY.md), [Installation](docs/INSTALLATION.md), and [Test plan](docs/TEST_PLAN.md).
