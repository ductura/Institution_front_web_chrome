"""One extension per LibreOffice process: the link, the toolbar indicator of every Writer
window, the click on it, and the listeners attached only to the linked document.

The paste listener (a dispatch interceptor) and the document event listener exist only
on the window of the linked document and are removed when the link ends; no other
document gets any listener.
"""

from __future__ import annotations

import threading
import time
from typing import Callable

from . import tekst as tekstovi
from .pohrana import Pohrana
from .posluzitelj import Klijent
from .uno_most import Tekstovi, UnoDokument, je_tekstni_dokument
from .veza import Dodatak, Stanje, Uparivanje

ZADANA_ADRESA = "http://localhost:8000"
KORAK_S = 2.0
NAREDBE_LIJEPLJENJA = frozenset({".uno:Paste", ".uno:PasteSpecial", ".uno:PasteUnformatted", ".uno:ClipboardFormatItems"})
SPREMANJE = frozenset({"OnSaveDone", "OnSaveAsDone"})
ZATVARANJE = frozenset({"OnUnload"})


class Okolina:
    def __init__(
        self,
        pohrana: Pohrana,
        sucelje,
        tekstovi_sucelja: Tekstovi,
        novi_presretac: Callable,
        novi_slusatelj: Callable,
        klijent_za: Callable[[str], Klijent] = Klijent,
        pokreni_radnika: bool = True,
    ):
        self._pohrana = pohrana
        self._sucelje = sucelje
        self._t = tekstovi_sucelja.t
        self._novi_presretac = novi_presretac
        self._novi_slusatelj = novi_slusatelj
        self._brava = threading.RLock()
        self._rukovatelji: list = []
        self._prikvaceno = None  # (frame, model, interceptor, listener)
        self._budi = threading.Event()
        self.dodatak = Dodatak(pohrana, klijent_za, promjena=self.osvjezi)
        if pokreni_radnika:
            threading.Thread(target=self._radi, name="ductura-dodatak", daemon=True).start()

    def _dokument(self, model) -> UnoDokument:
        return UnoDokument(model, self._t("dokument.bezNaziva"))

    # -- the indicator -----------------------------------------------------------------

    def prijavi(self, rukovatelj) -> None:
        with self._brava:
            if rukovatelj not in self._rukovatelji:
                self._rukovatelji.append(rukovatelj)

    def odjavi(self, rukovatelj) -> None:
        with self._brava:
            if rukovatelj in self._rukovatelji:
                self._rukovatelji.remove(rukovatelj)

    def oznaka(self, okvir) -> str:
        model = _model(okvir)
        if model is None or not je_tekstni_dokument(model):
            return self._t("stanje.nepovezano")
        return self._t("stanje." + self.dodatak.stanje(self._dokument(model)).value)

    def osvjezi(self) -> None:
        with self._brava:
            prikvaceno = self._prikvaceno
            rukovatelji = list(self._rukovatelji)
        if prikvaceno is not None and not self.dodatak.je_vezan(self._dokument(prikvaceno[1])):
            self._otkvaci()
        for rukovatelj in rukovatelji:
            try:
                rukovatelj.posalji_stanje()
            except Exception:  # a window that went away must not stop the others
                self.odjavi(rukovatelj)

    # -- windows and the click ---------------------------------------------------------------

    def okvir_otvoren(self, okvir) -> None:
        """A Writer window shows its indicator: rebind if it holds the kept linked file."""
        model = _model(okvir)
        if model is None or not je_tekstni_dokument(model):
            return
        if self.dodatak.otvoren(self._dokument(model)):
            self._prikvaci(okvir, model)
            self._budi.set()

    def klik(self, okvir) -> None:
        model = _model(okvir)
        if model is None or not je_tekstni_dokument(model):
            return
        dokument = self._dokument(model)
        stanje = self.dodatak.stanje(dokument)
        if stanje in (Stanje.POVEZANO, Stanje.CEKA, Stanje.PREDUGO, Stanje.DRUGI_DOKUMENT):
            naziv = self.dodatak.naziv_vezanog() or dokument.naziv()
            if self._sucelje.potvrdi(okvir, self._t("prekid.pitanje", dokument=naziv)):
                self.dodatak.prekini()
                self._sucelje.obavijesti(okvir, self._t("prekid.gotovo"))
            return
        if stanje is Stanje.PREKINUTO:
            self._sucelje.obavijesti(okvir, self._t("prekid.izDucture"))
        adresa = self._pohrana.adresa(ZADANA_ADRESA)
        while True:
            unos = self._sucelje.pitaj_kod(okvir, adresa)
            if unos is None:
                return
            kod, adresa = unos
            ishod = self.dodatak.upari(dokument, kod, adresa)
            if ishod is Uparivanje.USPJEH:
                self._prikvaci(okvir, model)
                self._budi.set()
                self._sucelje.obavijesti(okvir, self._t("uparivanje.uspjeh", dokument=dokument.naziv()))
                return
            naziv = self.dodatak.naziv_vezanog() or ""
            self._sucelje.obavijesti(okvir, self._t("uparivanje." + ishod.value, dokument=naziv))
            if ishod is Uparivanje.VEC_POVEZAN:
                return

    # -- listeners on the linked document only -----------------------------------------------

    def _prikvaci(self, okvir, model) -> None:
        with self._brava:
            if self._prikvaceno is not None:
                return
            presretac = self._novi_presretac(self, model)
            slusatelj = self._novi_slusatelj(self, model)
            okvir.registerDispatchProviderInterceptor(presretac)
            model.addDocumentEventListener(slusatelj)
            self._prikvaceno = (okvir, model, presretac, slusatelj)

    def _otkvaci(self) -> None:
        with self._brava:
            prikvaceno, self._prikvaceno = self._prikvaceno, None
        if prikvaceno is None:
            return
        okvir, model, presretac, slusatelj = prikvaceno
        for odvezi in (
            lambda: okvir.releaseDispatchProviderInterceptor(presretac),
            lambda: model.removeDocumentEventListener(slusatelj),
        ):
            try:
                odvezi()
            except Exception:  # the window or the document is already gone
                pass

    def dogadjaj(self, model, ime: str) -> None:
        dokument = self._dokument(model)
        if ime in SPREMANJE:
            self.dodatak.spremljen(dokument)
            self._budi.set()
        elif ime in ZATVARANJE:
            self.dodatak.zatvoren(dokument)
            self._otkvaci()

    def lijepljenje(self, model, izvrsi: Callable[[], None]) -> None:
        """Runs the paste command and counts only how much longer the document became.

        Measured only around the command itself: a paste that adds no text (an image, an
        empty clipboard, a same-length replacement) is no record, and nothing is measured
        later, so text the student types afterwards is never counted as pasted.
        """
        dokument = self._dokument(model)
        if not self.dodatak.je_vezan(dokument):
            izvrsi()
            return
        prije = tekstovi.duljina(dokument.tekst())
        izvrsi()
        poslije = tekstovi.duljina(dokument.tekst())
        if poslije > prije:
            self.dodatak.zalijepljeno(dokument, poslije - prije)
            self._budi.set()

    # -- the worker ----------------------------------------------------------------------------

    def _radi(self) -> None:
        while True:
            self._budi.wait(KORAK_S)
            self._budi.clear()
            try:
                self.dodatak.korak(time.monotonic())
            except Exception:  # never let one failed step stop the link
                pass


def _model(okvir):
    try:
        kontroler = okvir.getController()
        return kontroler.getModel() if kontroler is not None else None
    except Exception:
        return None
