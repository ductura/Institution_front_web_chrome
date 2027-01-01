// Device-only host. Real editor, panel layout, keyboard actions and citation dialog.
// One synthetic work in memory. No account, journal, network or saving.
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@/components/editor/layout-prefs/browser/provider";
import { createEditorExtensionsV4 } from "@/editor/schema";
import { EDITOR_LOOK_ATTRIBUTE } from "../../src/host/editor/shell/shell-model";
import { CiteDialog } from "../../src/host/editor/sources-mention/CiteDialog";
import { requestCiteAtCaret } from "@/components/editor/triggers/TriggerPopover";
import { EditorPanelLayout } from "@/components/editor/layout-prefs/EditorPanelLayout";
import { DeviceEditor } from "@/components/editor/layout-prefs/browser/provider";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";
import "../../src/host/editor/shell/prototype-look.css";

const id = "726663aa-bf43-472c-8477-23e4e6d206a5";
const title = "Ogledni vrtovi";
const sources = [{ id, label: "Vrtlar (2022)", title, search: "Vrtlar" }];
function Work() {
  const editor = useEditor({
    editorProps: { attributes: { role: "textbox", "aria-label": "Tekst rada", "aria-multiline": "true" } },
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
// Match app/layout.tsx on work routes. Without this scope Safari zooms
// the citation form on focus because the mobile 16px input rule is inactive.
document.documentElement.setAttribute(EDITOR_LOOK_ATTRIBUTE, "");
document.title = title;
createRoot(document.getElementById("app")!).render(<Work />);
