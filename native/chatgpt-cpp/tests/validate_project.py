"""Portable structural checks; these do not replace an MSVC build."""
from pathlib import Path
import xml.etree.ElementTree as ET
root = Path(__file__).resolve().parents[1]
project = root / "ChatGPTcpp.vcxproj"
manifest = root / "resources" / "app.manifest"
source = root / "src" / "main.cpp"
ET.parse(project)
ET.parse(manifest)
code = source.read_text(encoding="utf-8")
assert "Microsoft.Web.WebView2" in project.read_text(encoding="utf-8")
for marker in ("https://chatgpt.com/", "CreateCoreWebView2EnvironmentWithOptions", "CreateCoreWebView2Controller", "FOLDERID_LocalAppData", "remove_NavigationStarting", "Only HTTP and HTTPS addresses are supported."):
    assert marker in code, f"Missing implementation marker: {marker}"
assert "Recent Chats" not in code
print("PASS: project and manifest XML; WebView2, persistent profile, navigation and cleanup markers")
print("LIMIT: structural checks do not establish MSVC compilation or Windows runtime success")
