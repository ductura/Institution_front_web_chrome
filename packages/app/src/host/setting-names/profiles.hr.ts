/**
 * The names of the Lekta rule profiles. A profile id is `<faculty>[-<study>]-<level>`; the names of faculties and studies
 * are those of the Lekta catalogue (packages/lekta/data), copied here so a settings page does not load the registry.
 * The test beside this module compares the faculties with that catalogue.
 */
export const FACULTIES: Readonly<Record<string, string>> = {
  adu: "Akademija dramske umjetnosti",
  agr: "Agronomski fakultet",
  alu: "Akademija likovnih umjetnosti",
  arh: "Arhitektonski fakultet",
  efzg: "Ekonomski fakultet",
  erf: "Edukacijsko-rehabilitacijski fakultet",
  fbf: "Farmaceutsko-biokemijski fakultet",
  fer: "Fakultet elektrotehnike i računarstva",
  ffrz: "Fakultet filozofije i religijskih znanosti",
  ffzg: "Filozofski fakultet",
  fhs: "Fakultet hrvatskih studija",
  fkit: "Fakultet kemijskog inženjerstva i tehnologije",
  foi: "Fakultet organizacije i informatike",
  fpz: "Fakultet prometnih znanosti",
  fpzg: "Fakultet političkih znanosti",
  fsb: "Fakultet strojarstva i brodogradnje",
  geof: "Geodetski fakultet",
  geoteh: "Geotehnički fakultet",
  grad: "Građevinski fakultet",
  grf: "Grafički fakultet",
  kbf: "Katolički bogoslovni fakultet",
  kif: "Kineziološki fakultet",
  mef: "Medicinski fakultet",
  muza: "Muzička akademija",
  mvi: "Teološki fakultet Matija Vlačić Ilirik",
  pbf: "Prehrambeno-biotehnološki fakultet",
  pmf: "Prirodoslovno-matematički fakultet",
  pravo: "Pravni fakultet",
  rgnf: "Rudarsko-geološko-naftni fakultet",
  sfzg: "Stomatološki fakultet",
  simet: "Metalurski fakultet",
  sumfak: "Fakultet šumarstva i drvne tehnologije",
  ttf: "Tekstilno-tehnološki fakultet",
  ufzg: "Učiteljski fakultet",
  vef: "Veterinarski fakultet",
};

const LEVELS: Readonly<Record<string, string>> = {
  "opci-akademski-rad": "opći akademski rad",
  "zavrsni-av": "završni rad, audiovizualni",
  "zavrsni-tekst": "završni rad, tekst",
  "master-thesis": "diplomski rad",
  bakalaureatski: "završni rad",
  prijediplomski: "završni rad",
  zavrsni: "završni rad",
  diplomski: "diplomski rad",
  graduate: "diplomski rad",
  doktorski: "doktorski rad",
  specijalisticki: "specijalistički rad",
  seminarski: "seminarski rad",
};

