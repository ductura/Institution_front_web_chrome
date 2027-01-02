import type { WeekWords } from "./week-words";

const number = (n: number) => n.toLocaleString("en-GB");
const count = (n: number, one: string) => `${number(n)} ${one}${n === 1 ? "" : "s"}`;

/** A plain `YYYY-MM-DD` day, written in UTC so that it never moves. */
const dayFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
  return (day: string) => format.format(new Date(day));
};
const long = dayFormat({ day: "numeric", month: "long", year: "numeric" });
const short = dayFormat({ day: "numeric", month: "short" });

/** An instant in Zagreb time; nothing when it cannot be read. */
const zagreb = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Europe/Zagreb" });
  return (iso: string) => (Number.isFinite(Date.parse(iso)) ? format.format(Date.parse(iso)) : "");
};
const date = zagreb({ day: "numeric", month: "long" });
const time = zagreb({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export const weekWordsEn: WeekWords = {
  loading: "Loading",
  signedOut: "You are not signed in.",
  signIn: "Sign in",
  errorHeading: "This view is not available right now.",
  errorBody: "The data could not be loaded. That does not mean there are no courses or papers.",
  retry: "Try again",
  detailsLoading: "Loading instructions",
  detailsNone: "The teacher has not written any instructions.",
  detailsUnavailable: "The instructions are not available right now.",
  due: "Due {due}",
  revisionDue: "Revision due {due}",
  extendedDue: "Extended deadline: {due}",
  previousReceipt: "Previous submission",
  onRevision: "In revision",
  temporary: "The steps are not saved. They are kept only while this page is open.",
  suggestedStep: "Write up to {words} words",
  instructions: "Instructions",
  continueWriting: "Continue writing",

  week: {
    heading: "My week",
    session: {
      short: "Session",
      addFor: "Add a writing session for {day}",
      forDay: "Writing session for {day}",
      task: "Assignment",
      text: "What you will write",
      defaultText: "Writing session",
      full: "The plan of this assignment is full.",
      none: "There is no assignment you are writing that is due on or after this day.",
      add: "Add session",
      cancel: "Cancel",
      close: "Close",
      note: "A session does not change the deadline.",
    },
    propose: {
      heading: "Suggested writing days",
      left: "{title}: {left} to go to reach {goal}, due {due}",
      start: "{title}: the goal is {goal}, due {due}",
      day: "up to {words}",
      onDay: "Suggestion",
      add: "Add to plan",
      later: "Not now",
      added: "The days are in the assignment's plan. A plan does not change the deadline.",
    },
    move: {
      handle: "Move the step to another day: {text}",
      open: "Move",
      openFor: "Move step: {text}",
      tomorrow: "To tomorrow",
      spread: "Spread up to the deadline",
      moved: "Step “{text}” moved to {day}. The deadline does not change.",
      spreadDone: "The steps of “{title}” are spread up to the deadline. The deadline does not change.",
      print: "Print week",
    },
    leftover: {
      heading: "Steps from past days",
      body: "Tick what is done and move the rest to the days before the deadline.",
      of: "{title}, {day}",
      move: "Move to the coming days",
      moved: "The steps are moved to the coming days. A plan does not change the deadline.",
    },
    weekOf: "Week {title}",
    showCompleted: "Show completed",
    view: "Deadline view",
    viewWeek: "Week",
    viewMonth: "Calendar",
    nav: "Choose a week",
    previous: "Previous week",
    next: "Next week",
    thisWeek: "This week",
    monthNav: "Choose a month",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    thisMonth: "This month",
    near: "Quick day choice",
    today: "Today",
    tomorrow: "Tomorrow",
    skipTo: "Skip to {day}",
    busyDays: "Days with something due",
    earlier: "Earlier items",
    later: "Later items",
    after: "After this week",
    afterDay: "Show week: {title}, {day}",
    daysLabel: "Days of the week",
    deadlines: "Deadlines",
    steps: "Plan steps",
    deadlineAt: "by {time}",
    submitted: "Submitted",
    passed: "The deadline has passed",
    stateUnknown: "The state of the paper is not known right now",
    toggleStep: "Plan step: {text}",
    empty: "No deadlines or planned steps.",
    emptyShort: "Nothing",
  },

  consultations: {
    mine: "My consultations",
    afterStart: "Consultations are available once you have started a paper.",
    pick: "Choose a paper",
    openReceipt: "Open submission",
    openWork: "Open paper",
    loading: "Loading…",
    slots: "Times",
    records: "Minutes and agreements",
  },

  weekdayName: dayFormat({ weekday: "long" }),
  shortDay: short,
  longDay: long,
  weekTitle: (start) => {
    const last = new Date(start);
    last.setUTCDate(last.getUTCDate() + 6);
    const end = last.toISOString().slice(0, 10);
    const from = start.slice(0, 4) !== end.slice(0, 4) ? long(start)
      : start.slice(5, 7) !== end.slice(5, 7) ? dayFormat({ day: "numeric", month: "long" })(start)
      : String(Number(start.slice(8)));
    return `${from} to ${long(end)}`;
  },
  shortDate: date,
  shortDateTime: (iso) => (date(iso) === "" ? "" : `${date(iso)} at ${time(iso)}`),
  wholeNumber: number,
  range: (min, max) => min !== null && max !== null ? `${number(min)} to ${count(max, "word")}`
    : min !== null ? `at least ${count(min, "word")}` : max !== null ? `at most ${count(max, "word")}` : null,
  dayNumber: (day) => String(Number(day.slice(8))),
  monthOf: (day) => ` ${dayFormat({ month: "long" })(day)}`,
  stop: ".",
  weekdayShort: zagreb({ weekday: "short" }),
  weekHeads: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  monthTitle: dayFormat({ month: "long", year: "numeric" }),
  inDays: (n) => `in ${count(n, "day")}`,
  wordCount: (n) => count(n, "word"),
  moreSteps: (n) => `and ${count(n, "more step")}`,
};
