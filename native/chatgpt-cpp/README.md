# ChatGPT.cpp — native Windows desktop client

This is an optional native Windows desktop target alongside the existing Virtual PC browser simulation. It hosts the real https://chatgpt.com/ website using Microsoft Edge WebView2.

It does not replace, modify, or claim to upgrade the browser simulation into a real operating system. It is a separate Windows executable.

## Requirements
- Windows 10/11 x64
- Visual Studio 2022 with Desktop development with C++
- Windows 10/11 SDK
- NuGet restore access
- Microsoft Edge WebView2 Evergreen Runtime
- Internet access and a ChatGPT account for signed-in features

## Build
Open ChatGPTcpp.sln, select x64 / Release, restore NuGet packages, then build. Or run:
```powershell
.\build.ps1
```
Output: `bin\x64\Release\ChatGPT.cpp.exe`.

## Runtime
The application creates a dedicated browser profile under `%LOCALAPPDATA%\ChatGPT.cpp\WebView2`. Authentication, account session, chat history, file uploads, and model availability are controlled by the official ChatGPT website and the user's account.

The application does not scrape private website internals, inject scripts, store ChatGPT credentials, or fabricate recent conversations. The New Chat control navigates to the official ChatGPT home route; the website controls the actual conversation state.

## Relationship to Virtual PC
- `/index.html` remains the self-contained browser-based desktop simulation.
- `/native/chatgpt-cpp` is a separately compiled native Windows application.
- Browser virtual storage and the native WebView2 profile are independent.
- A browser page cannot launch the native executable. Users build and run the native target on Windows.

## Evidence status
Portable structural checks are available. A successful MSVC build and runtime test are only established when the Windows Actions workflow completes successfully. No local Windows build is claimed by this source package.
