/** The line under a table or a picture that names its source. The word is added once: a student may have typed it. */
export const sourceLine = (source: string): string => (/^\s*izvor\s*:/iu.test(source) ? source.trim() : `Izvor: ${source}`);
