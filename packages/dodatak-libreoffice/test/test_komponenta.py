"""The built extension, loaded as LibreOffice loads it, over the fake UNO layer.

The .oxt is built with scripts/build_oxt.py and unpacked; ductura_dodatak.py is then
imported from the unpacked folder, so these tests run the code and texts that ship.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

import lazni_uno
from lazni_posluzitelj import KOD, LazniPosluzitelj

_mapa = None
dd = None  # the module ductura_dodatak of the unpacked .oxt
tekstovi = {}


def setUpModule():
    global _mapa, dd, tekstovi
    _mapa = tempfile.mkdtemp(prefix="ductura-oxt-")
    izlaz = subprocess.run(
        [sys.executable, "-I", "-B", os.path.join(lazni_uno.PAKET, "scripts", "build_oxt.py"), "--out", _mapa],
        check=True, capture_output=True, text=True,
    ).stdout
    oxt = izlaz.splitlines()[0]
    raspakirano = os.path.join(_mapa, "oxt")
    with zipfile.ZipFile(oxt) as arhiva:
        assert arhiva.testzip() is None
        arhiva.extractall(raspakirano)
    for ime in [m for m in sys.modules if m == "ductura_lo" or m.startswith("ductura_lo.")]:
        del sys.modules[ime]
    lazni_uno.putanje(raspakirano)
    lazni_uno.instaliraj(os.path.join(_mapa, "profil"))
    import ductura_dodatak

    dd = ductura_dodatak
    with open(os.path.join(raspakirano, "pythonpath", "ductura_lo", "tekstovi.json"), encoding="utf-8") as f:
        tekstovi = json.load(f)


def tearDownModule():
    for ime in [m for m in sys.modules if m in ("ductura_dodatak", "uno", "unohelper") or m.startswith("com")
                or m == "ductura_lo" or m.startswith("ductura_lo.")]:
        del sys.modules[ime]
    lazni_uno.putanje()
    shutil.rmtree(_mapa, ignore_errors=True)


class KomponentaTest(unittest.TestCase):
    def setUp(self):
        from ductura_lo.okolina import Okolina
        from ductura_lo.pohrana import Pohrana
        from ductura_lo.posluzitelj import Klijent
        from ductura_lo.uno_most import Tekstovi

        self.profil = tempfile.mkdtemp(dir=_mapa)
        self.posluzitelj = LazniPosluzitelj()
        self.sucelje = lazni_uno.LaznoSucelje()
        self.okolina = Okolina(
            Pohrana(os.path.join(self.profil, "veza.json")), self.sucelje, Tekstovi(tekstovi),
            dd.PresretacLijepljenja, dd.SlusateljDokumenta,
            klijent_za=lambda a: Klijent(a, self.posluzitelj), pokreni_radnika=False,
        )
        dd._okolina = self.okolina
        self.ctx = lazni_uno.LazniKontekst()
        self.rad = lazni_uno.LazniDokument("file:///rad/zavrsni.odt", "Uvod.", "zavrsni.odt")
        self.drugi = lazni_uno.LazniDokument("file:///rad/biljeske.odt", "Bilješke.", "biljeske.odt")
        self.okvir = lazni_uno.LazniOkvir(self.rad)
        self.okvir_drugi = lazni_uno.LazniOkvir(self.drugi)
        self.gumb, self.gumb_drugi = self.otvori(self.okvir), self.otvori(self.okvir_drugi)

    def tearDown(self):
        dd._okolina = None

    def otvori(self, okvir):
        """A Writer window shows the toolbar button: LibreOffice makes a handler and listens."""
        rukovatelj = dd.ProtocolHandler(self.ctx)
        rukovatelj.initialize((okvir,))
        url = lazni_uno.Url("org.ductura.dodatak:stanje")
        self.assertIs(rukovatelj.queryDispatch(url, "_self", 0), rukovatelj)
        gumb = lazni_uno.LazniSlusateljStanja()
        rukovatelj.addStatusListener(gumb, url)
        rukovatelj.gumb = gumb
        return rukovatelj

    def upari(self, kod=KOD):
        self.sucelje.unosi.append((kod, "http://localhost:8000"))
        self.gumb.dispatch(lazni_uno.Url("org.ductura.dodatak:stanje"), ())

    def test_registers_one_protocol_handler(self):
        implementacije = dd.g_ImplementationHelper.implementacije
        self.assertEqual(implementacije, [(dd.ProtocolHandler, "org.ductura.dodatak.libreoffice.ProtocolHandler",
                                           ("com.sun.star.frame.ProtocolHandler",))])
        rukovatelj = dd.ProtocolHandler(self.ctx)
        self.assertIsNone(rukovatelj.queryDispatch(lazni_uno.Url(".uno:Paste"), "", 0))

    def test_the_first_use_keeps_the_link_in_the_user_profile(self):
        dd._okolina = None
        okolina = dd.okolina(self.ctx)
        self.assertIs(dd.okolina(self.ctx), okolina)
        self.assertEqual(okolina._pohrana.putanja, os.path.join(self.ctx.korisnik, "ductura", "veza.json"))
        self.assertEqual(okolina.oznaka(self.okvir), tekstovi["stanje.nepovezano"])

    def test_the_indicator_shows_the_link_in_every_window(self):
        self.assertEqual(self.gumb.gumb.stanja, [tekstovi["stanje.nepovezano"]])
        self.upari()
        self.assertEqual(self.gumb.gumb.stanja[-1], tekstovi["stanje.povezano"])
        self.assertEqual(self.gumb_drugi.gumb.stanja[-1], tekstovi["stanje.drugiDokument"])
        self.assertIn("zavrsni.odt", self.sucelje.poruke[-1])
        self.assertEqual(self.sucelje.adrese, ["http://localhost:8000"])

    def test_a_wrong_code_asks_again_and_cancel_leaves_it_unlinked(self):
        self.sucelje.unosi = [("ABCD234O", "http://localhost:8000"), ("ZZZZ9999", "http://localhost:8000")]
        self.gumb.dispatch(lazni_uno.Url("org.ductura.dodatak:stanje"), ())
        self.assertEqual(self.sucelje.poruke, [tekstovi["uparivanje.neispravanKod"], tekstovi["uparivanje.nepoznatKod"]])
        self.assertEqual(len(self.sucelje.adrese), 3)  # asked a third time, then cancelled
        self.assertEqual(self.okvir.presretaci, [])
        self.assertEqual(self.gumb.gumb.stanja[-1], tekstovi["stanje.nepovezano"])

    def test_listeners_are_only_on_the_linked_document(self):
        self.upari()
        self.assertEqual(len(self.okvir.presretaci), 1)
        self.assertEqual(len(self.rad.slusatelji), 1)
        self.assertEqual(self.okvir_drugi.presretaci, [])
        self.assertEqual(self.drugi.slusatelji, [])

    def test_a_paste_in_the_linked_document_sends_its_length_only(self):
        self.upari()
        self.okvir.radnje[".uno:Paste"] = lambda d: setattr(d, "sadrzaj", d.sadrzaj + " Zalijepljena rečenica.")
        self.okvir.naredba(".uno:Paste")
        self.okvir.naredba(".uno:Bold")
        self.okolina.dodatak.korak(0)
        self.assertEqual(self.okvir.izvrseno, [".uno:Paste", ".uno:Bold"])  # the office still pastes
        self.assertEqual(self.posluzitelj.zapisi()[0], {"kind": "paste", "characters": 23})
        self.assertEqual(len(self.posluzitelj.zapisi()), 2)  # and the first snapshot

    def test_typing_after_a_paste_that_added_no_text_is_never_a_paste(self):
        # Review of #1830: Ductura does not answer, an image is pasted (no text), the
        # student types 400 characters; nothing of that may leave as a paste.
        self.upari()
        self.posluzitelj.dostupan = False
        self.okolina.dodatak.korak(0)  # "čeka": the next try in 30 s
        self.okvir.naredba(".uno:Paste")  # the document does not get longer
        self.rad.sadrzaj += "x" * 400
        self.posluzitelj.dostupan = True
        self.okolina.dodatak.korak(31)
        self.okolina.dodatak.korak(200)
        self.assertEqual([z["kind"] for z in self.posluzitelj.zapisi()], ["snapshot", "snapshot"])
        self.assertEqual(self.posluzitelj.zapisi()[-1]["text"], "Uvod." + "x" * 400)

    def test_a_paste_over_a_longer_selection_is_no_record(self):
        self.upari()
        self.okvir.radnje[".uno:Paste"] = lambda d: setattr(d, "sadrzaj", "Kraće")
        self.okvir.naredba(".uno:Paste")
        self.okolina.dodatak.korak(0)
        self.assertEqual([z["kind"] for z in self.posluzitelj.zapisi()], ["snapshot"])

    def test_a_paste_in_another_document_is_not_seen(self):
        self.upari()
        self.okvir_drugi.radnje[".uno:Paste"] = lambda d: setattr(d, "sadrzaj", d.sadrzaj + " tuđe")
        citanja = self.drugi.citanja
        self.okvir_drugi.naredba(".uno:Paste")
        self.okolina.dodatak.korak(0)
        self.assertEqual([z["kind"] for z in self.posluzitelj.zapisi()], ["snapshot"])
        self.assertEqual(self.drugi.citanja, citanja)

    def test_saving_the_linked_document_sends_a_save_snapshot(self):
        self.upari()
        self.okolina.dodatak.korak(0)
        self.rad.sadrzaj = "Uvod. Razrada."
        self.rad.dogadjaj("OnSaveDone")
        self.drugi.dogadjaj("OnSaveDone")
        self.okolina.dodatak.korak(20)
        self.assertEqual(self.posluzitelj.zapisi()[-1], {"kind": "snapshot", "trigger": "save", "text": "Uvod. Razrada."})

    def test_disconnecting_removes_every_listener(self):
        self.upari()
        self.sucelje.potvrde = [False, True]
        self.gumb.dispatch(lazni_uno.Url("org.ductura.dodatak:stanje"), ())
        self.assertEqual(len(self.okvir.presretaci), 1)  # the student said no
        self.gumb.dispatch(lazni_uno.Url("org.ductura.dodatak:stanje"), ())
        self.assertIn("zavrsni.odt", self.sucelje.pitanja[-1])
        self.assertEqual(self.sucelje.poruke[-1], tekstovi["prekid.gotovo"])
        self.assertEqual(self.okvir.presretaci, [])
        self.assertEqual(self.rad.slusatelji, [])
        self.assertEqual(self.gumb.gumb.stanja[-1], tekstovi["stanje.nepovezano"])
        self.okvir.naredba(".uno:Paste")
        self.okolina.dodatak.korak(500)
        self.assertEqual(self.posluzitelj.zapisi(), [])

    def test_a_link_revoked_in_ductura_shows_and_lets_the_student_pair_again(self):
        self.upari()
        self.posluzitelj.opozvano = True
        self.okolina.dodatak.korak(0)
        self.assertEqual(self.gumb.gumb.stanja[-1], tekstovi["stanje.prekinuto"])
        self.assertEqual(self.okvir.presretaci, [])
        self.posluzitelj.opozvano = False
        self.posluzitelj.kodovi.add("WXYZ6789")
        self.upari("WXYZ6789")
        self.assertIn(tekstovi["prekid.izDucture"], self.sucelje.poruke)
        self.assertEqual(self.gumb.gumb.stanja[-1], tekstovi["stanje.povezano"])

    def test_closing_and_reopening_the_file_binds_it_again(self):
        self.upari()
        self.rad.dogadjaj("OnUnload")
        self.assertEqual(self.okvir.presretaci, [])
        ponovno = lazni_uno.LazniDokument("file:///rad/zavrsni.odt", "Uvod.", "zavrsni.odt")
        okvir = lazni_uno.LazniOkvir(ponovno)
        gumb = self.otvori(okvir)
        self.assertEqual(gumb.gumb.stanja[-1], tekstovi["stanje.povezano"])
        self.assertEqual(len(okvir.presretaci), 1)

    def test_only_text_documents_take_part(self):
        tablica = lazni_uno.LazniDokument("file:///t.ods", "", "t.ods", usluga="com.sun.star.sheet.SpreadsheetDocument")
        okvir = lazni_uno.LazniOkvir(tablica)
        gumb = self.otvori(okvir)
        gumb.dispatch(lazni_uno.Url("org.ductura.dodatak:stanje"), ())
        self.assertEqual(self.sucelje.adrese, [])
        self.assertEqual(okvir.presretaci, [])


if __name__ == "__main__":
    unittest.main()
