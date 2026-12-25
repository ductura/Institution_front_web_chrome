// Naš Studio razgovara s aplikacijom preko MessageChannel-a. Ovdje aplikaciju glumi skriveni iframe koji šalje isti studio-init kao StudioWorkspace.
import { autor, izvori, naslov, odlomci } from "./studio-pocetna.podaci.mjs";

export default async (page, { tema }) => {
  const init = {
    type: "studio-init", title: naslov, author: autor, version: 3, status: "ready", notes: {}, paper: "light", theme: tema,
    views: ["diff", "remarks", "receipt"], defence: { available: true, submitted: true, topics: [], rounds: [] },
    blocks: odlomci.map(o => ({ id: o.id, text: o.tekst })), sources: izvori,
  };
  await page.addInitScript(([init]) => {
    let lazni;
    Object.defineProperty(window, "parent", { configurable: true, get() {
      if (!lazni) {
        const f = document.createElement("iframe");
        f.hidden = true;
        document.documentElement.append(f);
        lazni = f.contentWindow;
        lazni.addEventListener("message", e => {
          if (e.data?.type !== "studio-ready" || !e.ports[0]) return;
          e.ports[0].onmessage = () => {};
          e.ports[0].postMessage(init);
        });
      }
      return lazni;
    } });
  }, [init]);
};