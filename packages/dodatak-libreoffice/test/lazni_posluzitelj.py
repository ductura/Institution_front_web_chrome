"""A fake Ductura for the two add-in routes, kept to addin-link-v1 (invented data only)."""

from __future__ import annotations

import json
import re

from ductura_lo.posluzitelj import Odgovor

TOKEN = "t" * 43
LINK = "11111111-2222-4333-8444-555555555555"
RAD = "66666666-7777-4888-8999-aaaaaaaaaaaa"
ZAPIS = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff"
KOD = "ABCD2345"


def _json(status: int, tijelo: dict) -> Odgovor:
    return Odgovor(status, json.dumps(tijelo).encode("utf-8"))


class LazniPosluzitelj:
    """Answers like Ductura; records every request (url, headers, decoded body)."""

    def __init__(self):
        self.zahtjevi: list = []
        self.istekovi: list = []
        self.kodovi = {KOD}
        self.opozvano = False
        self.dostupan = True
        self.sljedeci: list = []  # answers to give before the normal ones

    def __call__(self, url: str, zaglavlja: dict, tijelo: bytes, istek: float) -> Odgovor:
        podaci = json.loads(tijelo.decode("utf-8"))
        self.zahtjevi.append((url, dict(zaglavlja), podaci))
        self.istekovi.append(istek)
        if not self.dostupan:
            raise OSError("connection refused")
        if self.sljedeci:
            return self.sljedeci.pop(0)
        if url.endswith("/api/v1/addin/pair"):
            if set(podaci) != {"code", "application"} or podaci["application"] not in ("word", "libreoffice"):
                return _json(422, {"code": "invalid_input"})
            kod = re.sub(r"[\s-]", "", podaci["code"]).upper()
            if kod not in self.kodovi:
                return _json(404, {"code": "not_found"})
            self.kodovi.discard(kod)
            return _json(200, {"token": TOKEN, "linkId": LINK, "assignmentId": RAD,
                               "source": "addin_" + podaci["application"]})
        if url.endswith("/api/v1/addin/records"):
            if zaglavlja.get("Authorization") != "Bearer " + TOKEN or self.opozvano:
                return _json(401, {"code": "unauthorized"})
            snimka = set(podaci) == {"kind", "trigger", "text"} and podaci["kind"] == "snapshot"
            lijepljenje = set(podaci) == {"kind", "characters"} and podaci["kind"] == "paste"
            if not (snimka or lijepljenje):
                return _json(422, {"code": "invalid_input"})
            return _json(201, {"recordId": ZAPIS, "source": "addin_libreoffice",
                               "receivedAt": "2026-12-10T12:00:00.000Z"})
        return _json(404, {"code": "not_found"})

    def zapisi(self) -> list:
        """The bodies sent to addin.records.post, in order."""
        return [podaci for url, _, podaci in self.zahtjevi if url.endswith("/records")]
