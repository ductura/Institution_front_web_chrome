"""The thin bridge to LibreOffice objects: the document, the dialogs and the texts.

Objects are reached only through what the UNO API offers to every extension: the model
of the window's own document (XModel, XTextDocument) and the toolkit for dialogs. The
tests drive the same code through a fake UNO layer (test/lazni_uno.py).
"""

from __future__ import annotations

import json
import re

_ZAMJENA = re.compile(r"\{([a-z]+)\}")


class Tekstovi:
    """The texts of messages.hr.ts, written into the extension as tekstovi.json."""

    def __init__(self, tekstovi: "dict[str, str]"):
        self._tekstovi = tekstovi

    @classmethod
    def iz_datoteke(cls, putanja: str) -> "Tekstovi":
        with open(putanja, "r", encoding="utf-8") as datoteka:
            return cls(json.load(datoteka))

    def t(self, kljuc: str, **zamjene: str) -> str:
        tekst = self._tekstovi[kljuc]
        return _ZAMJENA.sub(lambda m: zamjene.get(m.group(1), m.group(0)), tekst)


class UnoDokument:
    """The document of one window, read only through its own model."""

    def __init__(self, model, bez_naziva: str = ""):
        self.model = model
        self._bez_naziva = bez_naziva

    def url(self) -> str:
        return self.model.getURL() or ""

    def tekst(self) -> str:
        return self.model.getText().getString()

    def naziv(self) -> str:
        try:
            naslov = self.model.getTitle()
        except AttributeError:
            naslov = ""
        return naslov or self._bez_naziva

    def je_isti(self, drugi) -> bool:
        return isinstance(drugi, UnoDokument) and drugi.model == self.model


def je_tekstni_dokument(model) -> bool:
    try:
        return bool(model.supportsService("com.sun.star.text.TextDocument"))
    except AttributeError:
        return False


class UnoSucelje:
    """Dialogs over the window of the document (com.sun.star.awt)."""

    def __init__(self, ctx, uno, tekstovi: Tekstovi):
        self._ctx = ctx
        self._uno = uno
        self._t = tekstovi.t

    def _usluga(self, ime: str):
        return self._ctx.ServiceManager.createInstanceWithContext(ime, self._ctx)

    def pitaj_kod(self, okvir, adresa: str):
        """(code, address) as typed, or None when the student cancels."""
        model = self._usluga("com.sun.star.awt.UnoControlDialogModel")
        model.Title = self._t("uparivanje.naslov")
        model.Width, model.Height = 240, 172

        def dodaj(ime: str, vrsta: str, **svojstva):
            kontrola = model.createInstance("com.sun.star.awt.UnoControl" + vrsta + "Model")
            for svojstvo, vrijednost in svojstva.items():
                setattr(kontrola, svojstvo, vrijednost)
            model.insertByName(ime, kontrola)

        mjesto = {"PositionX": 8, "Width": 224}
        dodaj("objasnjenje", "FixedText", PositionY=6, Height=78, MultiLine=True,
              Label=self._t("uparivanje.objasnjenje"), **mjesto)
        dodaj("oznakaKoda", "FixedText", PositionY=88, Height=10, Label=self._t("uparivanje.kod"), **mjesto)
        dodaj("kod", "Edit", PositionY=99, Height=14, MaxTextLen=32, **mjesto)
        dodaj("oznakaAdrese", "FixedText", PositionY=117, Height=10, Label=self._t("uparivanje.adresa"), **mjesto)
        dodaj("adresa", "Edit", PositionY=128, Height=14, MaxTextLen=255, Text=adresa, **mjesto)
        dodaj("povezi", "Button", PositionX=118, PositionY=150, Width=56, Height=16, PushButtonType=1,
              DefaultButton=True, Label=self._t("uparivanje.potvrdi"))
        dodaj("odustani", "Button", PositionX=176, PositionY=150, Width=56, Height=16, PushButtonType=2,
              Label=self._t("uparivanje.odustani"))
        dijalog = self._usluga("com.sun.star.awt.UnoControlDialog")
        dijalog.setModel(model)
        dijalog.createPeer(self._usluga("com.sun.star.awt.Toolkit"), okvir.getContainerWindow())
        try:
            if dijalog.execute() != 1:
                return None
            return dijalog.getControl("kod").getText(), dijalog.getControl("adresa").getText()
        finally:
            dijalog.dispose()

    def _poruka(self, okvir, vrsta: str, gumbi: str, tekst: str) -> int:
        okvir_poruke = self._usluga("com.sun.star.awt.Toolkit").createMessageBox(
            okvir.getContainerWindow(),
            self._uno.Enum("com.sun.star.awt.MessageBoxType", vrsta),
            self._uno.getConstantByName("com.sun.star.awt.MessageBoxButtons." + gumbi),
            self._t("naslov"),
            tekst,
        )
        try:
            return okvir_poruke.execute()
        finally:
            okvir_poruke.dispose()

    def obavijesti(self, okvir, tekst: str) -> None:
        self._poruka(okvir, "INFOBOX", "BUTTONS_OK", tekst)

    def potvrdi(self, okvir, tekst: str) -> bool:
        odgovor = self._poruka(okvir, "QUERYBOX", "BUTTONS_OK_CANCEL", tekst)
        return odgovor == self._uno.getConstantByName("com.sun.star.awt.MessageBoxResults.OK")
