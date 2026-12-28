# Kako nova komponenta ulazi u postavke izgleda

Za uobičajene gumbe, poveznice, naslove i odjeljke koristi semantički HTML u glavnom sadržaju. Birač prati prikazane elemente i njihovu dostupnost dok je otvoren. Nemoj dodavati ručni brojač ni poseban poziv pri učitavanju podataka. Kontrole kojima korisnik nema pristup ne treba iscrtavati.

Ako se komponenta ponavlja ili mijenja redoslijed, dodijeli joj stalan ključ. U ključ nemoj spremati tekst, URL, ime osobe ili identifikator zapisa. U istom području koristi različite ključeve za različite namjene.

```tsx
<section data-appearance-block="course-progress">
  <h2>Napredak</h2>
  <div data-appearance-element="course-meter">…</div>
  <small data-appearance-field="course-description" data-appearance-label="Opis kolegija">
    {description}
  </small>
</section>
```

- `data-appearance-element` označava nestandardni vizualni element. Ključ počinje malim slovom, a može sadržavati mala latinična slova, brojke i crtice.
- `data-appearance-block` daje odjeljku stabilnu oznaku za raspored. Koristi mala latinična slova i crtice. Pomicanje je dostupno za susjedne blokove čiji raspored to dopušta. Za složene ploče i uredničke alate koristi njihove izričite grupe.
- `data-appearance-field` i `data-appearance-label` dodaju prekidač za neobvezan podatak. Ključ je kratak opis malim slovima s crticama. Oznaka je stalni naziv za korisnika. Isti ključ na više kartica znači da se podatak skriva zajedno. Obvezne upute, greške, naslove i gumbe nemoj označiti kao neobvezne.
- U editoru označi alate izvan teksta rada. Navigacija i sadržaj dokumenta ostaju izvan birača.

Za provjeru otvori Uredi element prije nego stignu podaci. Dodaj, zatim sakrij i ukloni komponentu. Provjeri popis i nakon ulazne animacije. Zatim umetni susjedni blok i provjeri da širina ostane na istom označenom odjeljku. Ponovi nakon promjene uloge i širine prozora.
