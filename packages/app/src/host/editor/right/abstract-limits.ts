// ED-POB-23: the most words a faculty profile allows in the abstract, per language, copied from Lekta's
// verified profiles so the editor does not load the whole catalogue. abstract-limits.test.ts compares the two.
const GROUPS: readonly (readonly [hr: number | null, en: number | null, profiles: string])[] = [
  [150, null, "biolos-zavrsni fpz-diplomski fpz-zavrsni rrif-zavrsni"],
  [150, 150, "pbf-diplomski pbf-zavrsni pfri-diplomski pfri-zavrsni"],
  [200, null, "biolos-diplomski pmf-biologija-graduate pravo-socijalni-rad-zavrsni veleri-diplomski veleri-zavrsni"],
  [200, 200, "grad-diplomski grad-specijalisticki grad-zavrsni kemos-diplomski kemos-zavrsni ptfos-diplomski"],
  [250, null, "bak-diplomski bak-zavrsni cps-ekoinzenjerstvo-specijalisticki efos-seminarski efos-specijalisticki efos-zavrsni efzg-integrirani-diplomski fdmri-diplomski fdmri-zavrsni fmtu-diplomski fmtu-zavrsni hks-medicinski-specijalisticki medri-farmacija-diplomski medri-medicina-diplomski sfzg-diplomski unizd-informacijske-zavrsni unizd-povijest-umj-diplomski unizd-povijest-umj-zavrsni unizd-sociologija-diplomski vkjs-diplomski vkjs-seminarski vkjs-zavrsni vss-zavrsni vuv-diplomski vuv-zavrsni"],
  [250, 250, "efos-diplomski iv-diplomski iv-zavrsni unizd-zdravstvo-diplomski unizd-zdravstvo-zavrsni"],
  [250, 350, "fdmz-diplomski mefos-diplomski mefos-zavrsni"],
  [300, null, "ffzg-psihologija-diplomski foi-diplomski foi-zavrsni kifst-diplomski kifst-zavrsni mefst-diplomski pvzg-specijalisticki pvzg-zavrsni unizd-pedagogija-diplomski vub-sestrinstvo-diplomski-seminarski vub-sestrinstvo-seminarski vub-zavrsni-sestrinstvo vub-zavrsni-tehnicki vus-diplomski vus-zavrsni"],
  [300, 300, "kif-diplomski kif-specijalisticki kifos-diplomski kifos-zavrsni pravo-socijalna-politika-diplomski pravo-socijalni-rad-diplomski ufzg-diplomski ufzg-zavrsni unizd-psihologija-diplomski unizd-psihologija-zavrsni vef-diplomski vsig-diplomski vsig-zavrsni"],
  [400, null, "effectus-seminarski efos-doktorski"],
  [400, 400, "forenzika-diplomski unin-biomedicina-diplomski unin-biomedicina-zavrsni unin-drustveni-diplomski unin-drustveni-zavrsni unin-tehnicki-diplomski unin-tehnicki-zavrsni"],
  [500, null, "aspira-diplomski aspira-diplomski-en aspira-zavrsni aspira-zavrsni-en efst-specijalisticki"],
  [1000, 1000, "pravo-socijalne-djelatnosti-doktorski"],
];

export type AbstractMax = { readonly hr: number | null; readonly en: number | null };

/** The limits of one profile; null when the profile sets none (the editor's default range then holds). */
export function abstractMaxOf(profileId: string): AbstractMax | null {
  const row = GROUPS.find(([, , profiles]) => profiles.split(" ").includes(profileId));
  return row ? { hr: row[0], en: row[1] } : null;
}
