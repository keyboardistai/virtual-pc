# Installation and setup

## Browser Virtual PC
Open `index.html` in a current browser, or run `python -m http.server 8000` and open `http://localhost:8000`. The virtual workspace is browser-origin scoped.

## Native ChatGPT.cpp for Windows
1. Use Windows 10/11 x64.
2. Install Visual Studio 2022 with Desktop development with C++ and a Windows SDK.
3. Ensure the Microsoft Edge WebView2 Evergreen Runtime is installed.
4. Open `native/chatgpt-cpp/ChatGPTcpp.sln`.
5. Select x64 / Release, restore NuGet packages, build, and run.
6. Alternatively, run `native/chatgpt-cpp/build.ps1` in PowerShell.

The native application uses its own WebView2 profile under `%LOCALAPPDATA%\ChatGPT.cpp\WebView2`. It does not share browser virtual workspace data.

## CI
The **Native ChatGPT.cpp Windows x64 build** workflow runs portable checks and an actual MSBuild Release x64 compilation on GitHub-hosted Windows. The executable artifact is published only if compilation succeeds.
