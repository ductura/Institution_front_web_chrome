"""Ductura extension for LibreOffice Writer (PROC-DODATAK-LO): the UNO component.

A protocol handler for "org.ductura.dodatak:" serves the one toolbar button of
Addons.xcu: its label is the indicator of the link, a click pairs or disconnects. The
logic is in pythonpath/ductura_lo (okolina.py, veza.py); this file only adapts it to the
UNO interfaces. LibreOffice puts pythonpath/ on sys.path for this component.
"""

from __future__ import annotations

import os
import threading

import uno
import unohelper
from com.sun.star.document import XDocumentEventListener
from com.sun.star.frame import XDispatch, XDispatchProvider, XDispatchProviderInterceptor, XInterceptorInfo
from com.sun.star.lang import XInitialization, XServiceInfo

from ductura_lo.okolina import NAREDBE_LIJEPLJENJA, Okolina
from ductura_lo.pohrana import Pohrana
from ductura_lo import uno_most
from ductura_lo.uno_most import Tekstovi, UnoSucelje

IMPLEMENTACIJA = "org.ductura.dodatak.libreoffice.ProtocolHandler"
USLUGE = ("com.sun.star.frame.ProtocolHandler",)
PROTOKOL = "org.ductura.dodatak:"
PUTANJA_TEKSTOVA = os.path.join(os.path.dirname(os.path.abspath(uno_most.__file__)), "tekstovi.json")

_brava = threading.Lock()
_okolina = None


def okolina(ctx) -> Okolina:
    """The one extension of this LibreOffice process, made on first use."""
    global _okolina
    with _brava:
        if _okolina is None:
            tekstovi = Tekstovi.iz_datoteke(PUTANJA_TEKSTOVA)
            zamjena = ctx.ServiceManager.createInstanceWithContext("com.sun.star.util.PathSubstitution", ctx)
            profil = uno.fileUrlToSystemPath(zamjena.substituteVariables("$(user)", True))
            _okolina = Okolina(
                Pohrana(os.path.join(profil, "ductura", "veza.json")),
                UnoSucelje(ctx, uno, tekstovi),
                tekstovi,
                novi_presretac=PresretacLijepljenja,
                novi_slusatelj=SlusateljDokumenta,
            )
        return _okolina


class ProtocolHandler(unohelper.Base, XInitialization, XDispatchProvider, XDispatch, XServiceInfo):
    def __init__(self, ctx, *args):
        self.ctx = ctx
        self.okvir = None
        self._slusatelji = []

    # XInitialization: the frame of the window that asks for the command
    def initialize(self, args):
        if args:
            self.okvir = args[0]

    # XDispatchProvider
    def queryDispatch(self, url, ime_okvira, zastavice):
        return self if url.Protocol == PROTOKOL else None

    def queryDispatches(self, zahtjevi):
        return tuple(self.queryDispatch(z.FeatureURL, z.FrameName, z.SearchFlags) for z in zahtjevi)

    # XDispatch
    def dispatch(self, url, argumenti):
        if self.okvir is not None:
            okolina(self.ctx).klik(self.okvir)

    def addStatusListener(self, slusatelj, url):
        self._slusatelji.append((slusatelj, url))
        okruzenje = okolina(self.ctx)
        okruzenje.prijavi(self)
        if self.okvir is not None:
            okruzenje.okvir_otvoren(self.okvir)
        self.posalji_stanje()

    def removeStatusListener(self, slusatelj, url):
        self._slusatelji = [(s, u) for s, u in self._slusatelji if s != slusatelj]
        if not self._slusatelji:
            okolina(self.ctx).odjavi(self)

    def posalji_stanje(self):
        oznaka = okolina(self.ctx).oznaka(self.okvir)
        for slusatelj, url in list(self._slusatelji):
            dogadjaj = uno.createUnoStruct("com.sun.star.frame.FeatureStateEvent")
            dogadjaj.Source = self
            dogadjaj.FeatureURL = url
            dogadjaj.FeatureDescriptor = oznaka
            dogadjaj.IsEnabled = True
            dogadjaj.Requery = False
            dogadjaj.State = oznaka
            slusatelj.statusChanged(dogadjaj)

    # XServiceInfo
    def getImplementationName(self):
        return IMPLEMENTACIJA

    def supportsService(self, ime):
        return ime in USLUGE

    def getSupportedServiceNames(self):
        return USLUGE


class PresretacLijepljenja(unohelper.Base, XDispatchProviderInterceptor, XInterceptorInfo):
    """Only on the window of the linked document: wraps the paste commands, nothing else."""

    def __init__(self, okruzenje, model):
        self._okolina = okruzenje
        self._model = model
        self._sljedeci = None
        self._prethodni = None

    def getSlaveDispatchProvider(self):
        return self._sljedeci

    def setSlaveDispatchProvider(self, pruzatelj):
        self._sljedeci = pruzatelj

    def getMasterDispatchProvider(self):
        return self._prethodni

    def setMasterDispatchProvider(self, pruzatelj):
        self._prethodni = pruzatelj

    def getInterceptedURLs(self):
        return tuple(NAREDBE_LIJEPLJENJA)

    def queryDispatch(self, url, ime_okvira, zastavice):
        if self._sljedeci is None:
            return None
        unutarnji = self._sljedeci.queryDispatch(url, ime_okvira, zastavice)
        if unutarnji is not None and url.Complete.split("?")[0] in NAREDBE_LIJEPLJENJA:
            return OmotacLijepljenja(self._okolina, self._model, unutarnji)
        return unutarnji

    def queryDispatches(self, zahtjevi):
        return tuple(self.queryDispatch(z.FeatureURL, z.FrameName, z.SearchFlags) for z in zahtjevi)


class OmotacLijepljenja(unohelper.Base, XDispatch):
    def __init__(self, okruzenje, model, unutarnji):
        self._okolina = okruzenje
        self._model = model
        self._unutarnji = unutarnji

    def dispatch(self, url, argumenti):
        self._okolina.lijepljenje(self._model, lambda: self._unutarnji.dispatch(url, argumenti))

    def addStatusListener(self, slusatelj, url):
        self._unutarnji.addStatusListener(slusatelj, url)

    def removeStatusListener(self, slusatelj, url):
        self._unutarnji.removeStatusListener(slusatelj, url)


class SlusateljDokumenta(unohelper.Base, XDocumentEventListener):
    """Only on the linked document: its save and close."""

    def __init__(self, okruzenje, model):
        self._okolina = okruzenje
        self._model = model

    def documentEventOccured(self, dogadjaj):
        self._okolina.dogadjaj(self._model, dogadjaj.EventName)

    def disposing(self, izvor):
        self._okolina.dogadjaj(self._model, "OnUnload")


g_ImplementationHelper = unohelper.ImplementationHelper()
g_ImplementationHelper.addImplementation(ProtocolHandler, IMPLEMENTACIJA, USLUGE)
