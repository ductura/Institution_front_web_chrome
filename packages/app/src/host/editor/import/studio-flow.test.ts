// @vitest-environment jsdom
import { studioFixture, testPng } from "../../../../e2e/studio-fixture";
import { File as LocalFile, Blob as LocalBlob } from "node:buffer";
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { canonicalToTiptapV4, createEditorExtensionsV4, tiptapToCanonicalV4 } from "@/editor";
import { confirmStudioImport, type StudioTransfer } from "./studio-client";
import { readStudioFile } from "./studio-package";
import { captureStudioTarget, insertStudio, preflightStudio } from "./studio-insert";
import codec from "./studio-codec.js";

it("six Studio kinds go through real client validation, editor, save model and one undo",async()=>{
  vi.stubGlobal("crypto",webcrypto);
  vi.stubGlobal("Blob",LocalBlob);
  vi.stubGlobal("createImageBitmap",async()=>{ throw Error("No canvas"); });
  const doc = "33333333-3333-4333-8333-333333333333";
  const editor = new Editor({element:document.createElement("div"), extensions:createEditorExtensionsV4(""),
    content:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Uvod"}]}]}});
  try {
    editor.view.updateState(editor.state.reconfigure({ plugins:editor.extensionManager.plugins }));
    const bytes=await studioFixture();
    const file = new LocalFile([Uint8Array.from(bytes)],"primjer.ductura") as unknown as File;
    const blocks = await readStudioFile(file);
    expect(blocks.map(b=>b.kind)).toEqual(["text","sketch","ink","model","code","image"]);
    const target=captureStudioTarget(editor);
    expect(preflightStudio(editor,target,"end",blocks)).toMatchObject({ok:true});
    const requests:string[]=[];
    const api = createApi({baseUrl:"https://ductura.example.invalid",fetchImpl:async(url,init)=>{
      const data=JSON.parse(String(init?.body));
      const path=String(url); requests.push(path);
      if (path.endsWith("/imports/studio")) {
        const input = await codec.readPackage(Uint8Array.from(Buffer.from(data.fileBase64,"base64")));
        if (!input.ok) throw Error("invalid");
        expect(input.blocks.every(b=>b.history===null)).toBe(true);
        return Response.json({importId:doc,packageHash:input.manifest.packageHash,acceptedIds:input.blocks.map(b=>b.id),skippedIds:[],repeated:false});
      }
      const picture=Uint8Array.from(Buffer.from(data.imageBase64,"base64"));
      const attachmentSha256=await codec.sha256(picture);
      return Response.json({attachmentId:webcrypto.randomUUID(),attachmentSha256,mediaType:"image/png",
        byteSize:picture.length,pixelWidth:288,pixelHeight:168,created:true});
    }});
    const receipt=await confirmStudioImport(doc,blocks,false,doc,api);
    expect(requests.length).toBe(5);
    expect(Object.keys(receipt.attachments)).toHaveLength(4);
    expect(insertStudio(editor,target,"end",blocks,receipt).ok).toBe(true);
    expect(tiptapToCanonicalV4(editor.getJSON()).ok).toBe(true);
    expect(editor.state.doc.textContent).toContain("Prozor gleda");
    expect(editor.state.doc.textContent).toContain("povrsina");
    expect(preflightStudio(editor,captureStudioTarget(editor),"end",blocks)).toMatchObject({accepted:[]});
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).toBe("Uvod");
  } finally { editor.destroy();vi.unstubAllGlobals(); }
});

it("retries the same receipt after loss, resumes an interrupted image transfer and reopens the saved document", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("Blob", LocalBlob);
  vi.stubGlobal("createImageBitmap", async () => { throw Error("No canvas"); });
  const doc = "33333333-3333-4333-8333-333333333333";
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(""),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Uvod" }] }] } });
  let reopened: Editor | undefined;
  try {
    const bytes = await studioFixture();
    const file = new LocalFile([Uint8Array.from(bytes)], "primjer.ductura") as unknown as File;
    const blocks = await readStudioFile(file);
    const packages: string[] = [], images: string[] = [];
    const api = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async (url, init) => {
      const body = JSON.parse(String(init?.body));
      if (String(url).endsWith("/imports/studio")) {
        packages.push(body.fileBase64);
        if (packages.length === 1) throw Error("Response lost");
        return Response.json({ importId: doc, packageHash: body.packageHash, acceptedIds: blocks.map(b => b.id),
          skippedIds: [], repeated: true });
      }
      const picture = Uint8Array.from(Buffer.from(body.imageBase64, "base64"));
      const attachmentSha256 = await codec.sha256(picture);
      images.push(attachmentSha256);
      if (images.length === 2) throw Error("Disconnected during image upload");
      return Response.json({ attachmentId: webcrypto.randomUUID(), attachmentSha256, mediaType: "image/png",
        byteSize: picture.length, pixelWidth: 288, pixelHeight: 168, created: true });
    } });
    const target = captureStudioTarget(editor);
    const progress: StudioTransfer = {};
    const retry = () => confirmStudioImport(doc, blocks, false, doc, api, progress);
    await expect(retry()).rejects.toThrow("potvrditi");
    expect(progress.checkpoint).toBeUndefined();
    await expect(retry()).rejects.toThrow("slike");
    expect(packages).toHaveLength(2);
    expect(packages[0]).toBe(packages[1]);
    expect(images).toHaveLength(2);
    expect(Object.keys(progress.checkpoint!.receipt.attachments)).toHaveLength(1);
    expect(editor.state.doc).toBe(target.doc);
    await expect(confirmStudioImport(doc, blocks.slice(1), false, doc, api, progress)).rejects.toThrow();
    await expect(confirmStudioImport(doc, blocks, false, "other-task", api, progress)).rejects.toThrow();
    await expect(confirmStudioImport("other-document", blocks, false, doc, api, progress)).rejects.toThrow();
    expect(images).toHaveLength(2);
    const receipt = await retry();
    expect(packages).toHaveLength(2);
    expect(images).toHaveLength(5);
    expect(images[1]).toBe(images[2]);
    expect(new Set(images).size).toBe(4);
    expect(progress.checkpoint).toBeUndefined();
    expect(insertStudio(editor, target, "end", blocks, receipt).ok).toBe(true);
    const saved = tiptapToCanonicalV4(editor.getJSON());
    if (!saved.ok) throw Error("invalid save model");
    const restored = JSON.parse(JSON.stringify(saved.doc));
    reopened = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(""),
      content: canonicalToTiptapV4(restored) });
    const after = tiptapToCanonicalV4(reopened.getJSON());
    if (!after.ok) throw Error("invalid restored model");
    expect(after.doc).toEqual(saved.doc);
    expect(preflightStudio(reopened, captureStudioTarget(reopened), "end", await readStudioFile(file)))
      .toEqual({ ok: true, accepted: [], skipped: blocks.map(b => b.id) });
  } finally { editor.destroy(); reopened?.destroy(); vi.unstubAllGlobals(); }
});

