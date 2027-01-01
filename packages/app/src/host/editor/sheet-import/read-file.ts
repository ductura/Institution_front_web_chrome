// TABLICA-XLSX-CSV-UVOZ-WEB: a chosen file to something the import can show. The kind of file is decided by its first
// bytes, not by its name: a ZIP is read as .xlsx, an old Office file (.xls, or an encrypted workbook) is named as such and
// refused, anything with a zero byte is not a table, the rest is CSV text (UTF-8, else Windows-1250 as Croatian Excel
// writes it). Reading is local: the file is never sent anywhere.
import { importCsvText, importParsedGrid, MAX_IMPORT_FILE_BYTES, type ImportedSheet, type ImportRefusal } from "./model";
import { openXlsx, XlsxError, type XlsxSheetInfo } from "./xlsx";

export type FileLike = { readonly name: string; readonly size: number; arrayBuffer?: () => Promise<ArrayBuffer> };

export type FileFailure = "file_too_big" | "old_office" | "not_a_table" | "unreadable" | "encrypted" | "unsupported_zip" | "workbook_too_big";
export type SheetResult = ImportedSheet | ImportRefusal | { readonly kind: "failed"; readonly reason: FileFailure };

export type Opened =
  // `text` is the decoded file: a table in a text document keeps each field as it is written.
  | { readonly kind: "csv"; readonly fileName: string; readonly result: ImportedSheet | ImportRefusal; readonly text: string }
  | { readonly kind: "workbook"; readonly fileName: string; readonly sheets: readonly XlsxSheetInfo[]; read(index: number): Promise<SheetResult> }
  | { readonly kind: "failed"; readonly reason: FileFailure };

async function bytesOf(file: FileLike): Promise<Uint8Array | null> {
  try {
    if (typeof file.arrayBuffer === "function") return new Uint8Array(await file.arrayBuffer());
    return await new Promise<Uint8Array | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result instanceof ArrayBuffer ? new Uint8Array(reader.result) : null);
      reader.onerror = () => resolve(null);
      reader.readAsArrayBuffer(file as unknown as Blob);
    });
  } catch {
    return null;
  }
}

const failureOf = (error: unknown): FileFailure => {
  if (error instanceof XlsxError) {
    if (error.code === "encrypted") return "encrypted";
    if (error.code === "too_large" || error.code === "too_many_entries" || error.code === "too_many_cells") return "workbook_too_big";
    if (error.code === "not_zip" || error.code === "no_workbook" || error.code === "unsupported") return "unsupported_zip";
  }
  return "unreadable";
};

export async function openImportFile(file: FileLike): Promise<Opened> {
  if (file.size > MAX_IMPORT_FILE_BYTES) return { kind: "failed", reason: "file_too_big" };
  const bytes = await bytesOf(file);
  if (bytes === null) return { kind: "failed", reason: "unreadable" };
  if (bytes.byteLength > MAX_IMPORT_FILE_BYTES) return { kind: "failed", reason: "file_too_big" };
  if (bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    try {
      const book = await openXlsx(bytes);
      return {
        kind: "workbook",
        fileName: file.name,
        sheets: book.sheets,
        async read(index) {
          try {
            return importParsedGrid(await book.readSheet(index));
          } catch (error) {
            return { kind: "failed", reason: failureOf(error) };
          }
        },
      };
    } catch (error) {
      return { kind: "failed", reason: failureOf(error) };
    }
  }
  if (bytes.byteLength >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return { kind: "failed", reason: "old_office" };
  if (bytes.includes(0)) return { kind: "failed", reason: "not_a_table" };
  let text: string;
  let legacy = false;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      text = new TextDecoder("windows-1250").decode(bytes);
      legacy = true;
    } catch {
      return { kind: "failed", reason: "unreadable" };
    }
  }
  return { kind: "csv", fileName: file.name, result: importCsvText(text, legacy), text };
}
