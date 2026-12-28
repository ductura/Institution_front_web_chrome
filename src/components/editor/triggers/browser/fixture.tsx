import { Button } from "@ductura/ui";
import "@ductura/ui/tokens.css";
import { EditorContent, useEditor } from "@tiptap/react";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { createEditorExtensions } from "../../../../../packages/editor-core/src/editor/schema";
import { EditorHelpDialogs, useEditorHelp, type EditorHelpView } from "../../help/EditorHelp";
import { EditorHelpMenu } from "../../help/EditorHelpMenu";
import { EditorNotices, type EditorNotice } from "../../help/EditorNotices";
import { TriggerPopover } from "../TriggerPopover";

const sources = [{ id: "demo", label: "Čavlović (2026)", title: "Ogledna literatura", search: "Čavlović", notes: [{ id: "str", page: "14", text: "Ogledna bilješka" }] }];

// The work resolves its journal scope before mounting help. Only the tour test supplies one.
const scope = new URLSearchParams(window.location.search).get("scope");

function Fixture() {
  const help = useEditorHelp();
  const [view, setView] = useState<EditorHelpView | null>(null);
  const [showOutline, setShowOutline] = useState(true);
  const [saved, setSaved] = useState(false);
  const editor = useEditor({ extensions: createEditorExtensions(""), editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Tekst rada" } } });
  return <main style={{ margin: 16 }}><h1>Ogledni rad</h1>
    <Button onClick={() => setSaved(true)}>Spremi</Button>
    <EditorHelpMenu scope={scope} editor={editor} onSelect={setView} />
    {saved && <p>Ogledni rad je spremljen.</p>}
    <EditorHelpDialogs view={view} onClose={() => setView(null)} help={help}
      notice={{ course: "Ogledni kolegij", title: "Ogledni rad", due: "1. prosinca", length: { min: 10, max: 20 }, instructions: <p>Ogledna uputa.</p> }} />
    <Button onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.setEditable(!editor.isEditable)}>Promijeni uređivanje</Button>
    <EditorNotices notices={[
      { kind: "offline", savingLocally: false },
      ...(showOutline ? [{ kind: "outline", resume: () => setShowOutline(false) } satisfies EditorNotice] : []),
    ]} />
    <section className="sheet" data-sheet-theme="light" aria-label="List rada">
      <EditorContent editor={editor} />
      <TriggerPopover editor={editor} sources={sources} actions={{ cite: (_id, page) => editor?.commands.insertContent(page ? `(Čavlović, 2026, ${page})` : "(Čavlović, 2026)"),
        addSource: () => setView("firstSentence") }} />
    </section>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
