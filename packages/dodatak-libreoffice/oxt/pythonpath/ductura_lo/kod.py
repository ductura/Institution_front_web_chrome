"""The pairing code and the address of Ductura, checked before anything is sent.

The code is what student.addin-link.post shows the student (addin-link-v1): 8 characters
of PAIRING_CODE_ALPHABET. The server upper-cases it and drops spaces and hyphens; the
extension does the same, so a mistyped code is caught here and never leaves the computer.
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit

# Same as server/contracts/routes/addin-link.ts (PAIRING_CODE_ALPHABET, PAIRING_CODE_LENGTH).
ABECEDA_KODA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
DULJINA_KODA = 8

_KOD = re.compile("^[" + ABECEDA_KODA + "]{" + str(DULJINA_KODA) + "}$")
_LOKALNI = {"localhost", "127.0.0.1", "::1"}


def normaliziraj_kod(unos: object) -> str | None:
    """The code as the server reads it, or None when it cannot be a valid code."""
    if not isinstance(unos, str) or len(unos) > 64:
        return None
    kod = re.sub(r"[\s\-]", "", unos).upper()
    return kod if _KOD.match(kod) else None


def normaliziraj_adresu(unos: object) -> str | None:
    """The origin of Ductura (scheme://host[:port]) or None.

    Only https, and plain http only for this computer (local stack). No user, path,
    query or fragment: the token must never travel anywhere but to this origin.
    """
    if not isinstance(unos, str):
        return None
    tekst = unos.strip()
    if not tekst or len(tekst) > 255 or any(c.isspace() for c in tekst):
        return None
    try:
        dijelovi = urlsplit(tekst)
        port = dijelovi.port
    except ValueError:
        return None
    shema = dijelovi.scheme.lower()
    host = (dijelovi.hostname or "").lower()
    if not host or dijelovi.username is not None or dijelovi.password is not None:
        return None
    if dijelovi.path not in ("", "/") or dijelovi.query or dijelovi.fragment:
        return None
    if shema == "https":
        pass
    elif shema == "http" and host in _LOKALNI:
        pass
    else:
        return None
    ime = "[" + host + "]" if ":" in host else host
    return shema + "://" + ime + (":" + str(port) if port is not None else "")
