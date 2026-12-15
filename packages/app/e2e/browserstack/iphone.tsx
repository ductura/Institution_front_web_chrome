// Device-only host. Real editor, panel layout, keyboard actions and citation dialog.
// One synthetic work in memory. No account, journal, network or saving.
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@/components/editor/layout-prefs/browser/provider";
import { createEditorExtensionsV4 } from "@/editor/schema";
import { CiteDialog } from "../../src/host/editor/sources-mention/CiteDialog";
import { requestCiteAtCaret } from "@/components/editor/triggers/TriggerPopover";
import { EditorPanelLayout } from "@/components/editor/layout-prefs/EditorPanelLayout";
import { DeviceEditor } from "@/components/editor/layout-prefs/browser/provider";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";

const id = "726663aa-bf43-472c-8477-23e4e6d206a5";
const title = "Izmišljeni vrtovi";
const sources = [{ id, label: "Vrtlar (2022)", title, search: "Vrtlar" }];
function Work() {
  const editor = useEditor({
    extensions: createEditorExtensionsV4(""),
    content: { type: "doc", attrs: { sources: [{ id, title, type: "book", year: 2022,
      authors: [{ name: "Vrtlar, Iva", family: "Vrtlar", given: "Iva" }] }] },
      content: [{ type: "paragraph", content: [{ type: "text", text: "Pokusni odlomak." }] }] },
  });
  if (!editor) return null;
  return <DeviceEditor.Provider value={editor}>
    <EditorPanelLayout header={<span>Piši</span>} toolsInHeader leftSections={{ workTitle: title }}
      tools={<div data-student-tools=""><button type="button" data-tool="cite"
        onMouseDown={event => event.preventDefault()} onClick={() => requestCiteAtCaret(editor)}>Navod</button></div>}
      status={null} title={title}>
      <EditorContent className="editor-surface" editor={editor} />
    </EditorPanelLayout>
    <CiteDialog editor={editor} sources={sources} recent={[]} writable onInserted={() => {}} onNewSource={() => {}} />
  </DeviceEditor.Provider>;
}
createRoot(document.getElementById("app")!).render(<Work />);
