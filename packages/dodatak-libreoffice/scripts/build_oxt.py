"""PROC-DODATAK-LO: builds the LibreOffice extension (.oxt, a zip) from oxt/.

    python3 scripts/build_oxt.py [--out <dir>]   (default: dist/)

The texts come only from messages.hr.ts: {{key}} in the XML templates is replaced by the
XML-escaped text, and every text goes into pythonpath/ductura_lo/tekstovi.json for the
Python code. The archive is byte-for-byte the same for the same sources (sorted entries,
one fixed time), so two builds can be compared. test/oxt.test.mjs checks that the texts
read here are exactly what TypeScript reads from messages.hr.ts.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

PAKET = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
IZVOR = os.path.join(PAKET, "oxt")
PREDLOSCI = {"Addons.xcu", "description.xml"}
PREDLOZAK = re.compile(r"\{\{([A-Za-z.]+)\}\}")
VRIJEME = (1980, 1, 1, 0, 0, 0)


def tekstovi() -> "dict[str, str]":
    """The object of messages.hr.ts: flat keys and plain strings, read as JSON."""
    with open(os.path.join(PAKET, "messages.hr.ts"), encoding="utf-8") as datoteka:
        izvor = datoteka.read()
    pogodak = re.search(r"=\s*(\{.*?\})\s*as const;", izvor, re.S)
    if pogodak is None:
        raise ValueError("messages.hr.ts: no `= { ... } as const;` object")
    objekt = re.sub(r",(\s*\})", r"\1", pogodak.group(1))
    podaci = json.loads(objekt)
    if not all(isinstance(k, str) and isinstance(v, str) for k, v in podaci.items()):
        raise ValueError("messages.hr.ts: only plain strings")
    return podaci


def sadrzaj() -> "tuple[str, dict[str, bytes]]":
    """The version and the files of the extension: archive path -> bytes."""
    with open(os.path.join(PAKET, "package.json"), encoding="utf-8") as datoteka:
        verzija = json.load(datoteka)["version"]
    poruke = tekstovi()
    zamjene = dict(poruke, verzija=verzija)
    datoteke: "dict[str, bytes]" = {}
    for mapa, podmape, imena in os.walk(IZVOR):
        podmape[:] = sorted(m for m in podmape if m != "__pycache__")
        for ime in imena:
            if ime.endswith(".pyc"):
                continue
            put = os.path.join(mapa, ime)
            relativno = os.path.relpath(put, IZVOR).replace(os.sep, "/")
            with open(put, "rb") as datoteka:
                bajtovi = datoteka.read()
            if relativno in PREDLOSCI:
                def zamijeni(m, relativno=relativno):
                    if m.group(1) not in zamjene:
                        raise ValueError("%s: unknown text {{%s}}" % (relativno, m.group(1)))
                    return escape(zamjene[m.group(1)], {'"': "&quot;"})
                bajtovi = PREDLOZAK.sub(zamijeni, bajtovi.decode("utf-8")).encode("utf-8")
            datoteke[relativno] = bajtovi
    datoteke["pythonpath/ductura_lo/tekstovi.json"] = (
        json.dumps(poruke, ensure_ascii=False, indent=2) + "\n"
    ).encode("utf-8")
    datoteke["description/opis.hr.txt"] = (poruke["opis"] + "\n").encode("utf-8")
    return verzija, datoteke


def gradi(izlaz: str = os.path.join(PAKET, "dist")) -> "tuple[str, str, list[str]]":
    """Writes the .oxt; answers its path, its sha256 and the archive paths."""
    verzija, datoteke = sadrzaj()
    os.makedirs(izlaz, exist_ok=True)
    put = os.path.join(izlaz, "ductura-libreoffice-%s.oxt" % verzija)
    with zipfile.ZipFile(put, "w") as arhiva:
        for ime in sorted(datoteke):
            info = zipfile.ZipInfo(ime, VRIJEME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            arhiva.writestr(info, datoteke[ime], compresslevel=9)
    with open(put, "rb") as datoteka:
        sazetak = hashlib.sha256(datoteka.read()).hexdigest()
    return put, sazetak, sorted(datoteke)


if __name__ == "__main__":
    argumenti = sys.argv[1:]
    izlaz = argumenti[argumenti.index("--out") + 1] if "--out" in argumenti else os.path.join(PAKET, "dist")
    put, sazetak, imena = gradi(izlaz)
    print(put)
    print("%d files, sha256 %s" % (len(imena), sazetak))
