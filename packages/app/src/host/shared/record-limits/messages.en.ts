import type { RecordLimitsWords } from "./words";

export const recordLimitsEn: RecordLimitsWords = {
  clipboard: "the clipboard, except what the student pastes",
  title: "What the record does not see or show",
  notSeen: "Not part of the record",
  notSeenItems: [
    "which key was pressed or how long it was held. The record can show a change to a single character",
    "other tabs, applications and the screen, or whether the window is full screen",
    "the clipboard, except what the student pastes",
    "the IP address and information about the device",
    "conversations with the AI assistant until the student attaches them to the declaration",
    "camera images or microphone sound. The microphone is used for dictation that the student turns on, and only the text goes into the work",
  ],
  notShown: "The record does not show",
  notShownItems: [
    "who was at the device. Ductura does not recognise a person by voice or handwriting",
    "why something was changed or how much effort went into it",
    "whether AI generated the text. Dictation alone does not prove that it did",
    "what a pause, typing speed or a large insertion means. A pause and a burst of text are not a sign that something is wrong",
    "whether a paste, an import or a missing part of the history was anything not permitted. Pasted or imported text can be the student's own",
  ],
  partial: "If only part of the record is kept, the changes in that part need not reflect how the whole work went.",
  person: "A person makes the decision: the teacher, after talking with the student.",
};
