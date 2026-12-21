// The offline exercise has no assignment endpoint. This projection accompanies public/ogledni-rad/profiles.js.
// Only verified section-surgery-rules and page-number-start-at-intro from the Lekta packages apply.
const roman = new Set([
  "fpzg-opci-akademski-rad", "fpzg-politologija-diplomski", "fpzg-novinarstvo-zavrsni-tekst",
  "fpzg-politologija-zavrsni", "fpzg-novinarstvo-diplomski", "fpzg-mes-master-thesis",
  "fpzg-nacionalna-sigurnost-diplomski", "fpzg-specijalisticki-prilagodba-eu",
  "fpzg-specijalisticki-sigurnosna-politika-rh", "fpzg-specijalisticki-odnosi-s-javnoscu",
  "fpzg-specijalisticki-vanjska-politika-diplomacija",
]);
const fromIntro = new Set([
  "ffri-doktorski", "inf-doktorski", "pravri-doktorski", "gradri-doktorski", "fmtu-doktorski",
  "efri-doktorski", "pfri-doktorski", "riteh-doktorski", "fizri-doktorski", "mef-doktorski",
  "pmf-biologija-zavrsni", "ktfst-doktorski", "pmf-geologija-zavrsni", "biotech-doktorski",
  "pmf-doktorski", "fpz-doktorski", "pmf-geologija-seminarski", "unizd-francuski-seminarski",
  "vuka-strojarski-zavrsni", "rgnf-doktorski", "sumfak-doktorski", "ffzg-doktorski", "geoteh-zavrsni",
  "geoteh-diplomski", "geoteh-doktorski", "vuka-strojarski-diplomski", "fetpu-seminarski",
]);

export function numberingFor(id: string) {
  const romanFront = roman.has(id);
  const right = id === "biolos-zavrsni";
  return {
    numberStart: romanFront || right || fromIntro.has(id) ? "intro" : "all",
    numberPosition: right ? "right" : "center",
    romanFront,
  } as const;
}
