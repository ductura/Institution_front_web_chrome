import type { StudioBlock } from "./studio-package";
type Payload = Pick<StudioBlock,"kind"|"title"|"data"|"assets"|"fromVariant"|"history">;
type Decoded = Payload & {id:string};
type Manifest = {studio:string;exportedAt:string;packageHash:string;blocks:{id:string;hash:string}[]};
declare const codec: {
  MAX_BYTES:number;
  sha256(value:string|Uint8Array):Promise<string>;
  readPackage(bytes:Uint8Array):Promise<{ok:true;manifest:Manifest;blocks:Decoded[]}|{ok:false;errors:{code:string;message:string}[]}>;
  createPackage(options:{blocks:Payload[];studioVersion:string;exportedAt:string}):Promise<Uint8Array>;
};
export default codec;
