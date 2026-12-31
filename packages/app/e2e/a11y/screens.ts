// The main screens of the institution front (WEB-1805, M11.6): every page of
// each role's navigation, the public pages and the pages reached from them,
// with the role whose session opens it. Ids are invented; they are the ids the
// fake server's "puno" scenario (test-fakes/viz-scenariji.ts) answers with data.
import { ASSIGNMENT_ID, COURSE_ID, type Role } from "./fake-server";

export type Screen = { readonly name: string; readonly path: string; readonly role: Role };

const A = ASSIGNMENT_ID;
/** An invented document id for the teacher's work language exception. */
const D = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f01";
/** The submitted task of "puno" (Kolegij C): the pages after a submission have a receipt to show. */
const SUBMITTED = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e03";
/** The document of the contract's submission receipt: the teacher's submission view matches it to the work. */
const RECEIPT_DOCUMENT = "izmisljeni-rad-predaje-0001";
/** The teacher's own course of "puno" (teacher.courses.get). */
const TEACHER_COURSE = "2c1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e01";

export const SCREENS: readonly Screen[] = [
  // Public: no session is read.
  { name: "prijava", path: "/prijava", role: null },
  { name: "nepostojeća stranica", path: "/nepostojeca-stranica", role: "student" },
  { name: "stanje sustava", path: "/stanje", role: null },
  { name: "provjera potvrde", path: "/provjera", role: null },
  { name: "nema ovlasti", path: "/nema-ovlasti?kind=denied", role: null },
  { name: "prijava istekla", path: "/nema-ovlasti?kind=expired", role: null },
  { name: "izjava o pristupačnosti", path: "/pristupacnost", role: null },
  { name: "o aplikaciji", path: "/o-aplikaciji", role: null },
  // D-318 (DAN-1574): the five public information pages of the address map.
  { name: "preuzimanja", path: "/preuzimanja", role: null },
  { name: "pomoć", path: "/pomoc", role: null },
  { name: "kontakt", path: "/kontakt", role: null },
  { name: "uvjeti korištenja", path: "/uvjeti-koristenja", role: null },
  { name: "privatnost", path: "/privatnost", role: null },
  { name: "impresum", path: "/impresum", role: null },
  { name: "preuzimanje izvoza podataka", path: "/izvoz-podataka/IzmisljeniTokenZaProvjeruPristupacnosti_001", role: null },
  // Student.
  { name: "student: moji zadaci", path: "/student/moji-zadaci", role: "student" },
  { name: "student: moji kolegiji", path: "/student/moji-kolegiji", role: "student" },
  { name: "student: moji radovi", path: "/student/moji-radovi", role: "student" },
  { name: "student: brisanje radova", path: "/student/moji-radovi/brisanje", role: "student" },
  { name: "student: radni prostor", path: "/student/nastavi-pisati", role: "student" },
  { name: "student: zahtjev za mentorstvo", path: "/student/zahtjev-za-mentorstvo", role: "student" },
  { name: "student: dnevnik prakse", path: "/student/dnevnik-prakse", role: "student" },
  { name: "student: gradivo za kodiranje", path: "/student/gradivo-za-kodiranje", role: "student" },
  { name: "student: upitnici", path: "/student/upitnici", role: "student" },
  { name: "student: rokovi u kalendar", path: "/student/rokovi-u-kalendar", role: "student" },
  { name: "student: izvoz kodiranja", path: "/student/izvoz-kodiranja", role: "student" },
  { name: "student: upis kodom", path: "/student/upis-u-kolegij", role: "student" },
  { name: "student: upis u kolegij", path: `/student/upis-u-kolegij/${COURSE_ID}`, role: "student" },
  { name: "student: zadatak", path: `/student/zadatak/${A}`, role: "student" },
  { name: "student: moj tim", path: `/student/zadatak/${A}/moj-tim`, role: "student" },
  { name: "student: dokument iz Worda", path: `/student/zadatak/${A}/dokument-iz-worda`, role: "student" },
  { name: "student: rad", path: `/student/radni-prostor/${A}`, role: "student" },
  { name: "student: predaja, izjava", path: `/student/radni-prostor/${A}/predaja`, role: "student" },
  { name: "student: predaja, izjava o radu", path: `/student/radni-prostor/${A}/predaja/izjava`, role: "student" },
  { name: "student: predaja, pregled", path: `/student/radni-prostor/${A}/predaja/pregled`, role: "student" },
  { name: "student: predaja, slanje", path: `/student/radni-prostor/${A}/predaja/slanje`, role: "student" },
  { name: "student: predaja, potvrda", path: `/student/radni-prostor/${SUBMITTED}/predaja/potvrda`, role: "student" },
  { name: "student: dnevnik pristupa", path: `/student/radni-prostor/${SUBMITTED}/dnevnik-pristupa`, role: "student" },
  { name: "student: reprodukcija", path: `/student/radni-prostor/${A}/reprodukcija`, role: "student" },
  { name: "student: podrijetlo teksta", path: `/student/radni-prostor/${SUBMITTED}/podrijetlo-teksta`, role: "student" },
  { name: "student: provjera podudarnosti", path: `/student/radni-prostor/${A}/podudarnost`, role: "student" },
  { name: "student: razgovor o radu", path: `/student/radni-prostor/${A}/razgovor-o-radu`, role: "student" },
  { name: "student: komentari mentora", path: `/student/radni-prostor/${A}/komentari`, role: "student" },
  { name: "student: kako Ductura radi", path: "/kako-radi", role: "student" },
  { name: "student: postavke profila", path: "/profil", role: "student" },
  // WEB-V15-E2E: "Statistička analiza" (the function is off until the server switches it on; the scenario answers the catalogue).
  { name: "student: statistička analiza", path: "/student/statisticka-analiza", role: "student" },
  // NAZ-ULOGE-ADRESE: the teacher's own address of the same page.
  { name: "nastavnik: statistička analiza", path: "/nastavnik/statisticka-analiza", role: "teacher" },
  // Operator (WEB-NUZ-OPERATER): its own page in the host, no longer public.
  { name: "operater: mjerila pilota", path: "/operater/mjerila-pilota", role: "operator" },
  // Teacher.
  { name: "nastavnik: kolegiji", path: "/nastavnik/moji-kolegiji", role: "teacher" },
  { name: "nastavnik: kolegiji i kodovi za upis", path: "/nastavnik/kolegiji-i-kodovi", role: "teacher" },
  { name: "nastavnik: studenti kolegija", path: `/nastavnik/moji-kolegiji/${TEACHER_COURSE}/popis-studenata`, role: "teacher" },
  { name: "nastavnik: zbirno po kolegiju", path: `/nastavnik/moji-kolegiji/${TEACHER_COURSE}/zbirni-pregled`, role: "teacher" },
  { name: "nastavnik: brz put", path: "/nastavnik/brz-put", role: "teacher" },
  { name: "nastavnik: mentorstva", path: "/nastavnik/radovi-uz-mentora", role: "teacher" },
  { name: "nastavnik: dnevnik prakse studenata", path: "/nastavnik/radovi-uz-mentora/dnevnik-prakse", role: "teacher" },
  { name: "nastavnik: zbirni pregled", path: "/nastavnik/zbirni-pregled", role: "teacher" },
  { name: "nastavnik: kalendar", path: "/nastavnik/kalendar", role: "teacher" },
  { name: "nastavnik: novi zadatak", path: "/nastavnik/zadatak/novi", role: "teacher" },
  { name: "nastavnik: nova verzija zadatka", path: `/nastavnik/zadatak/${A}/uredi`, role: "teacher" },
  { name: "nastavnik: timovi na zadatku", path: `/nastavnik/zadatak/${A}/timovi`, role: "teacher" },
  { name: "nastavnik: produljenje roka", path: `/nastavnik/zadatak/${A}/produljenje`, role: "teacher" },
  { name: "nastavnik: jezik rada", path: `/nastavnik/zadatak/${A}/rad/${D}/jezik`, role: "teacher" },
  { name: "nastavnik: rad studenta", path: `/nastavnik/rad/${A}`, role: "teacher" },
  { name: "nastavnik: predaja", path: `/nastavnik/rad/${RECEIPT_DOCUMENT}/predaja`, role: "teacher" },
  { name: "nastavnik: reprodukcija", path: `/nastavnik/rad/${A}/reprodukcija`, role: "teacher" },
  { name: "nastavnik: konzultacije", path: `/nastavnik/rad/${A}/konzultacije`, role: "teacher" },
  { name: "nastavnik: provjera podudarnosti", path: `/nastavnik/rad/${A}/podudarnost`, role: "teacher" },
  { name: "nastavnik: priprema razgovora", path: `/nastavnik/rad/${A}/priprema-razgovora`, role: "teacher" },
  { name: "nastavnik: sažetak rada", path: `/nastavnik/rad/${A}/sazetak`, role: "teacher" },
  { name: "nastavnik: usporedba verzija", path: `/nastavnik/rad/${A}/usporedba`, role: "teacher" },
  { name: "nastavnik: Merlin", path: `/nastavnik/zadatak/${A}/merlin`, role: "teacher" },
  { name: "nastavnik: predaje zadatka", path: `/nastavnik/zadatak/${A}/predaje`, role: "teacher" },
  { name: "nastavnik: postavke profila", path: "/profil", role: "teacher" },
  // Institution administrator.
  { name: "administrator: ustanova", path: "/ustanova/pregled", role: "institution_admin" },
  { name: "administrator: kolegiji", path: "/ustanova/kolegiji", role: "institution_admin" },
  { name: "administrator: korisnici", path: "/ustanova/korisnici", role: "institution_admin" },
  { name: "administrator: pravila", path: "/ustanova/pravila-fakulteta", role: "institution_admin" },
  { name: "administrator: pragovi po vrsti podrijetla", path: "/ustanova/pragovi-podrijetla", role: "institution_admin" },
  { name: "administrator: postavke fakulteta", path: "/ustanova/postavke-fakulteta", role: "institution_admin" },
  { name: "administrator: asistent na fakultetu", path: "/ustanova/postavke-fakulteta/asistent", role: "institution_admin" },
  { name: "administrator: zadane postavke fakulteta", path: "/ustanova/postavke-fakulteta/zadane-vrijednosti", role: "institution_admin" },
  { name: "student: moja prava", path: "/moja-prava", role: "student" },
  { name: "administrator: korištenje sustava", path: "/ustanova/koristenje-sustava", role: "institution_admin" },
  { name: "operater: potrošnja po ustanovi", path: "/operater/potrosnja", role: "operator" },
  { name: "administrator: čuvanje podataka", path: "/ustanova/cuvanje-podataka", role: "institution_admin" },
  { name: "administrator: izvoz podataka studenta", path: "/ustanova/izvoz-podataka", role: "institution_admin" },
  { name: "administrator: dnevnik radnji", path: "/ustanova/dnevnik-radnji", role: "institution_admin" },
  { name: "administrator: radnje operatera", path: "/ustanova/radnje-operatera", role: "institution_admin" },
  { name: "administrator: prijave problema", path: "/ustanova/prijave-problema", role: "institution_admin" },
  { name: "administrator: znak ustanove", path: "/ustanova/znak-ustanove", role: "institution_admin" },
];
