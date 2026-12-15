# Architecture

## Product boundary
Virtual PC is a browser-hosted desktop simulation. Its trust boundary is the embedding browser/ChatGPT app surface. It is not a guest operating system and has no privileged bridge to the user's machine.

## Browser runtime layers
1. Host surface — ChatGPT embedded app container or ordinary modern browser.
2. Desktop shell — DOM desktop, launcher, taskbar, clock and window registry.
3. Window manager — DOM windows with pointer-driven movement and z-order.
4. Applications — Explorer, Notepad, Terminal, Calculator, HTML Studio and Settings.
5. Virtual storage — versioned JSON object persisted to localStorage.
6. Preview isolation — HTML Studio iframe sandbox.

## Optional native Windows target
The repository also contains `native/chatgpt-cpp`, a separate C++17 Win32 application using Microsoft Edge WebView2 to host the official ChatGPT website. It is not a browser app inside the virtual desktop and does not share browser storage. It uses a dedicated WebView2 profile under the Windows user's LocalAppData directory.

The native target is built and tested independently on Windows by `.github/workflows/windows-native-build.yml`. It must not be described as a VM, guest OS, or native process launched from browser JavaScript.

## Virtual filesystem
The browser storage model is a flat map of normalized absolute virtual paths to UTF-8 text content. Folders are implicit. This is suitable for a small workspace, not large binary files or multi-user collaboration.

## Extension points
- Replace localStorage with IndexedDB for larger workspaces and transactional writes.
- Add browser-level Playwright and accessibility tests.
- Harden imported workspace validation and path collisions.
- Keep native desktop build artifacts separate from the browser frontend.
