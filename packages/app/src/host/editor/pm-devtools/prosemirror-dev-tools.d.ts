// ED-PM-DEVTOOLS: the package ships its types under dist/types but does not point to them; this is the one function the host uses.
declare module "prosemirror-dev-tools" {
  export function applyDevTools(editorView: object, props: { diffWorker?: Worker }): () => void;
}
