"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { TextAnchor } from "@/domain/collaboration";
import { BASE_PATH } from "../../../bases";
import { elementsById } from "../comments/along-text";
import type { N11Version } from "../n11/model";
import type { OutlineEntry } from "./outline-model";
import type { StudioSource } from "./studio-sources";
import { studioSync } from "./studio-sync";
import { useDefence } from "./StudioDefence";
import SentenceFocus, { type Sentence } from "./SentenceFocus";
import PeerReview from "../peer-review/OverviewPage";
import styles from "./studio-dialog.module.css";

type Props = {
  assignmentId: string;
  documentId: string;
  onComment: (id: string, quote: string, body: string, start?: number) => boolean;
  visible: boolean;
  manuscript: RefObject<HTMLDivElement | null>;
  title?: string;
  version?: number;
  sources?: readonly StudioSource[];
  versions: readonly N11Version[];
  outline: readonly OutlineEntry[];
  selection?: TextAnchor | null;
  paper: string;
  onClose: () => void;
  onTools: () => void;
};

function manuscriptBlocks({ manuscript, outline }: Props) {
  const headings = new Map(outline.map((heading) => [heading.id, heading.level]));
  return manuscript.current ? Array.from(elementsById(manuscript.current), ([id, element]) => ({
    id, text: element.textContent ?? "", level: headings.get(id),
  })) : [];
}

function snapshot(props: Props) {
  const { title, version, selection, versions, paper } = props;
  const blocks = manuscriptBlocks(props);
  return {
    type: "studio-init", title, version, paper, theme: document.documentElement.dataset.theme,
    selected: selection?.nodeId, quote: selection?.quote, offset: selection?.startHint,
    history: versions.filter((item) => item.kind === "submission").map((item) => ({
      version: item.revision, when: item.savedMinute,
    })).reverse(),
    blocks,
  };
}

/** Keep the sandbox mounted across visits to the same review. It has no authenticated client. */
export default function StudioWorkspace(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);
  const channel = useRef<MessagePort | null>(null);
  const [sync] = useState(() => studioSync(props.documentId, props.version, (status) => {
    channel.current?.postMessage({ type: "studio-status", status });
  }));
  const [example, setExample] = useState(false);
  const [peer, setPeer] = useState(false);
  const defence = useDefence(props.visible, channel, () => manuscriptBlocks(props));
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const sent = useRef(false);
  const generation = useRef(0);
  const { visible, onClose, onTools, manuscript } = props;

  function resume() {
    setExample(false);
    setPeer(false);
    requestAnimationFrame(() => {
      frame.current?.focus();
      channel.current?.postMessage({ type: "studio-resume", from: peer ? "peer" : "example" });
    });
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (sync.dirty()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("beforeunload", warn);
    };
  }, [sync]);
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    if (!visible) {
      if (sent.current) channel.current?.postMessage({ type: "studio-hide" });
      sent.current = false;
      setExample(false);
      setPeer(false);
      modal.close();
      return;
    }
    if (!mounted) setMounted(true);
    setSentence(null);
    if (!modal.open) modal.showModal();
    const init = () => {
      const target = channel.current;
      if (sent.current || !target) return;
      sent.current = true;
      const input = snapshot(props);
      const request = ++generation.current;
      void sync.open().then(saved => {
        if (request !== generation.current || target !== channel.current || !sent.current || !modal.open) return;
        target.postMessage({ ...input, ...saved, sources: props.sources ?? [], defence: defence.latest.current });
        frame.current?.focus();
      });
    };
    const handle = (event: MessageEvent) => {
      const message = event.data;
      if (message?.type === "studio-defence-preview" && !peer && !example) {
        defence.prepare(message);
      } else if (message?.type === "studio-save" && typeof message.state === "string") {
        void sync.save(message.state);
      } else if (message?.type === "studio-retry") {
        void sync.retry();
      } else if (message?.type === "studio-comment") {
        if (props.selection && message.body) {
          channel.current?.postMessage({ type: "studio-busy" });
        } else if (typeof message.id !== "string" || typeof message.quote !== "string" ||
            (message.start !== undefined && !Number.isSafeInteger(message.start)) ||
            typeof message.body !== "string" || message.body.length > 2000 ||
            !props.onComment(message.id, message.quote, message.body, message.start)) {
          channel.current?.postMessage({ type: "studio-moved" });
        } else {
          modal.close();
        }
      } else if (message?.type === "studio-close") onClose();
      // The frame requests only the view. Assignment, identities and writes stay in the app.
      else if (message?.type === "studio-peer" && !example) setPeer(true);
      else if (message?.type === "studio-example" && !peer) setExample(true);
      else if (message?.type === "studio-tools") onTools();
      else if (message?.type === "studio-jump" && typeof message.id === "string" && manuscript.current) {
        const block = elementsById(manuscript.current).get(message.id);
        onClose();
        if (block instanceof HTMLElement && Number.isSafeInteger(message.start) && Number.isSafeInteger(message.end)) {
          setSentence({ block, text: block.textContent ?? "", start: message.start, end: message.end });
        }
        if (block instanceof HTMLElement) requestAnimationFrame(() => {
          if (!block.isConnected) return;
          if (!block.hasAttribute("tabindex")) block.tabIndex = -1;
          block.scrollIntoView({ block: "center" });
          block.focus({ preventScroll: true });
        });
      }
    };
    // Transfer no text to a WindowProxy. Only the original document holds the paired port.
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== "null" ||
          event.data?.type !== "studio-ready" || !event.ports[0]) return;
      channel.current?.close();
      channel.current = event.ports[0];
      channel.current.onmessage = handle;
      setFailed(false);
      sent.current = false;
      init();
    };
    if (channel.current) channel.current.onmessage = handle;
    window.addEventListener("message", receive);
    init();
    const timer = setTimeout(() => { if (!channel.current) setFailed(true); }, 10000);
    return () => { if (channel.current) channel.current.onmessage = null; window.removeEventListener("message", receive); clearTimeout(timer); };
  }, [props, defence, peer, example, visible, mounted, manuscript, onClose, onTools, sync]);

  return <>
    {sentence && !visible && <SentenceFocus sentence={sentence} clear={setSentence} />}
    <dialog ref={dialog} className={styles.workspace} aria-label="Studio" onCancel={(event) => {
      if (event.target !== event.currentTarget) return;
      if (!example && !peer) return onClose();
      event.preventDefault();
      resume();
    }}>
    {visible && defence.dialog}
    {peer && <PeerReview key={props.assignmentId} assignmentId={props.assignmentId} studio={{ title: props.title, back: resume }} />}
    {example && <section className={styles.sample}>
      <h2>Ogledni rad</h2>
      <p>U novoj kartici možeš isprobati obje uloge. Tekst otvorene predaje i bilješke neće se prenijeti.</p>
      <a href={BASE_PATH + "/studio60/index.html"} target="_blank" rel="noopener noreferrer">Otvori mentorski pregled ↗</a>
      <a href={BASE_PATH + "/studio60/draft.html"} target="_blank" rel="noopener noreferrer">Otvori nacrt za pisanje ↗</a>
      <div><button onClick={resume} autoFocus>Natrag u Studio</button>
        <button onClick={onClose}>Na rad</button></div>
    </section>}
    {failed && <div role="alert">Studio se nije učitao. <button onClick={onTools}>Alati aplikacije</button>
      <button onClick={onClose}>Na rad</button></div>}
    {mounted && <iframe hidden={peer || example || failed} ref={frame} title="Ductura Studio" referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-downloads"
      src={BASE_PATH + "/studio60/review.html"} />}
    </dialog>
  </>;
}
