import { ActionCard, Button, EmptyState, ListRow, ListRows, PageFrame, PageState, SectionPanel, StateTag } from "@ductura/ui";
import type { ReactNode } from "react";

import type { CatalogState } from "./coverage";

type Entry = Record<CatalogState, () => ReactNode>;

// All names, courses and dates below are invented.
const none = () => undefined;

export const rowSectionActionEntries = {
  ListRow: {
    prazno: () => (
      <ListRows label="Predaje (prazno)">
        <ListRow name="Nema predaja" meta="Kad student preda rad, pojavit će se ovdje." />
      </ListRows>
    ),
    učitavanje: () => (
      <ListRows label="Predaje (učitavanje)">
        <ListRow name="Učitavam predaje…" meta="Popis će se pojaviti za trenutak." status={<StateTag state="pending" />} />
      </ListRows>
    ),
    greška: () => (
      <ListRows label="Predaje (greška)">
        <ListRow name="Esej o Marulu" meta="Hrvatski jezik, rok istekao" status={<StateTag state="late" />} action={<Button tone="secondary" onClick={none}>Otvori esej</Button>} />
      </ListRows>
    ),
    puno: () => (
      <ListRows label="Predaje (puno)">
        <ListRow name="Esej o Marulu" meta="Hrvatski jezik, predano 12. 12." status={<StateTag state="submitted" />} action={<Button tone="secondary" onClick={none}>Otvori esej</Button>} />
        <ListRow name="Seminar o ekologiji" meta="Biologija, rok 20. 12." status={<StateTag state="not_submitted" />} action={<Button tone="secondary" onClick={none}>Nastavi pisati</Button>} />
        <ListRow name="Bilješke s predavanja" meta="Povijest, nacrt" />
      </ListRows>
    ),
    onemogućeno: () => (
      <ListRows label="Predaje (samo za čitanje)">
        <ListRow name="Esej o Marulu" meta="Hrvatski jezik, zaključano" status={<StateTag state="submitted" />} action={<Button tone="secondary" disabled>Otvori esej</Button>} />
      </ListRows>
    ),
  } satisfies Entry,

  SectionPanel: {
    prazno: () => <SectionPanel title="Moji radovi (prazno)"><p>Još nemaš nijedan rad.</p></SectionPanel>,
    učitavanje: () => <SectionPanel title="Moji radovi (učitavanje)"><p role="status">Učitavam radove…</p></SectionPanel>,
    greška: () => <SectionPanel title="Moji radovi (greška)"><p role="alert">Radovi se nisu učitali. Pokušaj ponovno kasnije.</p></SectionPanel>,
    puno: () => (
      <SectionPanel title="Moji radovi (puno)">
        <ListRows label="Radovi">
          <ListRow name="Esej o Marulu" meta="Hrvatski jezik" />
          <ListRow name="Seminar o ekologiji" meta="Biologija" />
        </ListRows>
        <p>Dva rada, posljednja promjena jučer.</p>
      </SectionPanel>
    ),
    onemogućeno: () => <SectionPanel title="Moji radovi (samo za čitanje)"><p>Radovi su zaključani do kraja roka.</p></SectionPanel>,
  } satisfies Entry,

  ActionCard: {
    prazno: () => <ActionCard title="Novi rad (prazno)" primary={{ label: "Započni rad", onClick: none }}><p>Još nema sadržaja.</p></ActionCard>,
    učitavanje: () => <ActionCard title="Esej o Marulu (učitavanje)" primary={{ label: "Nastavi pisati", onClick: none }}><p role="status">Učitavam stanje rada…</p></ActionCard>,
    greška: () => (
      <ActionCard title="Esej o Marulu (greška)" primary={{ label: "Pokušaj ponovno", onClick: none }}>
        <p role="alert">Rad se nije spremio.</p>
      </ActionCard>
    ),
    puno: () => (
      <ActionCard
        title="Esej o Marulu (puno)"
        primary={{ label: "Nastavi pisati", onClick: none }}
        more={[
          { label: "Preimenuj", onSelect: none },
          { label: "Arhiviraj", onSelect: none },
          { label: "Obriši rad", onSelect: none, danger: true },
        ]}
      >
        <p>Hrvatski jezik, 1 240 riječi.</p>
      </ActionCard>
    ),
    onemogućeno: () => (
      <ActionCard title="Esej o Marulu (samo za čitanje)" primary={{ label: "Otvori rad", href: "#rad" }}>
        <p>Rad je predan i zaključan.</p>
      </ActionCard>
    ),
  } satisfies Entry,
  ListRows: {
    prazno: () => <ListRows label="Popis (prazno)"><ListRow name="Popis je prazan" meta="Ništa za prikaz." /></ListRows>,
    učitavanje: () => <ListRows label="Popis (učitavanje)"><ListRow name="Učitavam…" /></ListRows>,
    greška: () => <ListRows label="Popis (greška)"><ListRow name="Popis se nije učitao" meta="Pokušaj ponovno kasnije." /></ListRows>,
    puno: () => (
      <ListRows label="Popis (puno)">
        <ListRow name="Kolegij A" meta="Izmišljeni kolegij" />
        <ListRow name="Kolegij B" meta="Izmišljeni kolegij" />
      </ListRows>
    ),
    onemogućeno: () => <ListRows label="Popis (samo za čitanje)"><ListRow name="Kolegij A" meta="Zaključano" /></ListRows>,
  } satisfies Entry,

  // Wave 1 of the student pages: the frame with the centred title, the card rows and the three states.
  PageFrame: {
    prazno: () => <PageFrame title="Moji radovi" lede="Ovdje će se pojaviti radovi koje započneš." />,
    učitavanje: () => (
      <PageFrame title="Moji radovi" lede="Svi tvoji radovi na jednom mjestu.">
        <PageState kind="loading" label="Učitavam radove…" />
      </PageFrame>
    ),
    greška: () => (
      <PageFrame title="Upitnici" back={{ href: "#zadaci", label: "Natrag na zadatke" }}>
        <PageState kind="error" text="Upitnici se nisu učitali." retryLabel="Pokušaj ponovno" onRetry={none} />
      </PageFrame>
    ),
    puno: () => (
      <PageFrame title="Moji radovi" lede="Svi tvoji radovi na jednom mjestu.">
        <ListRows label="Radovi" look="card">
          <ListRow name="Esej o Marulu" meta="Izmišljeni kolegij, rok 20. 12." status={<StateTag state="not_submitted" />} />
          <ListRow name="Seminar o ekologiji" meta="Izmišljeni kolegij, predano 12. 12." status={<StateTag state="submitted" />} />
        </ListRows>
      </PageFrame>
    ),
    onemogućeno: () => (
      <PageFrame title="Dnevnik prakse" back={{ href: "#zadaci", label: "Natrag na zadatke" }}>
        <PageState kind="empty" text="Dnevnik je zaključan do početka prakse." />
      </PageFrame>
    ),
  } satisfies Entry,
  PageState: {
    prazno: () => <PageState kind="empty" text="Još nemaš nijedan rad." action={<Button tone="secondary" onClick={none}>Upiši kolegij</Button>} />,
    učitavanje: () => <PageState kind="loading" label="Učitavam…" />,
    greška: () => <PageState kind="error" text="Popis se nije učitao." retryLabel="Pokušaj ponovno" onRetry={none} />,
    puno: () => <PageState kind="loading" label="Učitavam…" lines={5} />,
    onemogućeno: () => <PageState kind="empty" text="Ovaj dio se otvara kad nastavnik objavi zadatak." />,
  } satisfies Entry,
  EmptyState: {
    prazno: () => <EmptyState text="Još nemaš nijedan rad." />,
    učitavanje: () => <EmptyState text="Radovi će se pojaviti čim ih nastavnik objavi." />,
    greška: () => <EmptyState text="Ovdje još nema napomena." />,
    puno: () => <EmptyState text="Još nemaš nijedan rad." action={<Button tone="secondary" onClick={none}>Upiši kolegij</Button>} />,
    onemogućeno: () => <EmptyState text="Ovaj dio se otvara kad nastavnik objavi zadatak." />,
  } satisfies Entry,
};
