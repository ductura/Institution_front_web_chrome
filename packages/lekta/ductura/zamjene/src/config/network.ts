/**
 * Ductura zamjena za Lektin `src/config/network.ts` (DAN-1657). Isti javni ulaz (`setNetworkTransport`,
 * `getNetworkTransport`, iste vrste i tipovi), a jedina razlika je zadano stanje: kad prijenos za vrstu nije
 * postavljen, mreza je ISKLJUCENA (null), a ne preglednikov zadani mrezni poziv kao u Lekti. Tako u paketu
 * nema izravnog mreznog poziva (cuvar no-direct-api u src/client), a svaki zahtjev ide samo kroz
 * prijenos koji Ductura postavi u `ductura/adapteri.ts` (Ductura API sloj). Dok Lekta ne ponudi zadano
 * zatvoreno stanje za ugradbene potrosace (DAN-1660), ova datoteka ostaje zamjena.
 */

/** Mjesta u Lekti koja salju mrezni zahtjev, svako sa svojim prijenosom. */
export type NetworkTransportKind = 'crossref-existence' | 'crossref-enrichment' | 'domestic-corpus' | 'tool-analytics';

/** Prijenos u obliku preglednikova mreznog poziva; pozivatelj cita samo ono sto mu treba (ok, status, json). */
export type NetworkTransport = (url: string, init?: RequestInit) => Promise<Response>;

const overrides = new Map<NetworkTransportKind, NetworkTransport | 'disabled'>();

/** Postavi prijenos za vrstu; `'disabled'` i `null` iskljucuju mrezu za tu vrstu. */
export function setNetworkTransport(kind: NetworkTransportKind, transport: NetworkTransport | 'disabled' | null): void {
  if (transport === null) overrides.delete(kind);
  else overrides.set(kind, transport);
}

/** Postavljeni prijenos za vrstu ili null kad nije postavljen ili je mreza iskljucena. */
export function getNetworkTransport(kind: NetworkTransportKind): NetworkTransport | null {
  const override = overrides.get(kind);
  return override && override !== 'disabled' ? override : null;
}
