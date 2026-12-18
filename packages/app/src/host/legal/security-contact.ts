// SIG-PRIJAVA-RANJIVOSTI: the public page "Sigurnosni kontakt" and the facts shared with public/.well-known/security.txt
// (RFC 9116). Only the shared institutional address is published, never a personal one.

import type { InfoPageContent } from "../public/pages/content.hr";

export const SECURITY_CONTACT_PATH = "/sigurnosni-kontakt";
export const SECURITY_CONTACT_ADDRESS = "kontakt@ductura.org";
/** Working days to acknowledge a report and to send a first assessment; security.txt says the same. */
export const ACKNOWLEDGE_WORKING_DAYS = 5;
export const ASSESSMENT_WORKING_DAYS = 15;

export const securityContactPage: InfoPageContent = {
  path: SECURITY_CONTACT_PATH,
  title: "Sigurnosni kontakt",
  eyebrow: "Sigurnosni kontakt",
  heading: ["Našli ste propust?", "Javite nam ga."],
  lead: "Ovdje piše kako prijaviti sigurnosnu ranjivost u Ducturi i što možete očekivati nakon prijave.",
  sections: [
    {
      id: "kako-prijaviti",
      title: "Kako prijaviti",
      blocks: [
        {
          kind: "p",
          text: ["Pišite na ", { href: `mailto:${SECURITY_CONTACT_ADDRESS}`, label: SECURITY_CONTACT_ADDRESS }, ", na hrvatskom ili engleskom jeziku. To je zajednička adresa Ducture, ne osobna."],
        },
        {
          kind: "list",
          items: [
            "Opišite što ste uočili i gdje (adresa stranice ili ruta).",
            "Navedite korake kojima se propust može ponoviti.",
            "Ne šaljite stvarne osobne podatke ni studentske radove; dovoljan je izmišljeni primjer.",
            "Pojedinosti ne objavljujte javno dok ne odgovorimo i ne ispravimo propust.",
          ],
        },
      ],
    },
    {
      id: "rok-odgovora",
      title: "Rok odgovora",
      blocks: [
        {
          kind: "terms",
          rows: [
            { term: "Potvrda prijema", text: `Najkasnije ${ACKNOWLEDGE_WORKING_DAYS} radnih dana.` },
            { term: "Prva procjena", text: `Najkasnije ${ASSESSMENT_WORKING_DAYS} radnih dana od prijave.` },
            { term: "Ishod", text: "Javljamo vam kad je propust ispravljen ili zašto nije ranjivost." },
          ],
        },
      ],
    },
    {
      id: "datoteka",
      title: "Strojno čitljiv zapis",
      blocks: [
        {
          kind: "p",
          text: ["Isti podaci nalaze se u datoteci ", { href: "https://ductura.org/.well-known/security.txt", label: "security.txt" }, " po normi RFC 9116."],
        },
      ],
    },
  ],
};
