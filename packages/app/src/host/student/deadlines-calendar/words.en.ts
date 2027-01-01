// IDN-16: English words of "Rokovi u kalendar"; the shape follows words.ts, so a missing key does not compile.
import type { DeadlineWords } from "./words";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", weekday: "short" });

export const deadlineWordsEn: DeadlineWords = {
  page: {
    title: "Deadlines to your calendar",
    lead: "Download the deadlines of assignments you have not submitted as a file for your calendar. The file is a one-off; a subscription refreshes itself.",
    week: "Open My week",
    inFile: "Deadlines in the file",
    back: "Back to assignments",
    subscribe: "Calendar subscription",
  },
  home: {
    loading: "Loading",
    signedOut: "Your sign-in has expired. Sign in again.",
    signIn: "Sign in",
    errorHeading: "This view is not available at the moment.",
    errorBody: "The data could not be loaded. This does not mean that there are no courses or works.",
    retry: "Try again",
    icsButton: "Add deadlines to calendar",
    icsNote: "The file (.ics) is made in your browser and is not sent to the server. It holds only the assignment's title, the course and the deadline. If a deadline changes, your calendar does not update itself.",
    icsAllSubmitted: "There are no deadlines to export: all assignments are submitted.",
    icsDone: "The file is ready for download ({n}).",
    icsNone: "There are no deadlines to export.",
    icsCourses: "Courses in the file",
    icsNoCourse: "Choose at least one course.",
    icsFailed: "The download of the deadlines did not start.",
  },
  months,
  month: (month, year) => `${months[month - 1]} ${year}`,
  leafDay: (day) => day,
  weekday: (iso) => (Number.isFinite(Date.parse(iso)) ? weekday.format(Date.parse(iso)) : undefined),
  count: (n) => `${n} ${n === 1 ? "deadline" : "deadlines"}`,
  event: "Deadline",
};
