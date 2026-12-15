import { createContext, useContext } from "react";
import type { Editor } from "@tiptap/react";

export const DeviceEditor = createContext<Editor | null>(null);
export const useLocalEditorIfAny = () => useContext(DeviceEditor);
export const useLocalSignedOutIfAny = () => false;
export { EditorContent, useEditor } from "@tiptap/react";
