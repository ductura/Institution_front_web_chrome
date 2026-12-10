import os
import stat
import tempfile
import unittest

import lazni_uno
from lazni_posluzitelj import KOD, TOKEN, LazniPosluzitelj
from ductura_lo.pohrana import Pohrana, SpremljenaVeza
from ductura_lo.posluzitelj import Klijent, Odgovor
from ductura_lo.uno_most import UnoDokument
from ductura_lo.veza import INTERVAL_S, PONOVI_NAKON_S, Dodatak, Stanje, Uparivanje

ADRESA = "http://localhost:8000"


def dokument(url="file:///rad/zavrsni.odt", sadrzaj="Prvi odlomak.", naslov="zavrsni.odt"):
    return UnoDokument(lazni_uno.LazniDokument(url, sadrzaj, naslov))


class PohranaTest(unittest.TestCase):
    def setUp(self):
        self.mapa = tempfile.TemporaryDirectory()
        self.put = os.path.join(self.mapa.name, "ductura", "veza.json")
        self.pohrana = Pohrana(self.put)

    def tearDown(self):
        self.mapa.cleanup()

    def test_keeps_the_link_for_the_user_only(self):
        veza = SpremljenaVeza(ADRESA, TOKEN, "l", "r", "file:///rad.odt")
        self.pohrana.spremi_vezu(veza)
        self.assertEqual(Pohrana(self.put).veza(), veza)
        if os.name == "posix":
            self.assertEqual(stat.S_IMODE(os.stat(self.put).st_mode), 0o600)
        self.pohrana.zaboravi_vezu()
        self.assertIsNone(self.pohrana.veza())

    def test_a_damaged_file_is_no_link(self):
        os.makedirs(os.path.dirname(self.put))
        for sadrzaj in ("{", "[]", '{"verzija": 1, "veza": {"token": "x"}}',
                        '{"verzija": 2, "veza": {}}',
                        '{"verzija": 1, "veza": {"adresa": "a", "token": "kratak", "link_id": "l", '
                        '"assignment_id": "r", "dokument": ""}}'):
            with self.subTest(sadrzaj=sadrzaj):
                with open(self.put, "w", encoding="utf-8") as datoteka:
                    datoteka.write(sadrzaj)
                self.assertIsNone(self.pohrana.veza())
        self.assertEqual(self.pohrana.adresa("zadana"), "zadana")


