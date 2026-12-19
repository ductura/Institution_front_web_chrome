"""A fake UNO layer: LibreOffice is never needed in CI (PROC-DODATAK-LO).

- instaliraj() puts fake `uno`, `unohelper` and `com.sun.star.*` modules into sys.modules,
  so oxt/ductura_dodatak.py imports and registers as it does inside LibreOffice.
- LazniDokument, LazniOkvir and the dispatch chain behave like the few UNO calls the
  extension makes (XModel, XTextDocument, XDocumentEventBroadcaster, XFrame,
  XDispatchProviderInterception, XDispatch, XStatusListener).
"""

from __future__ import annotations

import os
import sys
import types

PAKET = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
IZVOR = os.path.join(PAKET, "oxt")


def putanje(korijen: str = IZVOR) -> None:
    """The extension's folders first on sys.path, as LibreOffice sets them."""
    for put in (korijen, os.path.join(korijen, "pythonpath")):
        while put in sys.path:
            sys.path.remove(put)
        sys.path.insert(0, put)


putanje()

KONSTANTE = {
    "com.sun.star.awt.MessageBoxButtons.BUTTONS_OK": 1,
    "com.sun.star.awt.MessageBoxButtons.BUTTONS_OK_CANCEL": 2,
    "com.sun.star.awt.MessageBoxResults.OK": 1,
    "com.sun.star.awt.MessageBoxResults.CANCEL": 0,
}


class Struktura:
    def __init__(self, ime: str):
        self.typeName = ime


class Enum:
    def __init__(self, vrsta: str, vrijednost: str):
        self.typeName, self.value = vrsta, vrijednost


def _modul_sucelja(ime: str) -> types.ModuleType:
    modul = types.ModuleType(ime)
    razredi: dict = {}

    def __getattr__(naziv: str):
        if naziv.startswith("__"):
            raise AttributeError(naziv)
        if naziv not in razredi:
            razredi[naziv] = type(naziv, (), {})
        return razredi[naziv]

    modul.__getattr__ = __getattr__  # type: ignore[attr-defined]
    modul.__path__ = []  # type: ignore[attr-defined]
    return modul


def instaliraj(korisnik: str) -> None:
    """Fake uno/unohelper/com.sun.star; $(user) is the folder korisnik."""
    uno = types.ModuleType("uno")
    uno.createUnoStruct = Struktura  # type: ignore[attr-defined]
    uno.Enum = Enum  # type: ignore[attr-defined]
    uno.getConstantByName = KONSTANTE.__getitem__  # type: ignore[attr-defined]
    uno.fileUrlToSystemPath = lambda url: url[len("file://"):]  # type: ignore[attr-defined]
    unohelper = types.ModuleType("unohelper")

    class Base:
        pass

    class ImplementationHelper:
        def __init__(self):
            self.implementacije = []

        def addImplementation(self, razred, ime, usluge):
            self.implementacije.append((razred, ime, usluge))

    unohelper.Base = Base  # type: ignore[attr-defined]
    unohelper.ImplementationHelper = ImplementationHelper  # type: ignore[attr-defined]
    sys.modules["uno"] = uno
    sys.modules["unohelper"] = unohelper
    for ime in ("com", "com.sun", "com.sun.star", "com.sun.star.frame", "com.sun.star.lang",
                "com.sun.star.document"):
        sys.modules[ime] = _modul_sucelja(ime)
    LazniKontekst.korisnik = korisnik


# -- the document and its window -----------------------------------------------------------


class Url:
    def __init__(self, potpun: str):
        self.Complete = potpun
        self.Protocol = potpun.split(":", 1)[0] + ":"


class LazniTekst:
    def __init__(self, dokument):
        self._dokument = dokument

    def getString(self):
        self._dokument.citanja += 1
        return self._dokument.sadrzaj


