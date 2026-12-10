"""The link of one document with Ductura, without LibreOffice (uno_most.py is the bridge).

- Pairing binds exactly the document in which the code was typed; every other open
  document stays unlinked and nothing is ever read from it.
- Snapshots of the whole text of that document: right after pairing, every INTERVAL_S
  seconds when the text changed, and after each save of the file. Never two within the
  server's 10 seconds (a waiting save snapshot is sent when the window passes).
- A paste is sent as a fact with its length; its content is never read.
- Disconnecting forgets the token at once. A 401 from Ductura means the student
  disconnected it there: the link is forgotten the same way and shown as broken.

A document is any object with url(), tekst(), naziv() and je_isti(other).
"""

from __future__ import annotations

import enum
import threading
from typing import Callable

from . import kod as kodovi
from . import tekst as tekstovi
from .pohrana import Pohrana, SpremljenaVeza
from .posluzitelj import Ishod, Klijent

INTERVAL_S = 120.0
# The server refuses a second snapshot of a link within 10 s (429); one more second of margin.
RAZMAK_SNIMKI_S = 11.0
PONOVI_NAKON_S = 30.0
NAJVISE_LIJEPLJENJA_U_REDU = 100


class Stanje(enum.Enum):
    NEPOVEZANO = "nepovezano"
    POVEZANO = "povezano"
    CEKA = "ceka"  # linked, Ductura does not answer; sending is retried
    PREDUGO = "predugo"  # linked, the text is longer than a snapshot may be
    DRUGI_DOKUMENT = "drugiDokument"
    PREKINUTO = "prekinuto"  # disconnected in Ductura (401)


class Uparivanje(enum.Enum):
    USPJEH = "uspjeh"
    NEISPRAVAN_KOD = "neispravanKod"
    NEISPRAVNA_ADRESA = "neispravnaAdresa"
    NEPOZNAT_KOD = "nepoznatKod"
    NEDOSTUPNO = "nedostupno"
    PREBRZO = "prebrzo"
    ODBIJENO = "odbijeno"
    VEC_POVEZAN = "vecPovezan"


_IZ_ISHODA = {
    Ishod.NEPOZNAT_KOD: Uparivanje.NEPOZNAT_KOD,
    Ishod.NEDOSTUPNO: Uparivanje.NEDOSTUPNO,
    Ishod.PREBRZO: Uparivanje.PREBRZO,
}


