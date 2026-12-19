import http.server
import json
import threading
import unittest

import lazni_uno  # noqa: F401
from lazni_posluzitelj import KOD, LINK, RAD, TOKEN, ZAPIS, LazniPosluzitelj
from ductura_lo.posluzitelj import Ishod, Klijent, Odgovor, urllib_transport


def odgovor(status, tijelo):
    return Odgovor(status, json.dumps(tijelo).encode("utf-8"))


class KlijentTest(unittest.TestCase):
    def setUp(self):
        self.posluzitelj = LazniPosluzitelj()
        self.klijent = Klijent("https://ductura.example", self.posluzitelj)

    def test_pairing_sends_exactly_the_code_and_the_application(self):
        ishod, uparenje = self.klijent.upari(KOD)
        self.assertIs(ishod, Ishod.USPJEH)
        self.assertEqual(uparenje, (TOKEN, LINK, RAD))
        url, zaglavlja, tijelo = self.posluzitelj.zahtjevi[0]
        self.assertEqual(url, "https://ductura.example/api/v1/addin/pair")
        self.assertEqual(tijelo, {"code": KOD, "application": "libreoffice"})
        self.assertNotIn("Authorization", zaglavlja)
        self.assertNotIn("Cookie", zaglavlja)
        self.assertEqual(zaglavlja["Content-Type"], "application/json")
        # Pairing runs while Writer waits on the dialog: a short timeout (review of #1830).
        self.assertEqual(self.posluzitelj.istekovi, [5])
        self.klijent.snimka(TOKEN, "save", "a")
        self.assertEqual(self.posluzitelj.istekovi, [5, 15])

    def test_an_unknown_expired_or_used_code_is_one_answer(self):
        self.assertIs(self.klijent.upari("ZZZZ9999")[0], Ishod.NEPOZNAT_KOD)
        self.assertIs(self.klijent.upari(KOD)[0], Ishod.USPJEH)
        self.assertIs(self.klijent.upari(KOD)[0], Ishod.NEPOZNAT_KOD)  # works once

    def test_a_pairing_answer_outside_the_contract_is_not_trusted(self):
        dobro = {"token": TOKEN, "linkId": LINK, "assignmentId": RAD, "source": "addin_libreoffice"}
        losi = [
            dict(dobro, extra=1),
            dict(dobro, source="addin_word"),
            dict(dobro, token="kratak"),
            dict(dobro, linkId="nije-uuid"),
            {k: v for k, v in dobro.items() if k != "assignmentId"},
            [],
        ]
        for los in losi:
            with self.subTest(los=los):
                self.posluzitelj.sljedeci = [odgovor(200, los)]
                self.assertEqual(self.klijent.upari(KOD), (Ishod.NEDOSTUPNO, None))
        self.posluzitelj.sljedeci = [Odgovor(200, b"<html>")]
        self.assertEqual(self.klijent.upari(KOD), (Ishod.NEDOSTUPNO, None))

    def test_statuses_of_pairing(self):
        for status, ocekivano in ((404, Ishod.NEPOZNAT_KOD), (422, Ishod.ODBIJENO), (415, Ishod.ODBIJENO),
                                  (429, Ishod.PREBRZO), (503, Ishod.NEDOSTUPNO), (302, Ishod.NEDOSTUPNO),
                                  (201, Ishod.NEDOSTUPNO)):
            with self.subTest(status=status):
                self.posluzitelj.sljedeci = [odgovor(status, {})]
                self.assertIs(self.klijent.upari(KOD)[0], ocekivano)

    def test_no_answer_is_unavailable(self):
        self.posluzitelj.dostupan = False
        self.assertIs(self.klijent.upari(KOD)[0], Ishod.NEDOSTUPNO)
        self.assertIs(self.klijent.snimka(TOKEN, "save", "a"), Ishod.NEDOSTUPNO)

    def test_a_snapshot_carries_the_token_and_only_the_contract_fields(self):
        self.assertIs(self.klijent.snimka(TOKEN, "interval", "Tekst šđčćž"), Ishod.USPJEH)
        url, zaglavlja, tijelo = self.posluzitelj.zahtjevi[0]
        self.assertEqual(url, "https://ductura.example/api/v1/addin/records")
        self.assertEqual(zaglavlja["Authorization"], "Bearer " + TOKEN)
        self.assertEqual(tijelo, {"kind": "snapshot", "trigger": "interval", "text": "Tekst šđčćž"})
        with self.assertRaises(ValueError):
            self.klijent.snimka(TOKEN, "keystroke", "a")

    def test_a_paste_carries_only_its_length(self):
        self.assertIs(self.klijent.lijepljenje(TOKEN, 42), Ishod.USPJEH)
        self.assertEqual(self.posluzitelj.zapisi(), [{"kind": "paste", "characters": 42}])
        self.klijent.lijepljenje(TOKEN, 99_000_000)
        self.assertEqual(self.posluzitelj.zapisi()[-1]["characters"], 10_000_000)
        for los in (0, -1, True, 1.5):
            with self.assertRaises(ValueError):
                self.klijent.lijepljenje(TOKEN, los)

    def test_statuses_of_records(self):
        for status, ocekivano in ((401, Ishod.VEZA_PREKINUTA), (404, Ishod.ODBIJENO), (413, Ishod.PREVELIKO),
                                  (422, Ishod.ODBIJENO), (429, Ishod.PREBRZO), (500, Ishod.NEDOSTUPNO),
                                  (200, Ishod.NEDOSTUPNO)):
            with self.subTest(status=status):
                self.posluzitelj.sljedeci = [odgovor(status, {})]
                self.assertIs(self.klijent.snimka(TOKEN, "save", "a"), ocekivano)
        self.posluzitelj.sljedeci = [odgovor(201, {"recordId": ZAPIS, "source": "addin_word",
                                                   "receivedAt": "2026-12-10T12:00:00.000Z"})]
        self.assertIs(self.klijent.snimka(TOKEN, "save", "a"), Ishod.NEDOSTUPNO)

    def test_a_body_over_4_mib_is_not_sent(self):
        # Under a million code points, but over 4 MiB once encoded (4 bytes each).
        self.assertIs(self.klijent.snimka(TOKEN, "save", "\U0001F600" * 1_048_577), Ishod.PREVELIKO)
        self.assertEqual(self.posluzitelj.zahtjevi, [])


