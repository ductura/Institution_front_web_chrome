"""The link kept on this computer, in the user's LibreOffice profile, so that reopening
the same file keeps the link. One file, readable only by the user where the system allows.

Kept: the address of Ductura, the token, the two identifiers and the file the link
belongs to. Never the text of the document.
"""

from __future__ import annotations

import json
import os
import re
from typing import NamedTuple

VERZIJA = 1
_TOKEN = re.compile(r"^[A-Za-z0-9_-]{43}$")


class SpremljenaVeza(NamedTuple):
    adresa: str
    token: str
    link_id: str
    assignment_id: str
    dokument: str  # the file URL of the linked document; "" for a document never saved


class Pohrana:
    def __init__(self, putanja: str):
        self.putanja = putanja

    def _citaj(self) -> dict:
        try:
            with open(self.putanja, "r", encoding="utf-8") as datoteka:
                podaci = json.load(datoteka)
        except (OSError, ValueError):
            return {}
        return podaci if isinstance(podaci, dict) and podaci.get("verzija") == VERZIJA else {}

    def _pisi(self, podaci: dict) -> None:
        mapa = os.path.dirname(self.putanja)
        if mapa:
            os.makedirs(mapa, exist_ok=True)
        privremena = self.putanja + ".novo"
        opisnik = os.open(privremena, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(opisnik, "w", encoding="utf-8") as datoteka:
            json.dump(dict(podaci, verzija=VERZIJA), datoteka)
        os.replace(privremena, self.putanja)

    def veza(self) -> SpremljenaVeza | None:
        zapis = self._citaj().get("veza")
        if not isinstance(zapis, dict):
            return None
        try:
            veza = SpremljenaVeza(**{k: zapis[k] for k in SpremljenaVeza._fields})
        except (KeyError, TypeError):
            return None
        if not all(isinstance(v, str) for v in veza) or not _TOKEN.match(veza.token):
            return None
        return veza

    def spremi_vezu(self, veza: SpremljenaVeza) -> None:
        podaci = self._citaj()
        podaci["veza"] = veza._asdict()
        self._pisi(podaci)

    def zaboravi_vezu(self) -> None:
        podaci = self._citaj()
        if "veza" in podaci:
            del podaci["veza"]
            self._pisi(podaci)

    def adresa(self, zadana: str) -> str:
        adresa = self._citaj().get("adresa")
        return adresa if isinstance(adresa, str) and adresa else zadana

    def spremi_adresu(self, adresa: str) -> None:
        podaci = self._citaj()
        podaci["adresa"] = adresa
        self._pisi(podaci)
