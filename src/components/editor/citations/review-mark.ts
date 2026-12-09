/** A place the student marked for review: "[?]", "[izvor]", "[provjeri str. 12]" … The status bar and the left panel count with it. */
export const REVIEW_MARK = /\[(?:\?|izvor|provjeri|broj|stranica|citat)[^\]\uFFFC]{0,40}\]/giu;
