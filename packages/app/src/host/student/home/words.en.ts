// IDN-16: English words of the student's home; the shape follows words.ts, so a missing key does not compile.
import type { HomeWords } from "./words";

const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", year: "numeric" });

export const homeWordsEn: HomeWords = {
  offline: {
    heading: "My assignments",
    lede: "No network. Only the works you have already opened on this device are shown.",
    listLabel: "Works available on this device",
    loading: "Loading the works from this device",
    empty: "No works have been opened on this device. The other works are available when the connection returns.",
    others: "The other works are available when the connection returns.",
    saved: "What you write is saved on the device and waits for a connection. When the connection returns, it is sent to the server.",
    open: "Continue writing",
    openName: "Continue writing: {title}",
    due: "Due {date}",
    retry: "Try again",
    unavailableTitle: "This work is not available without a network",
    unavailable: "This work has not been opened on this device, so it is not available without a network. It will open when the connection returns.",
    submitTitle: "You cannot submit without a network",
    submit: "Submitting needs a connection to the server. The text stays saved on the device and waits for a connection.",
    backToWork: "Back to the work",
    backToDesk: "Back to the works on this device",
  },
  date: (iso) => (Number.isFinite(Date.parse(iso)) ? date.format(Date.parse(iso)) : ""),
};
