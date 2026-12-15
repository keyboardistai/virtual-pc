# Virtual PC

A self-contained browser-based desktop simulation with a separate optional native Windows ChatGPT client.

## Browser application
Open [index.html](index.html) in a modern browser or run `python -m http.server 8000` and visit `http://localhost:8000`.

Includes a desktop shell, launcher, taskbar, movable windows, virtual file explorer, Notepad, allowlisted simulated terminal, calculator, sandboxed HTML Studio, browser-local persistence, and JSON import/export.

**Boundary:** this is a browser simulation, not Windows, a VM, remote desktop, or a host operating-system shell. Its terminal only operates on the virtual file tree. It cannot execute native applications or access host files.

## Optional native Windows application: ChatGPT.cpp
A separate C++17 / WebView2 desktop application is included at [native/chatgpt-cpp](native/chatgpt-cpp). It opens the real https://chatgpt.com/ website in a native Win32 window, with browser navigation and a persistent WebView2 profile.

Build on Windows with Visual Studio 2022, Desktop development with C++, Windows SDK, and the WebView2 Evergreen Runtime. Open `native/chatgpt-cpp/ChatGPTcpp.sln` or run `native/chatgpt-cpp/build.ps1`.

The native client does not turn the browser simulation into an operating system and cannot be launched by the browser page. The two applications have separate runtimes and storage.

## Validation
- Browser app: `npm run check` (Node.js required).
- Native project: `python native/chatgpt-cpp/tests/validate_project.py` (portable structural checks).
- Actual native build: GitHub Actions workflow **Native ChatGPT.cpp Windows x64 build** runs MSBuild on Windows and uploads the executable only after a successful build.

See [architecture](architecture/ARCHITECTURE.md), [security](docs/SECURITY.md), and [native project instructions](native/chatgpt-cpp/README.md).
