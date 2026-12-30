export const momentMessages = {
  title: "Prije i poslije ovog trenutka",
  scope: "Jedan događaj može obuhvatiti više promjena. Sam po sebi nije dovoljan za ocjenu rada.",
  reported: (steps: number[]) => steps.length === 1
    ? `Preglednik je prijavio da dio koraka prije promjene ${steps[0]} nije zaprimljen.`
    : `Preglednik je na više mjesta prijavio da dio koraka nije zaprimljen, prvi put u ovom prikazu prije promjene ${steps[0]}.`,
  interrupted: "Promjene s druge strane prekida daju širi kontekst. Ne vidi se što se dogodilo između.",
  reportedHere: "Prijava se odnosi na korake prije odabranog događaja.",
  noContinuation: "U ovom prikazu nije potvrđen sljedeći zaseban događaj bez prekida u zapisu.",
  current: "Odabrani trenutak",
  widen: "Prikaži više prije i poslije",
  narrow: "Prikaži manje prije i poslije",
  start: "Početak zapisa",
  end: "Kraj zapisa",
  gap: (after: number) => (after < 1 ? "Praznina u zapisu prije prve promjene" : `Praznina u zapisu nakon promjene ${after}`),
};
