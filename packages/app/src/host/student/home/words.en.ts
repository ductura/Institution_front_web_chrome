// IDN-16: English words of the student's home; the shape follows words.ts, so a missing key does not compile.
import type { ListWords } from "./list-words";
import type { PanelWords } from "./panel-words";
import type { HomeWords } from "./words";

const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", year: "numeric" });

const full = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const short = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const shortDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", day: "numeric", month: "short" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", weekday: "long" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" });
const month = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" });
const count = new Intl.NumberFormat("en-GB");

/** An unreadable instant is left out, as in Croatian. */
const read = (format: Intl.DateTimeFormat, iso: string) => (Number.isFinite(Date.parse(iso)) ? format.format(Date.parse(iso)) : "");
const plural = (n: number, noun: string) => `${count.format(n)} ${noun}${n === 1 ? "" : "s"}`;

const panel: PanelWords = {
  actions: { write: "Continue writing", start: "Start the work", notice: "Read the notice", sent: "Open the receipt", unknown: "Open the assignment", begin: "Start writing" },
  revise: "Continue the revision",
  actionFor: "{action}: {title}",
  stamp: "Submitted",
  afterDeadline: "after the deadline",
  noDue: "No deadline",
  revisionNote: "returned for revision",
  passed: "The deadline has passed",
  timeLeftHours: "{h} h {m} min left",
  left: "{n} left",
  due: { extended: "extended deadline", revision: "revision deadline" },
  returned: "Returned for revision {when}",
  lastWriting: "Last writing {when}",
  stateUnknown: "The state of the work is not known at the moment",
  received: "The submission has been received",
  receipt: "The receipt is saved on the server",
  noticeTitle: "The notice is the first step",
  noticeNote: "Writing opens once you have read it",
  notStarted: "The work has not been started yet",
  continueMeta: "The work is started, not submitted",
  wordsOnly: "{n} words",
  wordsMax: "{n} of at most {goal} words",
  wordsMin: "{n} of at least {goal} words",
  steps: "Steps",
  doneEditing: "Done",
  noSteps: "No steps yet.",
  addSteps: "Add steps",
  editSteps: "Edit steps",
  planTemporary: "Changes to the plan are not saved on the server and last only while the page is open.",
  saveSteps: "Save the steps again",
  facts: { range: "Length", ai: "AI help", mentor: "Mentor", due: "Deadline", comments: "Comments" },
  ai: { prohibited: "not allowed", partially_allowed: "partly allowed", encouraged: "encouraged" },
  range: { both: "{min} to {max} words", min: "at least {min} words", max: "at most {max} words" },
  comments: { none: "none", read: "nothing new", new: "new ones" },
  aboutSubmission: "About the submission",
  instructions: "Instructions",
  detailsLoading: "Loading the instructions",
  detailsNone: "The teacher has not entered any instructions.",
  detailsUnavailable: "The instructions are not available at the moment.",
  retry: "Try again",
  openInstructions: "Open the instructions",
  instructionsFor: "Instructions: {title}",
  moreAbout: "More about the assignment",
  lessAbout: "Less about the assignment",
  previousReceipt: "Previous submission",
  lastParagraphs: "Last paragraphs of the work",
  coverPage: "Cover page",
  draftCourse: "Draft without an assignment",
  draftNoDue: "not a submission",
  deviceOnly: "On this device only",
  teacher: "Teacher",
  noticeSheet: {
    heading: "Before you start writing",
    lines: [
      "The teacher of this assignment sees your work while it is being written and can review how the text came to be.",
      "You also see how the text came to be, and who opened your work and when.",
      "Recording begins only when you confirm the notice and start writing.",
    ],
  },
  skica: {
    untitled: "Untitled draft",
    edited: (when) => `Last changed ${when}`,
    remove: "Delete",
    removeName: (title) => `Delete draft ${title}`,
    confirmTitle: "Delete the draft?",
    confirmBody: "The draft exists only on this device. Deleting it cannot be undone.",
    confirmYes: "Delete the draft",
    cancel: "Cancel",
  },
  days: (n) => plural(n, "day"),
  wordNoun: (n) => (n === 1 ? "word" : "words"),
  number: (n) => count.format(n),
  moment: (at) => (Number.isFinite(new Date(at).getTime()) ? full.format(new Date(at)) : ""),
  short: (iso) => read(short, iso),
  shortDay: (iso) => read(shortDay, iso),
  past: (iso, now) => {
    if (!Number.isFinite(Date.parse(iso))) return "";
    const day = dayKey.format(Date.parse(iso));
    if (day === dayKey.format(now)) return `today at ${read(clock, iso)}`;
    // Yesterday by the calendar, also across the 23 or 25 hours of a clock change.
    const before = new Date(Date.parse(`${dayKey.format(now)}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    return day === before ? `yesterday at ${read(clock, iso)}` : read(short, iso);
  },
  weekday: (iso) => read(weekday, iso) || undefined,
  coverMonth: (n, year) => `${month.format(Date.UTC(2000, n - 1, 1))} ${year}`,
};

const grid = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const todayLong = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const weekdayShort = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", weekday: "short" });

const list: ListWords = {
  heading: "My assignments", list: "List of assignments", chosen: "Chosen assignment", find: "Search assignments", findClear: "Clear the search", newWork: "New work",
  tabs: { open: "To submit", sent: "Submitted", draft: "Drafts" }, tabsLabel: "Assignment view",
  pips: "Steps done: {done} of {total}", planToday: "Today: {step}", stamp: "Submitted", fresh: "New", draftCourse: "Draft without an assignment",
  endLate: "deadline passed", endToday: "today", endTomorrow: "tomorrow", endDays: "in {n}",
  unknown: "State unknown", onRevision: "In revision", noticeFirst: "Notice first",
  noDue: "No deadline", passed: "The deadline has passed", comments: panel.comments,
  due: "Due {date}", dueWord: "Deadline", dueToday: "Due today", dueLeft: "Due, {n} left",
  inProgress: "In progress", started: "Started", notStartedCard: "Not started", notStartedField: "The work has not been started yet", notice: "Notice",
  returned: "Returned for revision", edited: "Changed {date}", feedback: "Comments, {value}",
  expired: "Deadline expired", high: "High priority", medium: "Medium priority", regular: "Regular priority",
  steps: "Steps", stepsDone: "Completed steps",
  groups: {
    drafts: "Only you see these", submitted: "Submitted", winter: "Winter semester {year}", summer: "Summer semester {year}",
    late: "Deadline passed", earlier: "Earlier deadline", week: "This week", noDue: "No deadline", all: "All assignments", own: "Your order",
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    year: (start) => `${start}/${start + 1}`,
    monthYear: (month, year) => `${month} ${year}`,
  },
  showGroup: "Show group {name}, {count}", expandAll: "Expand all", collapseAll: "Collapse all",
  found: "{n} of {total} found", clearAll: "Clear filters and search", removeQuery: "Remove the search",
  byDue: "Back to deadline order", hideDone: "Hide the done ones", showDone: "Show",
  arrangeHint: "Drag by the handle or use the arrows. The order stays on this device.", arranged: "Done",
  noneFiltered: "No assignments match the chosen filters.", noneThisWeek: "No deadline is waiting this week.", showEvery: "Show all",
  noneFound: "No assignment matches the search.", elsewhere: "The results are in another view: {tab}.",
  allSent: "Everything is submitted.", none: "There is nothing here yet.", showMatches: "Show the results ({count})",
  unknownNotice: "The state of the works is not loaded at the moment. The deadlines are correct; submitted and late works will be shown once the state loads.",
  retry: "Try again",
  detailNav: "Moving between assignments", toGridName: "Back to the grid", toGrid: "← To the grid",
  previousName: "Previous assignment", previous: "‹ Previous", nextName: "Next assignment", next: "Next ›",
  showList: "Bring the list back", widen: "Widen the details",
  toListName: "Back to the list", toList: "‹ Back",
  columns: ["Assignment", "Course", "Deadline", "Status", "Teacher", "Progress", "Words", "Last change"],
  draftColumn: "Draft", sortColumn: "Sort by column", sortBy: "Sort, {label}", ascending: ", ascending", descending: ", descending",
  divider: "Width of the assignment list",
  deadlines: "Deadlines", schedule: "Schedule", appearance: "Appearance",
  days: (n) => plural(n, "day"),
  words: (n) => plural(n, "word"),
  hidden: (n) => (n > 0 ? `${count.format(n)} done` : null),
  weekday: (iso) => read(weekdayShort, iso) || undefined,
  grid: (iso) => read(grid, iso),
  today: (now) => todayLong.format(now),
};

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
  date: (iso) => read(date, iso),
  panel,
  list,
};
