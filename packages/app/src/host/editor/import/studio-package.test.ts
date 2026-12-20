import { studioFixture } from "../../../../e2e/studio-fixture";
import { expect, it } from "vitest";
import { readStudioFile, selectedPackage } from "./studio-package";
import codec from "./studio-codec.js";
const file=(data:Uint8Array)=>new File([Uint8Array.from(data)],"primjer.ductura");
it("keeps history opt-in, limits selection to one package and retries deterministically",async()=>{
  const all=await readStudioFile(file(await studioFixture())),other=await readStudioFile(file(await studioFixture()));
  expect(all[0]?.history?.length).toBe(2);
  const a=await selectedPackage(all.slice(0,1),false);
  const b=await selectedPackage(other.slice(0,1),false);
  expect(a.packageHash).toBe(b.packageHash);
  const result=await codec.readPackage(a.bytes);
  if (!result.ok) throw Error("not readable");
  expect(result.blocks).toHaveLength(1);
  expect(result.blocks[0]?.history).toBeNull();
  expect(result.blocks[0]?.assets).toHaveLength(0);
  await expect(selectedPackage([all[0]!,other[1]!],true)).rejects.toThrow();
});
it("never displays partial results or private copies",async()=>{
  const bytes=await studioFixture();bytes[65]=bytes[65]! ^ 1;
  await expect(readStudioFile(file(bytes))).rejects.toThrow(/oštećen/);
  for(const name of ["DUCTURA7","DUCTURA8"]) await expect(readStudioFile(file(new TextEncoder().encode(name)))).rejects.toThrow(/osobna kopija/);
});
