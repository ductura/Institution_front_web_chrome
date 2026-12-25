"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { readExchange } from "@/client/studio-exchange";
import type { TextAnchor } from "@/domain/collaboration";
import { BASE_PATH } from "../../../bases";
import { elementsById } from "../comments/along-text";
import type { N11Version } from "../n11/model";
import type { OutlineEntry } from "./outline-model";
import type { StudioSource } from "./studio-sources";
import { useReviewWheel, type ReviewWheel } from "./use-review-wheel";
import { studioIndex } from "./studio-index";
import { studioSync } from "./studio-sync";
import { asStudioView, type StudioView } from "./studio-views";
import StudioReplay from "./StudioReplay";
import { StudioRecorder } from "./StudioRecorder";
import { TeacherAudio } from "../../studio-audio/TeacherAudio";
import { TeacherPortfolio } from "../../student/portfolio/PortfolioReflections";
import { MentorPairs } from "./MentorPairs";
import { DefenceContext, useDefence } from "./StudioDefence";
import SentenceFocus, { type Sentence } from "./SentenceFocus";
import PeerReview from "../peer-review/OverviewPage";
import styles from "./studio-dialog.module.css";

type Clip = { nodeId: string; quote: string; note: string; audio: string };
type Exchange = { lane: "replay"; nodeId: string } | { lane: "mentors"; nodeId: string } | { lane: "portfolio" } | { lane: "audio"; initial?: Clip };
const inactive = () => false;

type Props = {
  assignmentId: string;
  workHref: string;
  replayParagraph: string;
  documentId: string;
  onComment: (id: string, quote: string, body: string, start?: number) => boolean;
  visible: boolean;
  wheelEnabled?: boolean;
  onWheel?: () => void;
  manuscript: RefObject<HTMLDivElement | null>;
  title?: string;
  /** Name of the student, only when the screen around the Studio shows it as well (never while grading is anonymous). */
  author?: string;
  version?: number;
  sources?: readonly StudioSource[];
  versions: readonly N11Version[];
  outline: readonly OutlineEntry[];
  selection?: TextAnchor | null;
  paper: string;
  onClose: () => void;
  onTools: () => void;
  /** The views this role has; the Studio home shows only these. */
  views?: readonly StudioView[];
  onView?: (view: StudioView) => void;
  /** Where the Studio opens; anything else is the home. */
  tool?: "home" | "live";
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
    replayParagraph: props.replayParagraph, views: props.views ?? [], tool: props.tool,
    selected: selection?.nodeId, quote: selection?.quote, offset: selection?.startHint,
    history: versions.filter((item) => item.kind === "submission").map((item) => ({
      version: item.revision, when: item.savedMinute ?? HIDDEN_TIME,
    })).reverse(),
    blocks,
    indexItems: studioIndex(props.manuscript.current, new Set(props.outline.map(h => h.id))),
  };
}

