import type { StageVersionsText } from "../host/shared/milestone-versions/messages.hr";
import type { ExerciseRubricDefaults } from "../host/exercise-rubric/publication";
import type { publishedExerciseRubricHr } from "../host/student/rubric/messages.hr";
import type { exercisePublicationHr } from "../host/teacher/work/rubric/messages.hr";
import type { InterviewSuggestMessages } from "../host/teacher/interview/suggest-messages";
import type { ProfileMessages } from "./messages.hr";

/**
 * English texts of the app's own screens (D-70, M11.5): the same keys as the
 * Croatian tables next to the host's screens (`./catalogue.ts` puts them side
 * by side). Words from the forbidden vocabulary (Ductus PRODUCT §5) never
 * appear here.
 */
export const profileEn: ProfileMessages = {
  title: "Profile settings",
  intro: "These settings apply to your account only. Changing the language does not ask you to sign in again.",
  open: "Profile settings",
  language: {
    heading: "Interface language",
    label: "Language",
    hint: "The language of the screens you read. The language you write your work in is set in the assignment and is not changed here.",
    options: { hr: "Hrvatski", en: "English" },
    save: "Save language",
    saving: "Saving the language…",
    saved: "The interface language is saved on the server.",
    failed: "The language was not saved on the server. Please try again.",
    signedOut: "Your sign-in has expired. Sign in again through AAI@EduHr, then save the language.",
    loadFailed: "The language kept on the server cannot be read right now. The default language is shown.",
  },
  format: {
    heading: "Dates and numbers",
    hint: "Dates and numbers follow the interface language; the time is always Zagreb time.",
    date: "Date and time",
    number: "Number",
  },
  name: {
    heading: "Name display",
    label: "Name in the interface",
    hint: "Your name comes from signing in through AAI@EduHr. It is changed in your institution's system, not here.",
    none: "No name was sent at sign-in.",
  },
  notifications: {
    heading: "In-app notifications",
    hint: "Notifications are shown only in Ductura. Nothing is sent by email.",
    kinds: {
      comment: "New comment on a work",
      assignmentVersion: "New version of an assignment",
      submission: "Submission recorded",
    },
    save: "Save notifications",
    saving: "Saving notifications…",
    saved: "Notification settings are saved on the server.",
    failed: "Notification settings were not saved on the server. Please try again.",
    loading: "Loading notification settings…",
    unavailable: "Notification settings are not available on the institution server yet.",
  },
};

export const pageLabelsEn = {
  originComposition: "Origin of the text",
  studentTeacherView: "How the teacher sees it",
  studentInterview: "Conversation about the work",
  consultations: "Consultations",
  versionComparison: "Version comparison",
  processSummary: "Process summary",
  interviewPreparation: "Interview preparation",
  workReview: "Review of the work",
  studentDataExport: "Student data export",
  studentDataDownload: "Export of my data",
  merlinExport: "Export for Merlin",
  assignmentSubmissions: "Assignment submissions",
  courseStudents: "Student list",
  studentCourse: "Course",
  teacherCourse: "Course",
  groupOverview: "Group overview",
  commentBankPage: "Comment bank",
  courseCopy: "Transfer assignments",
  courseRules: "How the course is passed",
  courseCodes: "Courses and enrolment codes",
  courseAggregate: "Course summary",
  receiptCheck: "Receipt check",
  originThresholds: "Thresholds per origin kind",
  pilotMetrics: "Pilot measures",
  actionLog: "Log of actions",
  problemReports: "Problem reports",
  institutionBranding: "Institution mark",
  systemHealth: "System state",
  systemTopology: "System topology",
  systemEvents: "System events",
  securityKey: "Security key",
  liveSessions: "Live sessions",
  operatorTools: "Diagnostic and repair tools",
  operatorSettings: "Settings",
  operatorGuide: "Guide",
  facultySettings: "Faculty settings",
  facultyAssistant: "Assistant at the faculty",
  courseOpenings: "Opened courses",
  milestoneTemplate: "Milestone template",
  thesisOverview: "Final and graduate theses",
  workTemplate: "Work template",
  myRights: "My rights",
  isvuImport: "Connection to ISVU (trial source)",
  isvuGrades: "Grade export to ISVU (trial source)",
  analysis: "Statistical analysis",
  infoDownloads: "Ductura for your computer",
  infoHelp: "Help",
  infoContact: "Contact",
  infoTerms: "Terms of use",
  infoPrivacy: "Privacy",
  studomatEntry: "Entry from Studomat",
};

