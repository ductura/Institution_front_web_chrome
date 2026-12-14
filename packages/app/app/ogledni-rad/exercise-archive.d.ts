// The exercise only needs the decompressed bytes, never the codec's raw metadata.
type Part = { name: string; data: Uint8Array };
export function readZip(bytes: Uint8Array, limits: { maxTotalDecompressed: number }): Promise<Part[]>;
export function writeZip(parts: Part[]): Promise<Uint8Array>;
