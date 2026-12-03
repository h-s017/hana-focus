"""Validate local HTML resource and JavaScript module dependencies in the built site."""
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

root = Path("public-site").resolve()

def require_asset(source, value):
    ref = urlsplit(value)
    if ref.scheme or ref.netloc or not ref.path:
        return
    target = (source.parent / unquote(ref.path)).resolve()
    assert target.is_relative_to(root) and target.is_file(), (source.name, value)

class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.source = source

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag in {"script", "img"} and values.get("src"):
            require_asset(self.source, values["src"])
        if tag == "link" and values.get("rel") in {"manifest", "stylesheet", "icon", "apple-touch-icon"}:
            require_asset(self.source, values["href"])

for source in root.glob("*.html"):
    text = source.read_text()
    assert re.search(r"(?i)<!doctype html>", text), source.name
    Page(source).feed(text)

for source in (root / "js").glob("*.mjs"):
    imports = re.findall(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}/[^'"]+)['"]""", source.read_text())
    for specifier in imports:
        require_asset(source, specifier)
print("PASS: staged HTML resources and relative JavaScript imports")

# The six-page generator remains a manual diagnostic. HQ's private schedule
# is managed outside this repository and has no duplicate Actions trigger here.
workflows = Path(".github/workflows")
legacy = (workflows / "social-editor.yml").read_text()
trigger = legacy.split("on:\n", 1)[1].split("\npermissions:", 1)[0]
assert re.findall(r"(?m)^  ([a-z_]+):", trigger) == ["workflow_dispatch"]
assert not (workflows / "office-release-readiness.yml").exists()
assert not (workflows / "pwa-validate.yml").exists()
print("PASS: retired release hooks are absent and legacy Social Editor is manual only")