const STUDIES: Readonly<Record<string, string>> = {
  "adu-dramaturgija": "Dramaturgija",
  "adu-ftv-rezija": "Filmska i TV režija",
  "adu-gluma": "Gluma",
  "adu-kazalisna-rezija": "Kazališna režija i radiofonija",
  "adu-montaza": "Montaža",
  "adu-opci": "opći profil",
  "adu-produkcija": "Produkcija",
  "adu-snimanje": "Snimanje",
  "alu-grafika": "Grafika",
  "alu-kiparstvo": "Kiparstvo",
  "alu-konzerviranje": "Konzerviranje i restauriranje",
  "alu-nastavnicki": "Nastavnički odsjek",
  "alu-novi-mediji": "Animirani film i novi mediji",
  "alu-slikarstvo": "Slikarstvo",
  "ffzg-arheologija": "Arheologija",
  "ffzg-etnologija": "Etnologija i kulturna antropologija",
  "ffzg-filozofija": "Filozofija",
  "ffzg-informacijske": "Informacijske i komunikacijske znanosti",
  "ffzg-kroatistika": "Kroatistika",
  "ffzg-lingvistika": "Lingvistika",
  "ffzg-pedagogija": "Pedagogija",
  "ffzg-povijest-umjetnosti": "Povijest umjetnosti",
  "ffzg-psihologija": "Psihologija",
  "ffzg-sociologija": "Sociologija",
  "ffzg-svedski": "Švedski jezik i kultura",
  "fpzg-mes": "Master of European Studies",
  "fpzg-nacionalna-sigurnost": "Nacionalna sigurnost",
  "fpzg-novinarstvo": "Novinarstvo",
  "fpzg-politologija": "Politologija",
  "pmf-biologija": "Biologija",
  "pmf-fizika": "Fizika",
  "pmf-geofizika": "Geofizika",
  "pmf-geografija": "Geografija",
  "pmf-geologija": "Geologija",
  "pmf-matematika": "Matematika",
  "pravo-javna-uprava": "Javna uprava",
  "pravo-porezni": "Porezni studij",
  "pravo-socijalna-politika": "Socijalna politika",
  "pravo-socijalne-djelatnosti": "Socijalne djelatnosti",
  "pravo-socijalni": "Socijalne djelatnosti",
  "pravo-socijalni-rad": "Socijalni rad",
  "ttf-dizajn": "Tekstilni i modni dizajn",
};

/** Ids that name the study after the level, or no study at all: [faculty, study, kind of work]. */
const IRREGULAR: Readonly<Record<string, readonly [string, string, string]>> = {
  "dizajn-diplomski": ["arh", "Dizajn", "diplomski rad"],
  "efzg-strucni-racunovodstvo": ["efzg", "stručni studij Računovodstvo", "diplomski rad"],
  "fpzg-doktorski-politologija": ["fpzg", "Politologija", "doktorski rad"],
  "fpzg-specijalisticki-odnosi-s-javnoscu": ["fpzg", "Odnosi s javnošću", "specijalistički rad"],
  "fpzg-specijalisticki-prilagodba-eu": ["fpzg", "Prilagodba Europskoj uniji", "specijalistički rad"],
  "fpzg-specijalisticki-sigurnosna-politika-rh": ["fpzg", "Sigurnosna politika Republike Hrvatske", "specijalistički rad"],
  "fpzg-specijalisticki-vanjska-politika-diplomacija": ["fpzg", "Vanjska politika i diplomacija", "specijalistički rad"],
  "pravo-doktorski-pravne-znanosti": ["pravo", "Pravne znanosti", "doktorski rad"],
  "pravo-integrirani-diplomski": ["pravo", "Pravo", "diplomski rad"],
  "pravo-opci-pravni-akademski-rad": ["pravo", "Pravo", "opći akademski rad"],
  "pravo-specijalisticki-pravni-opci": ["pravo", "Pravo", "specijalistički rad"],
};

const compose = (faculty: string, study: string | null, kind: string): string =>
  study === null ? `${faculty}: ${kind}` : `${faculty}, ${study}: ${kind}`;

/** "Fakultet političkih znanosti, Politologija: diplomski rad"; `null` when a part of the id has no name. */
export function profileName(id: string): string | null {
  const irregular = IRREGULAR[id];
  if (irregular !== undefined) return compose(FACULTIES[irregular[0]] ?? irregular[0], irregular[1], irregular[2]);
  const [prefix = "", ...parts] = id.split("-");
  const faculty = FACULTIES[prefix];
  const level = Object.keys(LEVELS).find((l) => id.endsWith(`-${l}`));
  if (faculty === undefined || level === undefined) return null;
  const middle = parts.join("-").slice(0, -level.length).replace(/-$/, "");
  const study = middle === "" ? null : STUDIES[`${prefix}-${middle}`];
  return study === undefined ? null : compose(faculty, study, LEVELS[level] as string);
}
