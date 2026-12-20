import { VoiceDialog, type TeacherOptions } from "./VoiceDialog";

export function TeacherAudio({ initial, verify, ...props }: TeacherOptions & {
  documentId: string; current: () => boolean; onClose: () => void;
}) {
  // The teacher's Studio page has no editor look on <html>; this wrapper gives the window the same sample-editor
  // look as the student's (the native <dialog> renders in place, so the ogl rules reach it).
  return <div data-editor-look="" style={{ display: "contents" }}>
    <VoiceDialog {...props} key={props.documentId} teacher={{ initial, verify }} />
  </div>;
}
