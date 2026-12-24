import { useState } from "react";
import { pinReplay, replayEntry, replayLink } from "../../shared/replay-entry/entry";
import { Icon } from "./StudioIcons";
import styles from "./studio-dialog.module.css";

type Block = { id: string; text: string; level?: number | undefined };

export function studioReturn(search: string, workHref: string): string | null {
  const params = new URLSearchParams(search);
  if (params.getAll("studio").length !== 1 || params.get("studio") !== "1") return null;
  const target = replayEntry(search, workHref, "teacher").target;
  return target?.kind === "paragraph" ? target.id : "";
}

/** The iframe cannot supply a URL or inject a quote into the reader.
 * Use only distinct, non-empty paragraphs drawn by this work. */
export function replayOptions(workHref: string, blocks: readonly Block[], revision?: number) {
  const full = pinReplay(replayLink(workHref + "/reprodukcija", "studio"), revision);
  const seen = new Set<string>();
  const paragraphs = blocks.flatMap(block => {
    if (!block.id || block.level || !block.text.trim() || seen.has(block.id)) return [];
    seen.add(block.id);
    const href = pinReplay(replayLink(workHref + "/reprodukcija", "studio", { kind: "paragraph", id: block.id }), revision);
    if (href === full) return [];
    const text = block.text.trim().replace(/\s+/gu, " ");
    return [{ id: block.id, href, excerpt: text.length > 78 ? text.slice(0, 77) + "…" : text }];
  });
  return { full, paragraphs };
}

export default function StudioReplay({ workHref, blocks, initial, back, revision }: {
  revision?: number | undefined; workHref: string; blocks: readonly Block[]; initial: string; back: () => void;
}) {
  const { full, paragraphs } = replayOptions(workHref, blocks, revision);
  const [id, setId] = useState(initial);
  const selected = paragraphs.find(row => row.id === id);
  return <section className={styles.sample} data-studio-replay="" aria-label="Reprodukcija">
    <header><h2>Reprodukcija</h2>
      <button autoFocus type="button" onClick={back} aria-label="Natrag u Studio"><Icon name="close" /></button>
    </header>
    <p>Odaberi cijeli rad ili pogledaj nastanak jednog odlomka u zapisu pisanja.</p>
    <a href={full}><Icon name="play" />Reproduciraj cijeli rad</a>
    {paragraphs.length > 0 && <label>Odlomak
      <select value={selected?.id ?? ""} onChange={event => setId(event.currentTarget.value)}>
        <option value="">Odaberi odlomak</option>
        {paragraphs.map((row, i) => <option key={row.id} value={row.id}>{i + 1}. {row.excerpt}</option>)}
      </select>
    </label>}
    {selected && <a href={selected.href}><Icon name="play" />Reproduciraj odlomak</a>}
    {id && !selected && <p role="status">Ovaj odlomak više nije dostupan.</p>}
  </section>;
}
