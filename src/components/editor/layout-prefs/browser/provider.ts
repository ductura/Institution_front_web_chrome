import { createContext, useContext } from "react";
import type { Editor } from "@tiptap/react";

export const DeviceEditor = createContext<Editor | null>(null);
export const useLocalEditorIfAny = () => useContext(DeviceEditor);
export const useLocalSignedOutIfAny = () => false;
// The offline device fixture has no LocalDocument or persisted source notes.
export const useLocalDocumentId = () => "";
export { EditorContent, useEditor } from "@tiptap/react";
