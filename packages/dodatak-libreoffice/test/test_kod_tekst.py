import unittest

import lazni_uno  # noqa: F401  (puts the extension's folders on sys.path)
from ductura_lo import kod, tekst


class KodTest(unittest.TestCase):
    def test_accepts_the_code_as_the_server_reads_it(self):
        self.assertEqual(kod.normaliziraj_kod("ABCD2345"), "ABCD2345")
        self.assertEqual(kod.normaliziraj_kod(" abcd-2345 "), "ABCD2345")
        self.assertEqual(kod.normaliziraj_kod("ab cd\t23-45"), "ABCD2345")

    def test_refuses_what_cannot_be_a_code(self):
        for los in ("", "ABCD234", "ABCD23456", "ABCD234O", "ABCD2341", "ABCDI234", "ABCDL234",
                    "ABCD234Ž", "ABCD 234 5 6", "-" * 70, None, 12345678):
            with self.subTest(los=los):
                self.assertIsNone(kod.normaliziraj_kod(los))

    def test_address_is_https_or_this_computer(self):
        self.assertEqual(kod.normaliziraj_adresu("https://ductura.example"), "https://ductura.example")
        self.assertEqual(kod.normaliziraj_adresu(" HTTPS://Ductura.Example:8443/ "), "https://ductura.example:8443")
        self.assertEqual(kod.normaliziraj_adresu("http://localhost:8000"), "http://localhost:8000")
        self.assertEqual(kod.normaliziraj_adresu("http://127.0.0.1:8000"), "http://127.0.0.1:8000")
        self.assertEqual(kod.normaliziraj_adresu("http://[::1]:8000"), "http://[::1]:8000")

    def test_address_refuses_anything_the_token_could_leak_through(self):
        for losa in ("http://ductura.example", "ftp://localhost", "https://", "ductura.example",
                     "https://korisnik:lozinka@ductura.example", "https://ductura.example/api",
                     "https://ductura.example?x=1", "https://ductura.example#a", "https://a b.example",
                     "https://ductura.example:99999", "javascript:alert(1)", "", None):
            with self.subTest(losa=losa):
                self.assertIsNone(kod.normaliziraj_adresu(losa))


class TekstTest(unittest.TestCase):
    def test_one_form_of_line_ends_and_no_nul(self):
        self.assertEqual(tekst.snimka("a\r\nb\rc\x00d"), "a\nb\ncd")

    def test_lone_surrogates_become_replacement_characters(self):
        self.assertEqual(tekst.snimka("a\ud800b\udfffc"), "a\ufffdb\ufffdc")
        self.assertEqual(tekst.duljina("\U0001F600"), 1)  # one code point, as the server counts

    def test_the_longest_snapshot_is_a_million_code_points(self):
        self.assertEqual(len(tekst.snimka("x" * 1_000_000)), 1_000_000)
        self.assertIsNone(tekst.snimka("x" * 1_000_001))
        # A Windows line end is one code point once made "\n".
        self.assertEqual(len(tekst.snimka("x" * 999_999 + "\r\n")), 1_000_000)


if __name__ == "__main__":
    unittest.main()
