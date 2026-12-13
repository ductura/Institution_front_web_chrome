"""PROC-DODATAK-WORD: the sideload manifest of the Ductura task pane."""

from __future__ import annotations

import importlib.util
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("build_manifest", ROOT / "scripts" / "build_manifest.py")
assert _spec is not None and _spec.loader is not None
build_manifest = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_manifest)

NS = {
    "o": "http://schemas.microsoft.com/office/appforoffice/1.1",
    "ov": "http://schemas.microsoft.com/office/taskpaneappversionoverrides",
    "bt": "http://schemas.microsoft.com/office/officeappbasictypes/1.0",
}
ORIGIN = "https://ductura.example"


class ManifestTest(unittest.TestCase):
    def setUp(self) -> None:
        self.root = ElementTree.fromstring(build_manifest.build(ORIGIN).encode("utf-8"))

    def test_word_task_pane_with_the_permission_word_run_needs(self) -> None:
        self.assertEqual(self.root.find("o:Hosts/o:Host", NS).get("Name"), "Document")
        # Office asks ReadWriteDocument for Word.run even for reading; the pane's code only reads (office.ts).
        self.assertEqual(self.root.findtext("o:Permissions", namespaces=NS), "ReadWriteDocument")
        self.assertEqual(self.root.find("o:Requirements/o:Sets/o:Set", NS).get("Name"), "WordApi")

    def test_every_address_is_the_pane_origin(self) -> None:
        urls = [el.get("DefaultValue") for el in self.root.iter() if (el.get("DefaultValue") or "").startswith("http")]
        self.assertGreater(len(urls), 5)
        for url in urls:
            self.assertTrue(url.startswith(ORIGIN + "/aplikacija/"), url)
        self.assertEqual(self.root.find("o:DefaultSettings/o:SourceLocation", NS).get("DefaultValue"), ORIGIN + "/aplikacija/dodatak-word")
        self.assertIsNone(self.root.find("o:AppDomains", NS))

    def test_icons_are_served_by_the_app(self) -> None:
        public = ROOT.parent / "app" / "public"
        icons = [el.get("DefaultValue") for el in self.root.iter() if (el.get("DefaultValue") or "").endswith(".png")]
        self.assertEqual(len(set(icons)), 4)
        for icon in icons:
            path = public / icon.removeprefix(ORIGIN + "/aplikacija/")
            self.assertTrue(path.is_file(), path)
            self.assertEqual(path.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")

    def test_ribbon_button_opens_the_pane(self) -> None:
        action = self.root.find(".//ov:Control/ov:Action", NS)
        self.assertIsNotNone(action)
        self.assertEqual(action.findtext("ov:TaskpaneId", namespaces=NS), "Ductura.Pane")

    def test_only_https_origins(self) -> None:
        self.assertEqual(build_manifest.origin_of("https://localhost:8000"), "https://localhost:8000")
        self.assertEqual(build_manifest.origin_of("https://ductura.example/"), "https://ductura.example")
        for bad in ["http://localhost:8000", "https://user@ductura.example", "https://ductura.example/put", "https://ductura.example?x=1",
                    "javascript:alert(1)", "", " https://ductura.example", "https://", None, 42]:
            self.assertIsNone(build_manifest.origin_of(bad), bad)
        with self.assertRaises(ValueError):
            build_manifest.build("http://ductura.example")

    def test_command_writes_the_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "m.xml"
            self.assertEqual(build_manifest.main(["--origin", ORIGIN, "--out", str(out)]), 0)
            self.assertIn(ORIGIN + "/aplikacija/dodatak-word", out.read_text(encoding="utf-8"))
            self.assertEqual(build_manifest.main(["--origin", "http://x", "--out", str(out)]), 2)


if __name__ == "__main__":
    unittest.main()
