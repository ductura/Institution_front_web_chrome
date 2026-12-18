# Produkcija: sučelje na Renderu iza Cloudflarea (POGON-CLOUDFLARE-WEB)

Ovo je popis koraka za Daniela. Odluka je iz 18. 12. 2026 (`ductura/.github` `docs/analize/2026-12-18/odluke-1812.md`): produkcija je sva na Renderu u Frankfurtu, a ispred API-ja i produkcijskog sučelja stoji Cloudflare proxy. Ovaj repo ništa ne deploya i ne mijenja Cloudflare. Račune, DNS i klikove u Cloudflareu i Renderu radi Daniel (`D:\Ductura\CLAUDE.md` §6). Staging je opisan u [STAGING.md](STAGING.md).

## 1. Što je sučelje

Sučelje nije statična stranica. To je Next.js poslužitelj (`next start`) s:

- `basePath` `/aplikacija` (`packages/app/next.config.ts`);
- middlewareom (`src/middleware.ts`) koji za **svaki zahtjev stranice** daje novi nonce i `Content-Security-Policy`;
- zaglavljima iz `headers()` u `packages/app/next.config.ts` (`SECURITY_HEADERS`: HSTS, `X-Frame-Options`, `nosniff`, COOP, `Permissions-Policy`);
- preusmjeravanjima starih adresa (308) i prepisivanjem `/api/v1/*` na `INSTITUTION_SERVER_URL`, koji se čita pri buildu (`src/rewrites.ts`).

Zato na Renderu ide **Web Service** (Node), a ne Static Site. Datoteka `public/_headers` ovdje ne bi ništa značila: Next bi je poslužio kao običnu datoteku.

| Postavka (Render Web Service) | Vrijednost |
|---|---|
| Regija | Frankfurt (EU Central) |
| Root | `packages/app` |
| Build Command | `pnpm install --frozen-lockfile && pnpm --dir ../../src/client install --ignore-workspace --frozen-lockfile --ignore-scripts && pnpm exec next build` |
| Start Command | `pnpm exec next start -p $PORT` |
| Health check | `/aplikacija` (200) |
| `VERCEL` | **ne postavljati**: bez njega nema samostalnog načina (vidi §4) |
| `INSTITUTION_SERVER_URL` | produkcijski API, bez završne kose crte; čita se **pri buildu**, pa izmjena traži novi build |
| `OIDC_ISSUER`, `NEXT_PUBLIC_*` | kao u [STAGING.md](STAGING.md) §3, s produkcijskim vrijednostima |

## 2. Cloudflare: DNS i TLS

1. Zapis produkcijskog sučelja (CNAME na `<servis>.onrender.com`) ide **Proxied** (narančasti oblak). Render za vlastitu domenu traži da se domena potvrdi u Renderu; potvrdi je prije uključivanja proxyja, ili prema Renderovim uputama za Cloudflare.
2. SSL/TLS način: **Full (strict)**. Render ima valjan certifikat, pa Flexible ili Full bez provjere ne treba.
3. **Always Use HTTPS**: uključeno.
4. **HSTS u Cloudflareu: isključen.** HSTS već šalje aplikacija (`max-age=63072000; includeSubDomains`). Dva izvora s različitim vrijednostima zbunjuju, a jedan izvor u kodu je pod testom (`packages/app/src/next-config.test.ts`).
5. **Staging na Vercelu ostaje DNS only** (sivi oblak). Vercel ne preporučuje proxy ispred sebe: njegov edge onda ne vidi stvarnog klijenta, a izdavanje certifikata i zaštita se sudaraju.

## 3. Cloudflare: predmemorija

Next sam označava predmemoriju:

- `/aplikacija/_next/static/*` ima hashirana imena i šalje `Cache-Control: public, max-age=31536000, immutable`;
- stranice su dinamične (novi nonce po zahtjevu) i ne smiju se dijeliti među korisnicima.

Pravila (Caching → Cache Rules), redom:

| # | Ako | Onda |
|---|---|---|
| 1 | URI path počinje s `/aplikacija/_next/static/` | Eligible for cache, Edge TTL: poštuj zaglavlje izvora (Use cache-control header if present) |
| 2 | URI path počinje s `/api/` | Bypass cache |
| 3 | sve ostalo pod `/aplikacija` | Bypass cache |

**Nikad** „Cache Everything” na stranicama: korisnik bi dobio tuđu stranicu i tuđi nonce, a CSP bi blokirao skripte.

## 4. Cloudflare: što mora ostati isključeno

Middleware pušta samo skripte s nonceom iz istog odgovora. Sve što Cloudflare ubacuje u HTML CSP blokira, ili strana prestane raditi. Za zonu (ili barem za `/aplikacija*`) mora biti isključeno:

- **Rocket Loader**: prepisuje `<script>` oznake, pa nonce i redoslijed hidracije propadnu;
- **Email Address Obfuscation** (Scrape Shield): ubacuje skriptu bez noncea;
- **Automatic Platform Optimization** i **Zaraz**: ubacuju skripte;
- **Web Analytics (RUM) automatsko umetanje beacona**: skripta s `static.cloudflareinsights.com` nije u CSP-u;
- **JavaScript izazovi i Bot Fight Mode** na `/aplikacija*` i `/api/*`: izazov je stranica sa skriptom izvan CSP-a, a dohvati iz aplikacije (`fetch`) ga ne mogu riješiti. Za zaštitu koristi WAF pravila i rate limiting (prijava i auth rute su u POGON-CLOUDFLARE-PROXY-SRV), a ne izazove na stranicama aplikacije.

Auto Minify je Cloudflare ugasio. Ako postoji, neka ostane isključen, jer bi mijenjao datoteke iza hashiranih imena.

## 5. Adresa klijenta

`src/client/edge-ip.ts` potpisuje stvarnu adresu klijenta za SRV (zajedno s `DUCTURA_EDGE_IP_KEY`). Odakle je uzima:

- na Vercelu (`VERCEL=1`) samo iz `x-vercel-forwarded-for`;
- na Renderu iza Cloudflarea iz `CF-Connecting-IP`, ali **samo** kad je `DUCTURA_ORIGIN_ONLY_CLOUDFLARE=1` (točno `1`; zadano isključeno, WEB-IP-CLOUDFLARE);
- inače nigdje, i SRV-u se adresa ne šalje.

`DUCTURA_ORIGIN_ONLY_CLOUDFLARE=1` postavi tek kad je Render servis dostupan **isključivo** preko Cloudflarea (npr. Cloudflare Tunnel ili vatrozid koji pušta samo Cloudflare adrese). Dok se `<servis>.onrender.com` može otvoriti izravno, klijent može sam napisati `CF-Connecting-IP`, pa prekidač ostaje isključen.

## 6. Provjera nakon prebacivanja

```sh
# stranica: CSP s nonceom, HSTS jednom, bez cachea na rubu
curl -sI https://<produkcija>/aplikacija | grep -iE 'content-security-policy|strict-transport-security|cf-cache-status|cache-control'
# hashirana datoteka (ime prepiši iz HTML-a): cf-cache-status HIT pri drugom pozivu, immutable
curl -sI https://<produkcija>/aplikacija/_next/static/<datoteka> | grep -iE 'cf-cache-status|cache-control'
```

Očekivano:

- stranica ima `cf-cache-status: DYNAMIC` ili `BYPASS` i **jedan** `strict-transport-security`;
- statična datoteka ima `immutable` i `HIT` pri drugom pozivu;
- u konzoli preglednika na `/aplikacija` nema CSP grešaka.
