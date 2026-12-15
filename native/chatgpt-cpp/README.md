# ChatGPT.cpp — native Windows desktop client

This optional native target lives beside the existing Virtual PC browser simulation. It hosts the real https://chatgpt.com/ website using Microsoft Edge WebView2. It is a separate Windows executable, not an operating-system emulator.

## Requirements
- Windows 10/11 x64
- Visual Studio 2022 with Desktop development with C++
- Windows 10/11 SDK
- NuGet restore access
- Microsoft Edge WebView2 Evergreen Runtime
- Internet access and a ChatGPT account for signed-in features

## Build
Open ChatGPTcpp.sln, select x64 / Release, restore NuGet packages, then build. Or run build.ps1 in PowerShell. Output: bin\x64\Release\ChatGPT.cpp.exe.

## Runtime
The app creates a dedicated browser profile under %LOCALAPPDATA%\ChatGPT.cpp\WebView2. Authentication, account session, chat history, uploads and model availability are controlled by the official ChatGPT website and the user's account.

No website scraping, script injection, credential collection or fabricated Recent Chats are used. New Chat navigates to the official ChatGPT home route; the website controls conversation state.

## Relationship to Virtual PC
- /index.html remains the self-contained browser desktop simulation.
- /native/chatgpt-cpp is a separately compiled native Windows application.
- Browser virtual storage and the native WebView2 profile are independent.
- Browser JavaScript cannot launch this native executable.

## Evidence status
Portable structural checks are available. A successful MSVC build and runtime test are established only after the Windows Actions workflow completes successfully.
