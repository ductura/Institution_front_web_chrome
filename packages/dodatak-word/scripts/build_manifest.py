"""PROC-DODATAK-WORD: builds the sideload manifest of the Ductura task pane for one origin of Ductura.

    python3 -I -B scripts/build_manifest.py [--origin https://ductura.example] [--out dist/ductura-word.xml]

The origin is Ductura's own (the pane and its icons are served from /aplikacija/dodatak-word there). Office
loads add-ins only over https; plain http is refused, also for localhost. Python, as for the LibreOffice
extension, because the no-direct-api guard allows no node: imports in a package's shipped files.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "manifest" / "manifest.template.xml"
DEFAULT_ORIGIN = "https://localhost:8000"
DEFAULT_OUT = ROOT / "dist" / "ductura-word.xml"


def origin_of(value: object) -> str | None:
    """scheme://host[:port] over https only, or None. No user, path, query or fragment."""
    if not isinstance(value, str) or not value or len(value) > 255 or any(c.isspace() for c in value):
        return None
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
        return None
    if parts.path not in ("", "/") or parts.query or parts.fragment:
        return None
    host = parts.hostname
    if ":" in host:
        host = f"[{host}]"
    return f"https://{host}" + (f":{port}" if port is not None else "")


def build(origin: str) -> str:
    """The manifest text for an origin accepted by origin_of; parsed once, so a broken template fails here."""
    if origin_of(origin) != origin:
        raise ValueError("origin must be an https origin")
    text = TEMPLATE.read_text(encoding="utf-8").replace("{{origin}}", origin)
    if "{{" in text:
        raise ValueError("template has an unfilled placeholder")
    ElementTree.fromstring(text.encode("utf-8"))
    return text


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--origin", default=DEFAULT_ORIGIN)
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    args = parser.parse_args(argv)
    origin = origin_of(args.origin)
    if origin is None:
        print("Adresa Ducture mora biti https izvor, npr. https://ductura.example", file=sys.stderr)
        return 2
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(build(origin), encoding="utf-8")
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