class Dodatak:
    def __init__(
        self,
        pohrana: Pohrana,
        klijent_za: Callable[[str], Klijent] = Klijent,
        promjena: Callable[[], None] | None = None,
    ):
        self._pohrana = pohrana
        self._klijent_za = klijent_za
        self._promjena = promjena or (lambda: None)
        self._brava = threading.RLock()
        self._veza: SpremljenaVeza | None = pohrana.veza()
        self._dokument = None
        self._prekinuto = False
        self._problem: Stanje | None = None
        self._ponisti_raspored()

    def _ponisti_raspored(self) -> None:
        self._zadnji_tekst: str | None = None
        self._zadnja_snimka: float | None = None
        self._sljedeca: float = 0.0  # first snapshot at the first step after binding
        self._ceka_spremanje = False
        self._lijepljenja: list[int] = []
        self._mjeri_lijepljenje: int | None = None
        self._ne_prije: float = 0.0  # after Ductura did not answer, wait before trying again

    # -- state -------------------------------------------------------------------------

    def stanje(self, dokument) -> Stanje:
        with self._brava:
            if self._veza is not None and self._dokument is not None:
                if self._dokument.je_isti(dokument):
                    return self._problem or Stanje.POVEZANO
                return Stanje.DRUGI_DOKUMENT
            if self._veza is not None and self._veza.dokument and dokument.url() != self._veza.dokument:
                return Stanje.DRUGI_DOKUMENT
            return Stanje.PREKINUTO if self._prekinuto else Stanje.NEPOVEZANO

    def je_vezan(self, dokument) -> bool:
        with self._brava:
            return self._veza is not None and self._dokument is not None and self._dokument.je_isti(dokument)

    def naziv_vezanog(self) -> str | None:
        with self._brava:
            if self._dokument is not None:
                return self._dokument.naziv()
            return self._veza.dokument if self._veza is not None else None

    # -- pairing and disconnecting --------------------------------------------------------

    def upari(self, dokument, unos_koda: str, unos_adrese: str) -> Uparivanje:
        with self._brava:
            if self._veza is not None:
                return Uparivanje.VEC_POVEZAN
        kod = kodovi.normaliziraj_kod(unos_koda)
        if kod is None:
            return Uparivanje.NEISPRAVAN_KOD
        adresa = kodovi.normaliziraj_adresu(unos_adrese)
        if adresa is None:
            return Uparivanje.NEISPRAVNA_ADRESA
        ishod, uparenje = self._klijent_za(adresa).upari(kod)
        if ishod is not Ishod.USPJEH or uparenje is None:
            return _IZ_ISHODA.get(ishod, Uparivanje.ODBIJENO)
        with self._brava:
            if self._veza is not None:  # paired meanwhile from another window
                return Uparivanje.VEC_POVEZAN
            self._veza = SpremljenaVeza(adresa, uparenje.token, uparenje.link_id, uparenje.assignment_id, dokument.url())
            self._dokument = dokument
            self._prekinuto = False
            self._problem = None
            self._ponisti_raspored()
            self._spremi()
            self._pohrana.spremi_adresu(adresa)
        self._promjena()
        return Uparivanje.USPJEH

    def prekini(self) -> None:
        """The student disconnects in the extension: nothing more is sent, the token is gone."""
        with self._brava:
            self._zaboravi()
            self._prekinuto = False
        self._promjena()

    def _zaboravi(self) -> None:
        self._veza = None
        self._dokument = None
        self._problem = None
        self._ponisti_raspored()
        self._pohrana.zaboravi_vezu()

    def _spremi(self) -> None:
        if self._veza is not None and self._veza.dokument:
            self._pohrana.spremi_vezu(self._veza)

    # -- document events (from LibreOffice) -----------------------------------------------

    def otvoren(self, dokument) -> bool:
        """A document came to a window: it is bound again if the kept link is its file."""
        with self._brava:
            if self._dokument is not None:
                return False
            url = dokument.url()
            if self._veza is None or not url or url != self._veza.dokument:
                return False
            self._dokument = dokument
            self._problem = None
            self._ponisti_raspored()
        self._promjena()
        return True

    def zatvoren(self, dokument) -> None:
        """The linked document closes: nothing is read any more; the kept link stays."""
        with self._brava:
            if self._dokument is None or not self._dokument.je_isti(dokument):
                return
            self._dokument = None
            if self._veza is not None and not self._veza.dokument:
                self._zaboravi()  # never saved: it cannot be opened again
            self._ponisti_raspored()
        self._promjena()

    def spremljen(self, dokument) -> None:
        """The file was saved (also under a new name): a save snapshot is due."""
        with self._brava:
            if self._veza is None or self._dokument is None or not self._dokument.je_isti(dokument):
                return
            url = dokument.url()
            if url and url != self._veza.dokument:
                self._veza = self._veza._replace(dokument=url)
                self._spremi()
            self._ceka_spremanje = True

    def zalijepljeno(self, dokument, znakova: int) -> None:
        with self._brava:
            if self._veza is None or self._dokument is None or not self._dokument.je_isti(dokument):
                return
            if znakova > 0 and len(self._lijepljenja) < NAJVISE_LIJEPLJENJA_U_REDU:
                self._lijepljenja.append(znakova)

    def lijepljenje_bez_promjene(self, dokument, prije: int) -> None:
        """The paste finished later than its command: measure at the next step."""
        with self._brava:
            if self._dokument is not None and self._dokument.je_isti(dokument):
                self._mjeri_lijepljenje = prije

    # -- sending (from the worker thread) -------------------------------------------------

    def korak(self, sada: float) -> list:
        """Sends what is due. Returns what was sent, for tests and the log."""
        poslano: list = []
        with self._brava:
            if self._veza is None or self._dokument is None or sada < self._ne_prije:
                return poslano
            dokument = self._dokument
            prije = self._mjeri_lijepljenje
            self._mjeri_lijepljenje = None
        if prije is not None:
            self.zalijepljeno(dokument, tekstovi.duljina(dokument.tekst()) - prije)
        while True:
            with self._brava:
                if self._veza is None or not self._lijepljenja:
                    break
                veza, znakova = self._veza, self._lijepljenja[0]
            ishod = self._klijent_za(veza.adresa).lijepljenje(veza.token, znakova)
            if not self._nakon(veza, ishod, sada, snimka=False):
                break
            with self._brava:
                if self._lijepljenja and self._veza is veza:
                    self._lijepljenja.pop(0)
            poslano.append(("paste", znakova, ishod))
        snimka = self._snimka(sada, dokument)
        if snimka is not None:
            poslano.append(snimka)
        return poslano

    def _snimka(self, sada: float, dokument):
        with self._brava:
            if self._veza is None or self._dokument is None:
                return None
            if not self._ceka_spremanje and sada < self._sljedeca:
                return None
            if self._zadnja_snimka is not None and sada - self._zadnja_snimka < RAZMAK_SNIMKI_S:
                return None
            okidac = "save" if self._ceka_spremanje else "interval"
            veza, zadnji = self._veza, self._zadnji_tekst
        tekst = tekstovi.snimka(dokument.tekst())
        if tekst is None:
            with self._brava:
                if self._veza is veza:
                    self._problem = Stanje.PREDUGO
                    self._ceka_spremanje = False
                    self._sljedeca = sada + INTERVAL_S
            self._promjena()
            return None
        if okidac == "interval" and tekst == zadnji:
            with self._brava:
                self._sljedeca = sada + INTERVAL_S
            return None
        ishod = self._klijent_za(veza.adresa).snimka(veza.token, okidac, tekst)
        if self._nakon(veza, ishod, sada, snimka=True):
            with self._brava:
                if self._veza is veza:
                    self._zadnji_tekst = tekst
                    self._zadnja_snimka = sada
                    self._sljedeca = sada + INTERVAL_S
                    if okidac == "save":
                        self._ceka_spremanje = False
        elif ishod is Ishod.PREBRZO:
            with self._brava:
                self._zadnja_snimka = sada
        return ("snapshot", okidac, ishod)

    def _nakon(self, veza: SpremljenaVeza, ishod: Ishod, sada: float, snimka: bool) -> bool:
        """Applies the answer to the state; True when the record was accepted or dropped."""
        promjena = False
        with self._brava:
            if self._veza is not veza:
                return False
            if ishod is Ishod.VEZA_PREKINUTA:
                self._zaboravi()
                self._prekinuto = True
                promjena = True
                rezultat = False
            elif ishod is Ishod.NEDOSTUPNO:
                promjena = self._problem is not Stanje.CEKA
                self._problem = Stanje.CEKA
                self._ne_prije = sada + PONOVI_NAKON_S
                rezultat = False
            elif ishod is Ishod.PREBRZO:
                rezultat = False
            elif ishod is Ishod.PREVELIKO:
                promjena = self._problem is not Stanje.PREDUGO
                self._problem = Stanje.PREDUGO
                self._ceka_spremanje = False
                self._sljedeca = sada + INTERVAL_S
                rezultat = False
            else:  # USPJEH, or ODBIJENO: the record is dropped, not retried forever
                # A paste that went through says nothing about the length of a snapshot.
                if self._problem is Stanje.CEKA or (snimka and self._problem is Stanje.PREDUGO):
                    self._problem = None
                    promjena = True
                rezultat = True
        if promjena:
            self._promjena()
        return rezultat