class _Rukovatelj(http.server.BaseHTTPRequestHandler):
    primljeno: list = []

    def do_POST(self):
        duljina = int(self.headers.get("Content-Length", "0"))
        _Rukovatelj.primljeno.append((self.path, dict(self.headers), self.rfile.read(duljina)))
        if self.path == "/api/v1/addin/records":
            self.send_response(307)
            self.send_header("Location", "/drugdje")
            self.end_headers()
            return
        tijelo = json.dumps({"token": TOKEN, "linkId": LINK, "assignmentId": RAD,
                             "source": "addin_libreoffice"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(tijelo)))
        self.end_headers()
        self.wfile.write(tijelo)

    def log_message(self, *args):
        pass


class UrllibTransportTest(unittest.TestCase):
    """The real transport against a local HTTP server: no redirect is ever followed."""

    @classmethod
    def setUpClass(cls):
        cls.server = http.server.HTTPServer(("127.0.0.1", 0), _Rukovatelj)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.klijent = Klijent("http://127.0.0.1:%d" % cls.server.server_port, urllib_transport)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        _Rukovatelj.primljeno.clear()

    def test_pairs_over_http(self):
        self.assertEqual(self.klijent.upari(KOD), (Ishod.USPJEH, (TOKEN, LINK, RAD)))
        put, zaglavlja, tijelo = _Rukovatelj.primljeno[0]
        self.assertEqual(json.loads(tijelo), {"code": KOD, "application": "libreoffice"})
        self.assertNotIn("Authorization", zaglavlja)

    def test_a_redirect_is_not_followed_with_the_token(self):
        self.assertIs(self.klijent.snimka(TOKEN, "save", "a"), Ishod.NEDOSTUPNO)
        self.assertEqual([p for p, _, _ in _Rukovatelj.primljeno], ["/api/v1/addin/records"])

    def test_no_server_is_unavailable(self):
        klijent = Klijent("http://127.0.0.1:9", urllib_transport)
        self.assertIs(klijent.upari(KOD)[0], Ishod.NEDOSTUPNO)


if __name__ == "__main__":
    unittest.main()
