export const momentMessages = {
  title: "Prije i poslije ovog trenutka",
  current: "Odabrani trenutak",
  widen: "Prikaži više prije i poslije",
  narrow: "Prikaži manje prije i poslije",
  start: "Početak zapisa",
  end: "Kraj zapisa",
  gap: (after: number) => (after < 1 ? "Praznina u zapisu prije prve promjene" : `Praznina u zapisu nakon promjene ${after}`),
};