export const accessDeniedEn = {
  pageTitle: "No access",
  title: { denied: "You do not have access to this view", expired: "Your sign-in has expired", signedOut: "Sign-in needed" },
  body: {
    denied: "This view is not available with your account. If you think it should be, contact your institution's administrator.",
    expired: "Your sign-in expired after a long time without activity. Sign in again through AAI@EduHr and carry on where you left off.",
    signedOut: "Sign in through AAI@EduHr to open this view.",
  },
  signIn: "Sign in through AAI@EduHr",
  heldNote: "Input you had not sent is still saved on this device. You can continue it after signing in.",
  home: "Back to the start",
};

export const hostTextEn = {
  loading: "Loading…",
  signingIn: "Taking you to sign-in through AAI@EduHr…",
  sessionUnavailableTitle: "Your sign-in could not be checked",
  sessionUnavailable: "The institution server is not responding right now. Please try again in a few minutes.",
  pending: "This view is not connected to the institution server yet.",
  noRole: "This account has no role at the institution yet. Roles are given by the institution administrator.",
  signInRedirecting: "Taking you to AAI@EduHr",
  signInNoRoleTitle: "Signed in",
  signInNoRoleBody: "This account has no role yet, so your space cannot be opened.",
  signOutFailed: "Signing out did not work. Please try again.",
  signOutAll: "Sign out of all sessions",
  signIn: "Sign in",
  deadlineExtensions: "Deadline extension",
  mentorshipRequest: "Mentorship request",
  practiceJournal: "Practice journal",
  homeLabelStudent: "Ductura, student home",
  homeLabelTeacher: "Ductura, teacher home",
  homeLabelAdmin: "Ductura, institution home",
  titleWriting: "Writing",
  titleSubmission: "Submission",
  qualMaterials: "Material for coding",
  questionnaires: "Questionnaires",
  qualExport: "Coding export",
  qualCoding: "Coding",
  questionnaireExport: "Questionnaire export",
  mentorPracticeJournal: "Students' practice journals",
  workTeam: "My team",
  workTeams: "Teams on the assignment",
  teacherPeerReview: "Peer review among students",
  teacherCodeTests: "Tests for the assignment",
  peerReview: "Peer review of works",
  peerReviewReceived: "Reviews received",
  peerReviewWork: "Review of a work",
};

export const institutionEn = {
  overview: "The institution overview is not available right now.",
  users: "The list of users and roles is not available right now.",
  courses: "The list of courses and academic years is not available right now.",
  rules: "The faculty rules view is not available right now.",
};

export const noticeReadEn = {
  sending: "Recording that the notice was opened…",
  read: "The server has recorded that the notice was opened.",
  failed: "The server did not confirm that opening the notice was recorded.",
  stale: "A new version of the assignment has been published. Load it and read the new notice.",
};

export const teacherWorkEn = {
  loading: "Checking access to the work…",
  unavailable: "Access to the work cannot be checked right now.",
  liveUnavailable: "The text of the work is not available right now. Ductura is trying to reconnect.",
};

export const teacherAiLabelsEn = {
  title: "Use of AI",
  confirmed: "Declaration confirmed",
  noUse: "The student declared that they did not use AI tools. No use of the Assistant is recorded in the work and no conversations are attached.",
  aiDisabled: "The assignment does not allow the built-in Assistant. The student declared the use of an external tool.",
  pendingTag: "Completion pending",
  pending:
    "The declaration of AI use could not be put together at submission because of a technical error in Ductura. The declaration and the attached conversations will appear here once the student completes the declaration. The submission and the work are available as usual.",
  loading: "Loading the declaration and the attached conversations.",
  error: "The declaration and the attached conversations cannot be loaded right now.",
  errorNote: "This is an error in the view. The submission, the declaration and the attached conversations have not changed.",
  retry: "Try again",
  usesCaption: "Student's declaration",
  colPurpose: "Purpose",
  colProvider: "Provider and model",
  colPhase: "Phase",
  transfersHeading: "Text moved into the work from the Assistant",
  transfersNote: "The list shows text that is in the submitted version of the work.",
  attachedHeading: "Attached conversations",
  transferTag: "required",
  studentAddedTag: "attached by the student",
  attachedNote:
    "Required: text from the conversation was moved into the work. Attached by the student: a conversation without a transfer, attached by the student's choice. The student did not attach the other conversations and they are not shown.",
  externalHeading: "External tool, declared",
  externalTag: "declared",
  externalNote: "The external conversation was attached by the student. Ductura did not record it, cannot check it and does not compare the text of the work with it.",
  open: "Open",
  versionNote: "The version of the conversation as the student reviewed and confirmed it with the declaration. Read only.",
  student: "Student",
  back: "Back to the use of AI",
  sameView: "The student sees this same view in their submission.",
};

