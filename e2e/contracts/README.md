# Ugovori stvarnog servera i web klijenta

Sistemski CI nakon instalacije klijenta pokreće:

```sh
STOG_SERVER_DIR=/apsolutna/putanja/Institution_server pnpm --dir src/client exec vitest run --root ../.. --config src/client/vitest.config.ts e2e/contracts/canonical-server.test.ts
```

Provjera čita OpenAPI i kanonske vektore iz istog zasebnog checkouta servera koji potom koristi sistemski stog. Svaki webu poznat JSON odgovor 2xx prolazi kroz njegov stvarni `responseMatches`; popravljene rute prolaze i kroz `createApi` i pozivatelje sučelja. Prethodni odgovori i neispravni novi metapodaci imaju regresijske provjere. Nedostajući server, ruta ili vektori ruše provjeru.

Ovo provjerava kompatibilnost odgovora prije pokretanja stoga. Ne predstavlja dokaz izvršavanja serverske poslovne logike ni prolaska stvarnog pružatelja prijave. Testni prijevoz vraća isključivo izmišljene podatke iz ugovora; sistemski testovi zasebno izvršavaju HTTP rute i PostgreSQL.
