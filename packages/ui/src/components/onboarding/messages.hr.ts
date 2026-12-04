type Step = [title: string, description: string];

export const onboardingHr = {
  help: "Pomoć",
  title: "Prvi koraci",
  duration: "Oko 2 minute",
  progress: "Korak {step} od {total}",
  previous: "Natrag",
  next: "Dalje",
  skip: "Preskoči vodič",
  finish: "Završi vodič",
  notice: "Prvi koraci su u izborniku Prikaz, ako ih želite pogledati.",
  show: "Pokaži vodič",
  // Prototype features.js ONB.
  steps: [
    ["Navod s @", "Upišite @ i početak prezimena autora. Ductura ponudi izvore iz literature, a Enter umeće navod."],
    ["Naredbe s /", "Upišite / za tablicu, sliku, fusnotu, frazu ili oznaku Za provjeru na mjestu kojem ćete se vratiti."],
    ["Pomoć u tekstu", "U izborniku Prikaz birate koliko Vam Ductura pomaže u tekstu, tamni ili bijeli list i stil citiranja."],
  ] satisfies [Step, ...Step[]],
};