class LazniDokument:
    """XModel of a Writer document: URL, title, text and document events."""

    def __init__(self, url: str = "", sadrzaj: str = "", naslov: str = "rad.odt",
                 usluga: str = "com.sun.star.text.TextDocument"):
        self.url, self.sadrzaj, self.naslov, self.usluga = url, sadrzaj, naslov, usluga
        self.slusatelji: list = []
        self.citanja = 0

    def getURL(self):
        return self.url

    def getTitle(self):
        return self.naslov

    def getText(self):
        return LazniTekst(self)

    def supportsService(self, ime):
        return ime == self.usluga

    def addDocumentEventListener(self, slusatelj):
        self.slusatelji.append(slusatelj)

    def removeDocumentEventListener(self, slusatelj):
        self.slusatelji.remove(slusatelj)

    def dogadjaj(self, ime: str):
        dogadjaj = types.SimpleNamespace(EventName=ime, Source=self)
        for slusatelj in list(self.slusatelji):
            slusatelj.documentEventOccured(dogadjaj)


class LazniIzvrsitelj:
    """The office's own dispatch of a command (the slave provider's answer)."""

    def __init__(self, okvir, naredba: str):
        self.okvir, self.naredba = okvir, naredba

    def dispatch(self, url, argumenti):
        self.okvir.izvrseno.append(url.Complete)
        radnja = self.okvir.radnje.get(url.Complete)
        if radnja is not None:
            radnja(self.okvir.dokument)

    def addStatusListener(self, slusatelj, url):
        pass

    def removeStatusListener(self, slusatelj, url):
        pass


class LazniKontroler:
    def __init__(self, dokument):
        self._dokument = dokument

    def getModel(self):
        return self._dokument


class LazniOkvir:
    """XFrame with the dispatch provider interception chain."""

    def __init__(self, dokument: LazniDokument):
        self.dokument = dokument
        self.presretaci: list = []
        self.izvrseno: list = []
        self.radnje: dict = {}

    def getController(self):
        return LazniKontroler(self.dokument)

    def getContainerWindow(self):
        return self

    def registerDispatchProviderInterceptor(self, presretac):
        sljedeci = self.presretaci[0] if self.presretaci else _VlastitiPruzatelj(self)
        presretac.setSlaveDispatchProvider(sljedeci)
        self.presretaci.insert(0, presretac)

    def releaseDispatchProviderInterceptor(self, presretac):
        self.presretaci.remove(presretac)

    def naredba(self, potpun: str):
        """Runs a command as a key or menu would: through the interceptors first."""
        url = Url(potpun)
        pruzatelj = self.presretaci[0] if self.presretaci else _VlastitiPruzatelj(self)
        pruzatelj.queryDispatch(url, "", 0).dispatch(url, ())


class _VlastitiPruzatelj:
    def __init__(self, okvir):
        self._okvir = okvir

    def queryDispatch(self, url, ime, zastavice):
        return LazniIzvrsitelj(self._okvir, url.Complete)


class LazniSlusateljStanja:
    """The toolbar button: records the text of every state it is sent."""

    def __init__(self):
        self.stanja: list = []

    def statusChanged(self, dogadjaj):
        self.stanja.append(dogadjaj.State)


class LazniKontekst:
    """The component context: only PathSubstitution is asked for."""

    korisnik = ""

    def __init__(self):
        self.ServiceManager = self

    def createInstanceWithContext(self, ime, ctx):
        if ime == "com.sun.star.util.PathSubstitution":
            return types.SimpleNamespace(substituteVariables=lambda v, s: "file://" + self.korisnik)
        raise AssertionError("the extension asked for " + ime)


class LaznoSucelje:
    """Dialogs answered by the test: answers for the code dialog, True/False for questions."""

    def __init__(self, unosi=(), potvrde=()):
        self.unosi, self.potvrde = list(unosi), list(potvrde)
        self.poruke: list = []
        self.pitanja: list = []
        self.adrese: list = []

    def pitaj_kod(self, okvir, adresa):
        self.adrese.append(adresa)
        return self.unosi.pop(0) if self.unosi else None

    def obavijesti(self, okvir, tekst):
        self.poruke.append(tekst)

    def potvrdi(self, okvir, tekst):
        self.pitanja.append(tekst)
        return self.potvrde.pop(0)
