// FAK-20: the seat of each faculty with a title-page template, for the last line of the page ("Zagreb, 2026.").
// By Lekta's unit id. Sveučilište Sjever (unin) has two centres, so its place is left for the student to write.
const SEATS: Readonly<Record<string, string>> = {
  "Zagreb": "adu agr alu effectus efzg erf fbf fer ffrz ffzg fhs fkit fpz fpzg fsb geof grad grf hks kbf kif mef muza pbf pmf pravo pvzg rgnf rrif sfzg sumfak ttf tvz ufzg vef vern vkjs vsite vss zsem zvu",
  "Rijeka": "apuri biotech efri ffri fizri fzsri gradri inf medri pfri pravri riteh ufri veleri",
  "Split": "aspira efst fesb ffst fgag kbfst kifst ktfst mefst pfst pmfst",
  "Osijek": "biolos efos fazos fdmz ferit ffos fizos foozos grafos kemos mathos mefos pravos ptfos uaos",
  "Pula": "fetpu ffpu fipu foozpu fpzpu mapu mfpu tfpu",
  "Slavonski Brod": "odhz sfsb teho",
  "Bjelovar": "vub", "Čakovec": "mev", "Dubrovnik": "unidu", "Đakovo": "kbfdj", "Karlovac": "vuka", "Knin": "veleknin",
  "Krapina": "vhzk", "Križevci": "vguk", "Opatija": "fmtu", "Požega": "ftrr", "Šibenik": "vus", "Velika Gorica": "vvg",
  "Virovitica": "vuv", "Vukovar": "vevu", "Zadar": "unizd", "Zaprešić": "bak",
};

const PLACES = new Map(Object.entries(SEATS).flatMap(([place, units]) => units.split(" ").map((unit) => [unit, place] as const)));

/** The faculty's seat, or null when it is not one place. */
export const facultyPlace = (unitId: string): string | null => PLACES.get(unitId) ?? null;
