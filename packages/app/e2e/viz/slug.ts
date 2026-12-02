// WEB-PR-SNIMKE: the file name of a screen ("student: predaja, pregled" → "student-predaja-pregled"); pairs.ts re-exports it.
export const slug = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
