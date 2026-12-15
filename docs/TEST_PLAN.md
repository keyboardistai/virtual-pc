# Test plan

## Browser application
1. Load index.html without console syntax errors.
2. Open each app and exercise window lifecycle.
3. Create, rename, delete and open virtual files/folders.
4. Save Notepad changes and reload to verify browser-local persistence.
5. Verify terminal allowlist and rejection of unknown commands.
6. Verify calculator arithmetic and malformed-expression rejection.
7. Verify HTML Studio preview remains sandboxed.
8. Export, reset and import a workspace backup.
9. Test narrow viewport and keyboard focus.

## Native ChatGPT.cpp
1. Run portable structural validation.
2. Run the Windows x64 MSBuild workflow and confirm the executable artifact exists.
3. Launch on Windows with WebView2 Evergreen Runtime installed.
4. Verify initial ChatGPT page load and login through the official site.
5. Verify browser profile persists across application restarts.
6. Verify back, forward, reload, address navigation and URL scheme rejection.
7. Verify New Chat, Explore GPTs, Library and Settings navigate to official website routes.
8. Verify runtime-missing, offline and navigation-failure handling.
9. Confirm closing the app releases WebView2 event handlers and controller.

Do not report native build or runtime tests as passed until the corresponding Windows execution evidence exists.