export const exercisePublicationEn = {
  heading: "Publish practice feedback",
  help: "The student sees only the levels you select here and the feedback you enter here.",
  feedback: "Feedback for the student",
  skip: "Leave this level unpublished",
  publish: "Publish feedback",
  retry: "Reload criteria",
  working: "Publishing feedback.",
  published: "Feedback published.",
  conflict: "The criteria have changed. Reload them before publishing.",
  unavailable: "Feedback publication is unavailable right now. Please try again.",
  invalid: "Check the selected levels and the feedback text.",
  signedOut: "Your sign-in has expired. Sign in again.",
  notFound: "Feedback publication is no longer available for this work.",
} satisfies Record<keyof typeof exercisePublicationHr, string>;

export const publishedExerciseRubricEn = {
  heading: "Practice feedback",
  empty: "The teacher has not published feedback yet.",
  unavailable: "Feedback is unavailable right now.",
  retry: "Try again",
} satisfies Record<keyof typeof publishedExerciseRubricHr, string>;

export const exerciseRubricDefaultsEn = {
  names: {
    topic: "Topic, aim and research question",
    structure: "Structure and flow",
    sources: "Sources and citation",
    method: "Method and analysis",
    language: "Language and style",
    formatting: "Formatting",
  },
  assessments: { 0: "Needs work", 1: "Good", 2: "Very good" },
} satisfies ExerciseRubricDefaults;

/** PROC-KT-WEB: the versions of a stage brought in from a file (same keys as host/shared/milestone-versions/messages.hr.ts). */
export const stageVersionsEn: StageVersionsText = {
  title: "Versions from a file",
  imported: "Imported from a file",
  confirmedAt: (when: string) => `Uploaded ${when}`,
  sharedAt: (when: string) => `Sent for review ${when}`,
  notShared: "Not sent for review",
  loading: "Loading versions…",
  none: "This stage has no versions from a file.",
  noneShared: "This stage has no versions sent for review.",
  unavailable: "Versions are not available right now.",
  signedOut: "Your sign-in has expired. Please sign in again.",
  retry: "Try again",
  upload: "Upload a version (.docx, .odt)",
  uploadFor: (stage: string) => `Upload a version (.docx, .odt) for the stage: ${stage}`,
  uploading: "Reading the file…",
  previewTitle: "Preview of the version before confirming",
  previewLead: "This is the text read from the file. The version is kept on the server only when you confirm it.",
  confirm: "Confirm version",
  confirming: "Confirming…",
  cancel: "Cancel",
  share: "Send for review",
  shareFor: (stage: string, when: string) => `Send for review the version of the stage ${stage} uploaded ${when}`,
  shareNote: "Your teacher sees a version once it is sent. Sending cannot be undone.",
  sharing: "Sending…",
  compareTitle: "Comparison of two versions",
  compareFrom: "First version",
  compareTo: "Second version",
  compare: "Compare",
  comparing: "Comparing…",
  compareSame: "Choose two different versions.",
  versionOption: (format: string, when: string) => `${format}, uploaded ${when}`,
  notices: {
    confirmed: "The version has been saved on the server.",
    shared: "The version has been sent for review.",
    type: "Only a .docx or .odt file can be uploaded.",
    tooLarge: "The file is larger than 2 MB.",
    empty: "The file contains no text.",
    unreadable: "The file cannot be read.",
    notAllowed: "The work has been submitted, so new versions can no longer be uploaded.",
    expired: "The preview has expired. Upload the file again.",
    signedOut: "Your sign-in has expired. Please sign in again.",
    unavailable: "The action did not succeed right now. Please try again.",
  },
};

/** "Suggest questions for the conversation" (PROC-RAZGOVOR-WEB): same keys as `interviewSuggestHr`. */
export const interviewSuggestEn: InterviewSuggestMessages = {
  title: "Suggested questions",
  suggest: "Suggest questions for the conversation",
  suggesting: "Looking for suggestions…",
  intro: "The Assistant (AI) can suggest questions for a short conversation about the work's arguments, sources and method. Nothing is stored on the server until you save a question.",
  tag: "Suggestion from the Assistant (AI)",
  unreliable: "A suggestion is unreliable: the questions may be wrong or beside the point of the work. Read them and edit them before you save.",
  truncated: "The work is long, so the suggestion was made from its beginning.",
  revision: (n: number): string => `The suggestion was made from submitted version ${n}.`,
  itemLabel: (n: number): string => `Suggestion ${n}`,
  save: "Save question",
  discard: "Discard suggestion",
  discardAll: "Discard all suggestions",
  empty: "Write the question before you save it.",
  tooLong: "The question is too long. Shorten it.",
  none: "There are no suggestions.",
  saved: "The question is saved on the server.",
  conflict: "A suggestion is not possible now: the work is not submitted or the institution's limit has been reached.",
  rejected: "The server did not accept the request.",
  notFound: "The work was not found.",
  failed: "The suggestion is not available right now. Try again or add a question yourself.",
  saveFailed: "The question was not saved on the server. Try again.",
};