it("preserves wide PNGs, strips metadata, checks the stored hash and stops unsupported images before POST", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const decode = vi.fn(async () => { throw Error("No resizing permitted"); });
  vi.stubGlobal("createImageBitmap", decode);
  try {
    const doc = "33333333-3333-4333-8333-333333333333";
    const picture = async (width: number) => {
      const bytes = await codec.createPackage({
        blocks: [{kind:"image", title:"Tlocrt", data:{}, fromVariant:null, history:null,
          assets:[{name:"nacrt.png", type:"image/png", bytes:testPng(width,true)}]}],
        exportedAt:"2026-12-01T10:00:00.000Z", studioVersion:"12.0.0",
      });
      return readStudioFile(new LocalFile([Uint8Array.from(bytes)],"tlocrt.ductura") as unknown as File);
    };
    const accepted = await picture(2001);
    const sent: string[] = [];
    let wrong = true;
    const canonical = testPng(2001, false);
    const sha = await codec.sha256(canonical);
    const api = createApi({baseUrl:"https://ductura.example.invalid",fetchImpl:async(url, init) => {
      const body = JSON.parse(String(init?.body));
      sent.push(String(url));
      if (String(url).endsWith("/imports/studio")) {
        return Response.json({importId:doc, packageHash:body.packageHash, acceptedIds:[accepted[0]!.id], skippedIds:[], repeated:false});
      }
      expect(body.imageBase64).toBe(Buffer.from(canonical).toString("base64"));
      return Response.json({attachmentId:doc,attachmentSha256:wrong ? "0".repeat(64) : sha,mediaType:"image/png",
        byteSize:canonical.length,pixelWidth:2001,pixelHeight:1,created:true});
    }});
    await expect(picture(20001).then(b=>confirmStudioImport(doc,b,false,doc,api))).rejects.toThrow("Smanji");
    expect(sent).toHaveLength(0);
    const task: StudioTransfer = {};
    await expect(confirmStudioImport(doc,accepted,false,doc,api,task)).rejects.toThrow("prijenos slike");
    wrong = false;
    const result = await confirmStudioImport(doc,accepted,false,doc,api,task);
    expect(result.attachments[accepted[0]!.id]?.attachmentSha256).toBe(sha);
    expect(sent).toHaveLength(3);
    expect(decode).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});
