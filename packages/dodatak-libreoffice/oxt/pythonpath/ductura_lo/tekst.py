"""The text of a snapshot, prepared as addin.records.post accepts it (addin-link-v1).

At most 1 000 000 code points, no NUL and no lone surrogate. Line ends are made one
form, so the same text gives the same snapshot on Windows and on Linux.
"""

from __future__ import annotations

NAJVISE_ZNAKOVA = 1_000_000
NAJVISE_LIJEPLJENJE = 10_000_000
NAJVISE_BAJTOVA = 4 * 1024 * 1024


def normaliziraj(tekst: str) -> str:
    """One form of line ends; lone surrogates become U+FFFD and NUL is dropped."""
    tekst = tekst.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    if any("\ud800" <= c <= "\udfff" for c in tekst):
        tekst = "".join("�" if "\ud800" <= c <= "\udfff" else c for c in tekst)
    return tekst


def duljina(tekst: str) -> int:
    """The length in code points, as the server counts it."""
    return len(normaliziraj(tekst))


def snimka(tekst: str) -> str | None:
    """The text to send, or None when it is longer than a snapshot may be."""
    cisto = normaliziraj(tekst)
    if len(cisto) > NAJVISE_ZNAKOVA:
        return None
    return cisto
