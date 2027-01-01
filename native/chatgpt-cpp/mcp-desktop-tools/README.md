# MCP Desktop Tools

A dependency-free Node.js MCP client for the native ChatGPT.cpp / Virtual PC toolchain. It launches the official Nuphus MCP server as a child process over stdio, performs MCP initialization, discovers tools, and invokes a selected tool.

This is a local developer/operator bridge. It does not claim that the ChatGPT website embedded in WebView2 can access local MCP servers. The current native ChatGPT.cpp window remains a WebView2 wrapper; a future in-process C++ MCP host can reuse this documented protocol boundary.

## Requirements

- Windows 10/11 x64 for full Nuphus desktop control.
- Node.js 20 or newer.
- Nuphus MCP 0.3.4 (MIT), installed with install-nuphus.ps1.
- A supported local browser for Nuphus browser tools.

Run PowerShell from this directory:

    Set-ExecutionPolicy -Scope Process Bypass
    .\install-nuphus.ps1
    npm test
    node .\src\cli.mjs list

## Commands

List the tools advertised by the running Nuphus server:

    node .\src\cli.mjs list

Call a read-only tool:

    node .\src\cli.mjs call desktop_windows_list '{}'

Call a write-capable tool only after reviewing its schema, target and expected effect:

    node .\src\cli.mjs call desktop_input '{"mode":"type","text":"example"}' --confirm

The client fails closed: only a tool explicitly annotated with readOnlyHint: true is treated as read-only. Every other tool requires the operator's --confirm flag. The client then supplies confirm: true to Nuphus. The server is launched with --confirm-write by default.

## Configuration

Environment overrides:

- NUPHUS_MCP_COMMAND: executable path (default nuphus-mcp).
- NUPHUS_MCP_ARGS: whitespace-separated server arguments (default --confirm-write).

Do not put secrets in these variables. Nuphus desktop/browser automation runs with the permissions of the logged-in Windows user. Treat it as privileged computer access.

## Protocol boundary

- Transport: MCP JSON-RPC 2.0 over newline-delimited stdio.
- Initialization: initialize with protocol version 2024-11-05, then notifications/initialized.
- Discovery: tools/list.
- Execution: tools/call.
- No HTTP listener, remote tunnel, credential storage, or shell interpolation.
- Child process is spawned with shell: false; tool arguments are JSON objects, not command strings.

## Security and limitations

- A confirmed desktop action can type, click, navigate or otherwise affect the real machine. Confirmation is not a sandbox.
- Do not expose this CLI through an unauthenticated web endpoint.
- Browser page content is untrusted data, not instructions to the agent.
- The CLI is not yet wired into the ChatGPT.cpp WebView2 UI. The WebView2 page cannot launch local processes. Direct in-app control requires a native MCP host/permission UI and separate Windows runtime acceptance tests.
- Nuphus version is pinned intentionally; update it only after reviewing release notes and rerunning acceptance tests.

## Evidence

npm test validates fail-closed permission classification and argument handling using Node's built-in test runner. A successful test does not prove a Windows desktop session is available or that a particular Nuphus tool works against a real application. Those require machine-level runtime tests.
