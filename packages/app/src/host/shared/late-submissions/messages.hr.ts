// 5-M21: how late a submission was and the rule that stood at its deadline, in the same words for the student and the teacher.
export const lateText = {
  by: "Predano {time} nakon roka. Rok: {due}.",
  underMinute: "manje od minute",
  and: " i ",
  days: ["dan", "dana", "dana"],
  hours: ["sat", "sata", "sati"],
  minutes: ["minutu", "minute", "minuta"],
  allowed: "Pravilo zapisano {at}: predaja nakon roka je dopuštena.",
  denied: "Pravilo zapisano {at}: predaja nakon roka nije dopuštena.",
  consequence: "Posljedica:",
  noRule: "Do roka nije bilo zapisano pravilo o predaji nakon roka.",
  withheld: "Kašnjenje se vidi kad se prikažu imena studenata.",
  signedOut: "Prijava je istekla. Kašnjenje se vidi nakon ponovne prijave.",
  unavailable: "Kašnjenje i pravilo o predaji nakon roka trenutačno nije moguće učitati.",
  retry: "Učitaj kašnjenje",
} as const;
