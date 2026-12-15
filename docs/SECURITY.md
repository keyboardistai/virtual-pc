# Security model

## Browser simulation
The browser app runs as client-side code within the browser/embedding host. It has no native shell, process spawning, host filesystem access, credential collection or network scanning. Terminal commands operate only on the virtual filesystem. HTML Studio uses a sandboxed iframe; do not inspect hostile HTML with it. localStorage is origin scoped and is not a secret store.

## Native ChatGPT.cpp
The native client is a WebView2 wrapper around the official ChatGPT website. It uses a dedicated per-user browser profile so the website can manage its own session. It does not scrape private website internals, inject scripts, request passwords, or implement an unofficial authentication flow. The address bar accepts only HTTP and HTTPS. The website and account remain responsible for authentication, account data and available features.

## Separation
The browser virtual filesystem and native WebView2 profile are independent. The browser frontend cannot launch the native executable or access its profile. Do not add a JavaScript-to-native bridge for arbitrary commands or filesystem access.

## Residual risks
- Website content and routes can change independently of the native wrapper.
- WebView2 Runtime and internet connectivity are required.
- Browser localStorage may be cleared or unavailable.
- Imported workspace JSON and user-authored preview HTML are untrusted.
