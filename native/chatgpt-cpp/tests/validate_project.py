"""Portable structural checks; these do not replace an MSVC build."""
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "ChatGPTcpp.vcxproj"
MANIFEST = ROOT / "resources" / "app.manifest"
SOURCE = ROOT / "src" / "main.cpp"
project = ET.parse(PROJECT).getroot()
manifest = ET.parse(MANIFEST).getroot()
source = SOURCE.read_text(encoding="utf-8")
assert project.tag.endswith("Project")
assert manifest.tag.endswith("assembly")
assert "Microsoft.Web.WebView2" in PROJECT.read_text(encoding="utf-8")
assert "https://chatgpt.com/" in source
assert "CreateCoreWebView2EnvironmentWithOptions" in source
assert "CreateCoreWebView2Controller" in source
assert "std::filesystem::create_directories" in source
assert "remove_NavigationStarting" in source
assert "Only HTTP and HTTPS addresses are supported." in source
assert "void Layout(HWND h)" in source
assert "Layout(h);" in source
assert "Recent Chats" not in source
print("PASS: project XML, manifest, WebView2 integration, persistence, navigation, layout and cleanup markers")
print("LIMIT: structural checks are not an MSVC build or Windows runtime test")
