// IDN-16: English words of the enrolment; the shape follows words.ts, so a missing key does not compile.
import type { EnrolWords } from "./words";

const invalidCode = "The code does not exist or has expired. Check it with your teacher.";

export const enrolWordsEn: EnrolWords = {
  shared: {
    title: "Course enrolment",
    heading: "Enrol in a course",
    label: "Course code",
    hint: "Your teacher gives you the code. Spaces, hyphens and capital or small letters do not matter.",
    submit: "Enrol",
    sending: "Enrolling…",
    opening: "You are enrolled in the course. Opening the assignment notice…",
    errors: {
      malformed: "A code has 8 to 32 letters and digits. Check it and enter it again.",
      tooManyAttempts: "Too many attempts. Try again later.",
      forbidden: "AAI@EduHr does not list student status for this account, so you cannot enrol in the course. Contact the support service of your home institution.",
      invalid: "The enrolment was not accepted. Reload the page.",
      unavailable: "Enrolment is not possible at the moment. Try again.",
      offline: "There is no connection to the server. Check your network and try again.",
    },
    codeErrors: {
      invalidCode: "This code does not exist. Check it with your teacher and enter it again.",
      expiredCode: "This code has expired. Ask your teacher for a new one.",
      signedOut: "Your sign-in has expired. Sign in again, then enter the code.",
    },
    course: {
      none: "You are enrolled in the course, but it has no open assignment yet. Come back to this page once your teacher publishes it.",
      notFound: "This course is not available to this account. Enrol in it with the code your teacher gives you.",
      unavailable: "The assignments of the course cannot be loaded at the moment. Try again.",
      retry: "Try again",
      another: "Enrol in another course",
    },
  },
  own: {
    codePlaceholder: "COURSE-CODE",
    sub: "Your teacher gives you the code.",
    sendingStatus: "Enrolling in the course…",
    alreadyEnrolled: "You are already enrolled in this course.",
    openAssignment: "Open the assignment",
    staffEntry: "Enrol in a course as a student",
    staffAlready: "You already take part in this course, so no new enrolment was made.",
    noAssignment: "You are enrolled in the course, but it has no open assignment yet. Come back to this page once your teacher publishes it.",
    another: "Enrol in another course",
    confirmTitle: "Check the course",
    confirmQuestion: "You are enrolling in the course {course}. Is that the right course?",
    confirmYes: "Yes, enrol me",
    confirmNo: "No, go back",
    hint: "Enter the code or paste the link from the QR code. Spaces, hyphens and capital or small letters do not matter.",
  },
  refusals: {
    malformed: "A code has 8 to 32 letters and digits. Check it and enter it again.",
    invalidCode,
    expiredCode: invalidCode,
    offline: "There is no connection to the server. Check your network and try again.",
    tooManyAttempts: "Too many attempts. Wait a while and try again, or contact your teacher.",
  },
  signIn: "Sign in",
  loading: "Loading…",
  myCourses: "My courses",
  enrolled: (courseName) => {
    const name = courseName?.trim();
    return name ? `You are enrolled in the course ${name}.` : "You are enrolled in the course.";
  },
};