class DodatakTest(unittest.TestCase):
    def setUp(self):
        self.mapa = tempfile.TemporaryDirectory()
        self.pohrana = Pohrana(os.path.join(self.mapa.name, "veza.json"))
        self.posluzitelj = LazniPosluzitelj()
        self.promjene = 0
        self.dodatak = self.novi()
        self.rad = dokument()
        self.drugi = dokument("file:///rad/drugo.odt", "Tuđi tekst koji se nikad ne čita.", "drugo.odt")

    def tearDown(self):
        self.mapa.cleanup()

    def novi(self):
        def promjena():
            self.promjene += 1
        return Dodatak(self.pohrana, lambda a: Klijent(a, self.posluzitelj), promjena)

    def upari(self):
        self.assertIs(self.dodatak.upari(self.rad, " abcd-2345 ", ADRESA), Uparivanje.USPJEH)

    def test_pairing_binds_only_the_document_it_was_typed_in(self):
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.NEPOVEZANO)
        self.upari()
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.POVEZANO)
        self.assertIs(self.dodatak.stanje(self.drugi), Stanje.DRUGI_DOKUMENT)
        self.assertIs(self.dodatak.upari(self.drugi, KOD, ADRESA), Uparivanje.VEC_POVEZAN)
        self.assertEqual(self.pohrana.veza().dokument, "file:///rad/zavrsni.odt")
        self.assertEqual(self.pohrana.adresa(""), ADRESA)

    def test_nothing_is_sent_before_pairing_or_for_a_bad_code(self):
        self.assertEqual(self.dodatak.korak(0), [])
        self.assertIs(self.dodatak.upari(self.rad, "ABCD234O", ADRESA), Uparivanje.NEISPRAVAN_KOD)
        self.assertIs(self.dodatak.upari(self.rad, KOD, "http://ductura.example"), Uparivanje.NEISPRAVNA_ADRESA)
        self.assertEqual(self.posluzitelj.zahtjevi, [])  # refused before anything left the computer
        self.assertIs(self.dodatak.upari(self.rad, "ZZZZ9999", ADRESA), Uparivanje.NEPOZNAT_KOD)
        self.posluzitelj.dostupan = False
        self.assertIs(self.dodatak.upari(self.rad, KOD, ADRESA), Uparivanje.NEDOSTUPNO)
        self.posluzitelj.dostupan = True
        self.posluzitelj.sljedeci = [Odgovor(429, b"{}")]
        self.assertIs(self.dodatak.upari(self.rad, KOD, ADRESA), Uparivanje.PREBRZO)
        self.posluzitelj.sljedeci = [Odgovor(422, b"{}")]
        self.assertIs(self.dodatak.upari(self.rad, KOD, ADRESA), Uparivanje.ODBIJENO)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.NEPOVEZANO)
        self.assertEqual(self.dodatak.korak(1000), [])
        self.assertIsNone(self.pohrana.veza())

    def test_snapshots_right_after_pairing_then_only_when_the_text_changed(self):
        self.upari()
        self.dodatak.korak(0)
        self.assertEqual(self.posluzitelj.zapisi(), [{"kind": "snapshot", "trigger": "interval", "text": "Prvi odlomak."}])
        self.dodatak.korak(INTERVAL_S - 1)
        self.dodatak.korak(INTERVAL_S + 1)  # due, but the text is the same
        self.assertEqual(len(self.posluzitelj.zapisi()), 1)
        self.rad.model.sadrzaj += "\r\nDrugi odlomak."
        self.dodatak.korak(INTERVAL_S + 2)
        self.assertEqual(len(self.posluzitelj.zapisi()), 1)  # unchanged text pushed the next one
        self.dodatak.korak(2 * INTERVAL_S + 2)
        self.assertEqual(self.posluzitelj.zapisi()[-1]["text"], "Prvi odlomak.\nDrugi odlomak.")

    def test_a_save_sends_a_snapshot_but_never_two_within_ten_seconds(self):
        self.upari()
        self.dodatak.korak(0)
        self.dodatak.spremljen(self.rad)
        self.dodatak.korak(5)
        self.assertEqual(len(self.posluzitelj.zapisi()), 1)  # waits for the server's window
        self.dodatak.korak(12)
        self.assertEqual(self.posluzitelj.zapisi()[-1], {"kind": "snapshot", "trigger": "save", "text": "Prvi odlomak."})
        self.dodatak.korak(30)
        self.assertEqual(len(self.posluzitelj.zapisi()), 2)  # the save is sent once

    def test_a_save_under_a_new_name_moves_the_kept_link(self):
        self.upari()
        self.rad.model.url = "file:///rad/zavrsni-v2.odt"
        self.dodatak.spremljen(self.rad)
        self.assertEqual(self.pohrana.veza().dokument, "file:///rad/zavrsni-v2.odt")

    def test_a_paste_is_its_length_only(self):
        self.upari()
        self.dodatak.zalijepljeno(self.rad, 17)
        self.dodatak.zalijepljeno(self.rad, 0)
        self.dodatak.zalijepljeno(self.drugi, 9)  # another document: ignored
        self.dodatak.korak(0)
        self.assertEqual(self.posluzitelj.zapisi()[0], {"kind": "paste", "characters": 17})
        self.assertEqual([z["kind"] for z in self.posluzitelj.zapisi()], ["paste", "snapshot"])

    def test_another_document_is_never_read(self):
        self.upari()
        self.dodatak.stanje(self.drugi)
        self.dodatak.spremljen(self.drugi)
        self.dodatak.lijepljenje_bez_promjene(self.drugi, 0)
        for sada in (0, 15, INTERVAL_S + 20):
            self.drugi.model.sadrzaj += " još"
            self.dodatak.korak(sada)
        self.assertEqual(self.drugi.model.citanja, 0)
        self.assertTrue(all("Tuđi" not in z.get("text", "") for z in self.posluzitelj.zapisi()))

    def test_disconnecting_stops_everything_and_forgets_the_token(self):
        self.upari()
        self.dodatak.korak(0)
        self.dodatak.prekini()
        self.assertIsNone(self.pohrana.veza())
        self.dodatak.spremljen(self.rad)
        self.dodatak.zalijepljeno(self.rad, 5)
        self.rad.model.sadrzaj = "Promijenjeno."
        self.dodatak.korak(INTERVAL_S * 3)
        self.assertEqual(len(self.posluzitelj.zapisi()), 1)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.NEPOVEZANO)

    def test_a_link_revoked_in_ductura_ends_here_too(self):
        self.upari()
        self.posluzitelj.opozvano = True
        self.dodatak.korak(0)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.PREKINUTO)
        self.assertIsNone(self.pohrana.veza())
        self.rad.model.sadrzaj = "Promijenjeno."
        self.dodatak.korak(INTERVAL_S * 3)
        self.assertEqual(len(self.posluzitelj.zapisi()), 1)  # only the refused one
        self.assertGreater(self.promjene, 1)  # the indicator was told

    def test_when_ductura_does_not_answer_it_waits_and_tries_again(self):
        self.upari()
        self.posluzitelj.dostupan = False
        self.dodatak.korak(0)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.CEKA)
        self.dodatak.korak(2)
        self.dodatak.korak(PONOVI_NAKON_S - 1)
        self.assertEqual(len(self.posluzitelj.zahtjevi), 2)  # pairing and one try
        self.posluzitelj.dostupan = True
        self.dodatak.korak(PONOVI_NAKON_S)
        self.assertEqual(self.posluzitelj.zapisi()[-1]["trigger"], "interval")
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.POVEZANO)

    def test_a_text_longer_than_a_snapshot_is_not_sent(self):
        self.upari()
        self.rad.model.sadrzaj = "x" * 1_000_001
        self.dodatak.korak(0)
        self.assertEqual(self.posluzitelj.zapisi(), [])
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.PREDUGO)
        self.rad.model.sadrzaj = "Kraće."
        self.dodatak.korak(INTERVAL_S)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.POVEZANO)

    def test_reopening_the_same_file_keeps_the_link(self):
        self.upari()
        self.dodatak.zatvoren(self.rad)
        self.assertIs(self.dodatak.stanje(self.drugi), Stanje.DRUGI_DOKUMENT)
        self.assertEqual(self.dodatak.korak(0), [])
        poslije = self.novi()  # LibreOffice started again
        self.assertFalse(poslije.otvoren(self.drugi))
        ponovno = dokument()
        self.assertTrue(poslije.otvoren(ponovno))
        self.assertIs(poslije.stanje(ponovno), Stanje.POVEZANO)
        poslije.korak(0)
        self.assertEqual(self.posluzitelj.zapisi()[-1]["text"], "Prvi odlomak.")

    def test_a_never_saved_document_is_forgotten_when_closed(self):
        nov = dokument(url="", naslov="Bez naslova 1")
        self.assertIs(self.dodatak.upari(nov, KOD, ADRESA), Uparivanje.USPJEH)
        self.assertIsNone(self.pohrana.veza())
        self.dodatak.zatvoren(nov)
        self.assertIs(self.dodatak.stanje(self.rad), Stanje.NEPOVEZANO)


if __name__ == "__main__":
    unittest.main()