/** Keep the sandbox mounted across visits to the same review. It has no authenticated client. */
export default function StudioWorkspace(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [waitingForText, setWaitingForText] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const channel = useRef<MessagePort | null>(null);
  const saveTicket = useRef<number | undefined>(undefined);
  const [sync] = useState(() => studioSync(props.documentId, props.version, (status) => {
    // "saved" is emitted only after the synchronizer drains all pending writes.
    channel.current?.postMessage({ type: "studio-status", status, ticket: saveTicket.current });
  }));
  const copy = useRef<HTMLIFrameElement>(null);
  const [rehearsal, setRehearsal] = useState<{ input: unknown; running: boolean; preview?: boolean } | null>(null);
  const practice = useRef<unknown>(null);
  const [example, setExample] = useState<string | false>(false);
  const [recording, setRecording] = useState<{ port: MessagePort; ticket: number } | null>(null);
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const current = useContext(DefenceContext)?.current ?? inactive;
  const [peer, setPeer] = useState(false);
  const defence = useDefence(props.visible, channel, () => manuscriptBlocks(props));
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const sent = useRef(false);
  // Match a prepared response to the exact passage the teacher reviewed.
  // The anchor quote may cover only the first 100 characters.
  const reviewed = useRef<ReturnType<typeof manuscriptBlocks>>([]);
  const generation = useRef(0);
  const { visible, onClose, onTools, manuscript } = props;

  // A new work may publish its first paragraph while the teacher has a tool open.
  // Never replace a populated snapshot mid-review or remount private drafts.
  useEffect(() => {
    if (!waitingForText || !visible || !sent.current || props.version !== undefined ||
        !current() || !channel.current || !manuscript.current) return;
    const input = snapshot(props);
    if (!input.blocks.some(block => !block.level && block.text.trim())) return;
    reviewed.current = input.blocks;
    channel.current.postMessage({ ...input, type: "studio-first-text", sources: props.sources ?? [] });
    setWaitingForText(false);
  }, [waitingForText, visible, props, current, manuscript]);

  const wheel = useRef<ReviewWheel | null>(null);
  useReviewWheel(manuscript, !!props.wheelEnabled && !!props.onWheel, async (target, active) => {
    if (!current()) return;
    const saved = await sync.open();
    const settings = saved.notes as { continuity?: { teacher?: { circle?: boolean } } };
    if (!active() || !current() || saved.status === "expired" || settings.continuity?.teacher?.circle === false) return;
    const block = manuscriptBlocks(props).find(b => b.id === target.id && !b.level);
    if (!block?.text.startsWith(target.word, target.start)) return;
    wheel.current = target;
    props.onWheel?.();
  });

  function verify(nodeId: string, quote: string) {
    if (!current() || !props.manuscript.current || !quote.trim()) return false;
    const block = manuscriptBlocks(props).find(b => b.id === nodeId && !b.level);
    return !!block && (block.text.startsWith(quote) || block.text.trimStart().startsWith(quote));
  }

  const resumeFrom = useRef<string | null>(null);
  function resume() {
    resumeFrom.current = rehearsal?.preview ? "preview" : rehearsal ? "rehearsal" : exchange?.lane ?? (peer ? "peer" : example && example !== "home" ? "preview" : "example");
    setExchange(null);
    setExample(false);
    setRehearsal(null);
    setPeer(false);
  }

  // A hidden frame cannot take focus, so wait for the commit that shows it again.
  useLayoutEffect(() => {
    const from = resumeFrom.current;
    if (from === null || rehearsal || exchange || peer || example) return;
    resumeFrom.current = null;
    frame.current?.focus();
    channel.current?.postMessage({ type: "studio-resume", from });
  }, [rehearsal, exchange, peer, example]);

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
  // The app theme can change while Studio is open (e.g. "system" follows the OS).
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      channel.current?.postMessage({ type: "studio-theme", theme: root.dataset.theme });
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    if (!visible) {
      if (sent.current) channel.current?.postMessage({ type: "studio-hide" });
      sent.current = false;
      setWaitingForText(false);
      reviewed.current = [];
      practice.current = null;
      setExample(false);
      setRehearsal(null);
      setPeer(false);
      setRecording(null);
      setExchange(null);
      wheel.current = null;
      modal.removeAttribute("data-wheel");
      modal.close();
      return;
    }
    if (!mounted) setMounted(true);
    setSentence(null);
    // The wheel window is full screen. Taking that size before it opens spares the frame a resize that would close the wheel right after it is drawn.
    if (wheel.current) modal.setAttribute("data-wheel", "");
    if (!modal.open) modal.showModal();
    const init = () => {
      const target = channel.current;
      if (sent.current || !target) return;
      sent.current = true;
      const input = snapshot(props);
      const request = ++generation.current;
      void sync.open().then(saved => {
        if (request !== generation.current || target !== channel.current || !sent.current || !modal.open) return;
        if (wheel.current) modal.setAttribute("data-wheel", "");
        reviewed.current = input.blocks;
        target.postMessage({ ...input, ...saved, wheel: wheel.current, sources: props.sources ?? [], defence: defence.latest.current, author: props.author });
        setWaitingForText(props.version === undefined && !input.blocks.some(block => !block.level && block.text.trim()));
        frame.current?.focus();
      });
    };
    const handle = (event: MessageEvent) => {
      const message = event.data;
      if (message?.type === "studio-wheel-end") modal.removeAttribute("data-wheel");
      if (exchange) return;
      if (!peer && !example && !recording && !defence.dialog) {
        if (message?.type === "studio-rehearse" && !rehearsal && current()) {
          return setRehearsal({ input: message, running: false });
        }
        if (message?.type === "studio-replay" && current()) {
          const nodeId = typeof message.nodeId === "string" && message.nodeId.length <= 160 ? message.nodeId : "";
          return setExchange({ lane: "replay", nodeId });
        }
        if (message?.type === "studio-portfolio-summary" && Number.isSafeInteger(message.ticket)) {
          const port = channel.current;
          const generationAtStart = generation.current;
          const active = () => generation.current === generationAtStart && channel.current === port && modal.open && current();
          // Only a count of explicitly shared entries crosses into the Studio frame.
          void readExchange(props.documentId, "portfolio", active).then(result => {
            if (channel.current === port && generation.current === generationAtStart && modal.open) {
              port?.postMessage({ type: "studio-portfolio-summary", ticket: message.ticket,
                count: active() && result.kind === "ok" ? result.data.items.length : null });
            }
          });
          return;
        }
        if (message?.type === "studio-portfolio") return setExchange({ lane: "portfolio" });
        if (message?.type === "studio-mentors") {
          return setExchange({ lane: "mentors", nodeId: typeof message.nodeId === "string" ? message.nodeId : "" });
        }
        if (message?.type === "studio-audio") {
          const clip = message.initial;
          if (clip === undefined) return setExchange({ lane: "audio" });
          if (typeof clip?.nodeId !== "string" || typeof clip.quote !== "string" || typeof clip.note !== "string" ||
              typeof clip.audio !== "string" || clip.audio.length > 440000 || !verify(clip.nodeId, clip.quote)) {
            channel.current?.postMessage({ type: "studio-moved" });
            return;
          }
          return setExchange({ lane: "audio", initial: {
            nodeId: clip.nodeId, quote: clip.quote, note: clip.note, audio: clip.audio,
          } });
        }
      }
      if (message?.type === "studio-microphone" && Number.isSafeInteger(message.ticket) && channel.current) {
        if (!peer && !example && !recording && !defence.dialog) setRecording({ port: channel.current, ticket: message.ticket });
        return;
      }
      if (recording) return;
      if (message?.type === "studio-defence-preview" && !peer && !example) {
        defence.prepare(message);
      } else if (message?.type === "studio-save" && typeof message.state === "string") {
        saveTicket.current = Number.isSafeInteger(message.ticket) ? message.ticket : undefined;
        void sync.save(message.state);
      } else if (message?.type === "studio-retry") {
        void sync.retry();
      } else if (message?.type === "studio-comment") {
        const passage = reviewed.current.find(block => block.id === message.id && !block.level);
        if (props.selection && message.body) {
          channel.current?.postMessage({ type: "studio-busy" });
        } else if (message.body && (!passage || !manuscript.current ||
            elementsById(manuscript.current).get(passage.id)?.textContent !== passage.text)) {
          channel.current?.postMessage({ type: "studio-passage-changed" });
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
      else if (message?.type === "studio-example" && !peer) {
        const tool = typeof message.tool === "string" && /^[A-Za-z]{1,32}$/.test(message.tool) ? message.tool : "home";
        practice.current = tool !== "peer" && tool !== "home" && current() ? message.practice : null;
        setExample(tool);
      }
      else if (message?.type === "studio-tools") onTools();
      else if (message?.type === "studio-view") {
        // Only a view this role has, named exactly; the frame sends no address.
        const view = asStudioView(message.view);
        if (view && props.views?.includes(view)) { onClose(); props.onView?.(view); }
      }
      else if ((message?.type === "studio-jump" || message?.type === "studio-index-jump") &&
        typeof message.id === "string" && manuscript.current) {
        const block = message.type === "studio-index-jump"
          ? manuscript.current.querySelector<HTMLElement>(`[data-studio-item="${CSS.escape(message.id)}"]`)
          : elementsById(manuscript.current).get(message.id);
        onClose();
        if (message.type === "studio-jump" && block instanceof HTMLElement && Number.isSafeInteger(message.start) && Number.isSafeInteger(message.end)) {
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
      // Only the private review can request a rehearsal. Its sibling has
      // no access to the Studio command handler, even after changing roles.
      if (rehearsal?.running && copy.current && event.source === copy.current.contentWindow &&
          event.origin === "null" && event.data?.type === "rehearsal-ready" && event.ports[0]) {
        if (current()) {
          event.ports[0].postMessage(rehearsal.input);
          copy.current.focus();
        }
        event.ports[0].close();
        return;
      }
      if (copy.current && event.source === copy.current.contentWindow && event.data?.type === "rehearsal-close") {
        return resume();
      }
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== "null" ||
          event.data?.type !== "studio-ready" || !event.ports[0]) return;
      channel.current?.close();
      setRecording(null);
      channel.current = event.ports[0];
      channel.current.onmessage = handle;
      setFailed(false);
      sent.current = false;
      init();
    };
    if (channel.current) channel.current.onmessage = handle;
    window.addEventListener("message", receive);
    init();
    return () => { if (channel.current) channel.current.onmessage = null; window.removeEventListener("message", receive); };
  }, [attempt, props, rehearsal, exchange, current, recording, defence, peer, example, visible, mounted, manuscript, onClose, onTools, sync]);

  // Polling the work can rebind the message handler. Give each frame its
  // own deadline independent of the manuscript and other parent updates.
  useEffect(() => {
    if (!visible || !mounted || channel.current) return;
    const timer = setTimeout(() => { if (!channel.current) setFailed(true); }, 10000);
    return () => clearTimeout(timer);
  }, [attempt, mounted, visible]);

  return <>
    {sentence && !visible && <SentenceFocus sentence={sentence} clear={setSentence} />}
    <dialog ref={dialog} className={styles.workspace} aria-label="Studio" onCancel={(event) => {
      if (event.target !== event.currentTarget) return;
      if (!rehearsal && !example && !peer && !exchange) return onClose();
      event.preventDefault();
      resume();
    }}>
    {visible && recording && <StudioRecorder close={clip => {
      if (recording.port === channel.current) {
        recording.port.postMessage({ type: "studio-microphone-result", ticket: recording.ticket, clip });
        frame.current?.focus();
      }
      setRecording(null);
    }} />}
    {visible && defence.dialog}
    {visible && exchange?.lane === "replay" && <StudioReplay workHref={props.workHref} revision={props.version}
      initial={exchange.nodeId} blocks={manuscriptBlocks(props)} back={resume} />}
    {visible && exchange?.lane === "audio" && <TeacherAudio documentId={props.documentId}
      initial={exchange.initial} verify={verify} current={current} onClose={resume} />}
    {visible && exchange?.lane === "portfolio" && <TeacherPortfolio documentId={props.documentId}
      title={props.title ?? "Rad"} current={current} onClose={resume} />}
    {visible && exchange?.lane === "mentors" && <MentorPairs documentId={props.documentId}
      title={props.title ?? "Rad"} blocks={manuscriptBlocks(props)} initial={exchange.nodeId}
      current={current} verify={verify} onClose={resume}
      onComment={(id, quote, text) => !props.selection && props.onComment(id, quote, text)} />}
    {peer && <PeerReview key={props.assignmentId} assignmentId={props.assignmentId} studio={{ title: props.title, back: resume }} />}
    {visible && rehearsal && (rehearsal.running
      ? <iframe ref={copy} title="Vježba na kopiji predaje" referrerPolicy="no-referrer"
          sandbox="allow-scripts" src={BASE_PATH + "/studio60/review.html?rehearsal"} />
      : <section className={styles.sample} data-practice aria-label="Vježba na kopiji predaje">
          <h2>Vježba na kopiji predaje</h2>
          <p>Vježba koristi tekst ove predaje bez privatnih bilježaka. Javni zapisi i odgovori studenta samo su dio vježbe.</p>
          <p>Ništa se ne šalje ni trajno sprema. Zatvaranjem vježbe gubiš izmjene i vraćaš se u pregled predaje.</p>
          <div><button autoFocus onClick={() => setRehearsal({ ...rehearsal, running: true })}>Pokreni vježbu</button>
            <button onClick={resume}>Odustani</button></div>
        </section>)}
    {example && <section className={styles.sample} data-practice aria-label="Vježba na oglednom radu">
      {!!practice.current && <>
        <h2>Vježba na kopiji ovog rada</h2>
        <p>Isprobaj ovaj alat bez privatnih bilježaka, spremanja ili slanja.</p>
        <div><button onClick={() => {
          if (!current()) return;
          setRehearsal({ input: practice.current, running: true, preview: true });
          setExample(false);
        }}>Isprobaj kao student na kopiji ovog rada</button></div>
      </>}
      <h2>Vježba na oglednom radu</h2>
      <p>U novoj kartici možeš isprobati obje uloge. Tekst otvorenog rada i privatne bilješke ostaju ovdje.</p>
      <p>Koristi samo ogledne podatke. Promjene u vježbi mogu ostati u ovom pregledniku.</p>
      {example === "slides" && <p>Za prvi privatni slajd vrati se u Studio i u izborniku „Nastavnik” odaberi „Sastavi slajd”.</p>}
      {example !== "home" && <a href={BASE_PATH + "/studio60/index.html?studio=" + example + "&preview=student"}
        target="_blank" rel="noopener noreferrer">{example === "peer" ? "Isprobaj kao recenzent" : "Isprobaj kao student"} ↗</a>}
      {example !== "home" && <a href={BASE_PATH + "/studio60/index.html?studio=" + example}
        target="_blank" rel="noopener noreferrer">Isprobaj isti alat kao nastavnik ↗</a>}
      <a href={BASE_PATH + "/studio60/index.html?studio=home"} target="_blank" rel="noopener noreferrer">Otvori svih 60 radnji ↗</a>
      <a href={BASE_PATH + "/studio60/index.html"} target="_blank" rel="noopener noreferrer">Otvori mentorski pregled ↗</a>
      <a href={BASE_PATH + "/studio60/draft.html"} target="_blank" rel="noopener noreferrer">Otvori nacrt za pisanje ↗</a>
      <div><button onClick={resume} autoFocus>Natrag u Studio</button>
        <button onClick={onClose}>Na rad</button></div>
    </section>}
    {failed && <div role="alert">Studio se nije učitao. <button onClick={() => {
        if (channel.current) return;
        setFailed(false);
        setAttempt(value => value + 1);
      }}>Pokušaj ponovno</button> <button onClick={onTools}>Alati aplikacije</button>
      <button onClick={onClose}>Na rad</button></div>}
    {mounted && <iframe key={attempt} hidden={!!rehearsal || !!exchange || peer || !!example || failed} ref={frame} title="Ductura Studio" referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-downloads"
      src={BASE_PATH + "/studio60/studio.html?tema=" + (document.documentElement.dataset.theme === "light" ? "light" : "dark")} />}
    </dialog>
  </>;
}
