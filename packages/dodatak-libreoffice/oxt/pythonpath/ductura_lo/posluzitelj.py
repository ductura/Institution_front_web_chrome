"""The two routes of Ductura the extension calls (addin-link-v1, API 1.253.0).

- addin.pair.post    POST /api/v1/addin/pair     {code, application: "libreoffice"}
- addin.records.post POST /api/v1/addin/records  Bearer token, a snapshot or a paste

Nothing else is ever sent: the bodies below are the whole contract. Answers are checked
against the contract; an answer outside it counts as "Ductura does not answer".
"""

from __future__ import annotations

import enum
import json
import re
import urllib.error
import urllib.request
from typing import Callable, NamedTuple

from .tekst import NAJVISE_BAJTOVA, NAJVISE_LIJEPLJENJE

IZVOR = "addin_libreoffice"
APLIKACIJA = "libreoffice"
ISTEK_S = 15
# Pairing runs while the dialog waits in Writer's window: a short timeout, so Writer never hangs long.
ISTEK_UPARIVANJA_S = 5

_TOKEN = re.compile(r"^[A-Za-z0-9_-]{43}$")
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_VRIJEME = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$")


class Ishod(enum.Enum):
    USPJEH = "uspjeh"
    NEPOZNAT_KOD = "nepoznat_kod"  # pair: 404 (unknown, expired, used or revoked code)
    VEZA_PREKINUTA = "veza_prekinuta"  # records: 401 (token revoked in Ductura)
    PREBRZO = "prebrzo"  # 429
    PREVELIKO = "preveliko"  # 413, or a body over 4 MiB not sent at all
    NEDOSTUPNO = "nedostupno"  # network, 5xx, an answer outside the contract
    ODBIJENO = "odbijeno"  # any other refusal (400, 415, 422 ...)


class Uparenje(NamedTuple):
    token: str
    link_id: str
    assignment_id: str


class Odgovor(NamedTuple):
    status: int
    tijelo: bytes


# A transport posts bytes within a timeout in seconds and answers (status, body); it raises
# OSError when there is no answer.
Transport = Callable[[str, "dict[str, str]", bytes, float], Odgovor]


class _BezPreusmjeravanja(urllib.request.HTTPRedirectHandler):
    """A redirect is never followed: the token must not reach another address."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D102
        return None


_OTVARAC = urllib.request.build_opener(_BezPreusmjeravanja())


def urllib_transport(url: str, zaglavlja: "dict[str, str]", tijelo: bytes, istek: float = ISTEK_S) -> Odgovor:
    zahtjev = urllib.request.Request(url, data=tijelo, headers=zaglavlja, method="POST")
    try:
        with _OTVARAC.open(zahtjev, timeout=istek) as odgovor:
            return Odgovor(odgovor.status, odgovor.read(64 * 1024))
    except urllib.error.HTTPError as greska:
        try:
            sadrzaj = greska.read(64 * 1024)
        except OSError:
            sadrzaj = b""
        return Odgovor(greska.code, sadrzaj)


def _json(tijelo: bytes) -> object:
    try:
        return json.loads(tijelo.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return None


def _greska(status: int, za_zapis: bool) -> Ishod:
    if status == 401 and za_zapis:
        return Ishod.VEZA_PREKINUTA
    if status == 404 and not za_zapis:
        return Ishod.NEPOZNAT_KOD
    if status == 429:
        return Ishod.PREBRZO
    if status == 413:
        return Ishod.PREVELIKO
    if status >= 500 or status < 400:
        return Ishod.NEDOSTUPNO
    return Ishod.ODBIJENO


class Klijent:
    """Calls one origin of Ductura (already checked by kod.normaliziraj_adresu)."""

    def __init__(self, adresa: str, transport: Transport = urllib_transport):
        self.adresa = adresa
        self._transport = transport

    def _posalji(self, putanja: str, tijelo: bytes, token: str | None, istek: float = ISTEK_S) -> Odgovor | None:
        zaglavlja = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Ductura-LibreOffice",
        }
        if token is not None:
            zaglavlja["Authorization"] = "Bearer " + token
        try:
            return self._transport(self.adresa + putanja, zaglavlja, tijelo, istek)
        except (OSError, ValueError):
            return None

    def upari(self, kod: str) -> "tuple[Ishod, Uparenje | None]":
        tijelo = json.dumps({"code": kod, "application": APLIKACIJA}).encode("utf-8")
        odgovor = self._posalji("/api/v1/addin/pair", tijelo, None, ISTEK_UPARIVANJA_S)
        if odgovor is None:
            return Ishod.NEDOSTUPNO, None
        if odgovor.status != 200:
            return _greska(odgovor.status, za_zapis=False), None
        podaci = _json(odgovor.tijelo)
        if (
            not isinstance(podaci, dict)
            or set(podaci) != {"token", "linkId", "assignmentId", "source"}
            or not isinstance(podaci["token"], str)
            or not _TOKEN.match(podaci["token"])
            or not isinstance(podaci["linkId"], str)
            or not _UUID.match(podaci["linkId"])
            or not isinstance(podaci["assignmentId"], str)
            or not _UUID.match(podaci["assignmentId"])
            or podaci["source"] != IZVOR
        ):
            return Ishod.NEDOSTUPNO, None
        return Ishod.USPJEH, Uparenje(podaci["token"], podaci["linkId"], podaci["assignmentId"])

    def _zapis(self, token: str, sadrzaj: dict) -> Ishod:
        tijelo = json.dumps(sadrzaj, ensure_ascii=False).encode("utf-8")
        if len(tijelo) > NAJVISE_BAJTOVA:
            return Ishod.PREVELIKO
        odgovor = self._posalji("/api/v1/addin/records", tijelo, token)
        if odgovor is None:
            return Ishod.NEDOSTUPNO
        if odgovor.status != 201:
            return _greska(odgovor.status, za_zapis=True)
        podaci = _json(odgovor.tijelo)
        if (
            not isinstance(podaci, dict)
            or set(podaci) != {"recordId", "source", "receivedAt"}
            or not isinstance(podaci["recordId"], str)
            or not _UUID.match(podaci["recordId"])
            or podaci["source"] != IZVOR
            or not isinstance(podaci["receivedAt"], str)
            or not _VRIJEME.match(podaci["receivedAt"])
        ):
            return Ishod.NEDOSTUPNO
        return Ishod.USPJEH

    def snimka(self, token: str, okidac: str, tekst: str) -> Ishod:
        """A snapshot: the whole text of the linked document; okidac is interval or save."""
        if okidac not in ("interval", "save"):
            raise ValueError(okidac)
        return self._zapis(token, {"kind": "snapshot", "trigger": okidac, "text": tekst})

    def lijepljenje(self, token: str, znakova: int) -> Ishod:
        """The fact of a paste with its length; its content is never read or sent."""
        if not isinstance(znakova, int) or isinstance(znakova, bool) or znakova < 1:
            raise ValueError(znakova)
        return self._zapis(token, {"kind": "paste", "characters": min(znakova, NAJVISE_LIJEPLJENJE)})
