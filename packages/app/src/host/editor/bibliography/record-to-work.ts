import type {Editor} from "@tiptap/core";
import {MAX_DOCUMENT_SOURCES} from "../../../../../editor-core/src/document/document/schema.ts";
import type {ValidationError} from "../../../../../editor-core/src/document/document/validate.ts";
import {validateSources} from "../../../../../editor-core/src/document/document/validate-sources.ts";

export type Added="added"|"there"|"limit"|"invalid"|"locked";

export function inWork(editor:Editor,id:string):boolean{
  const list:unknown=editor.state.doc.attrs.sources;
  return Array.isArray(list)&&list.some(s=>(s as {id?:unknown}|null)?.id===id);
}

/** Writes an account record into the sources of a v5 work, as it is stored, so it can be cited and exported. */
export function addRecordToWork(editor:Editor,record:{id:string}):Added{
  if(editor.isDestroyed||!editor.isEditable||editor.view.composing)return "locked";
  if(inWork(editor,record.id))return "there";
  const held:unknown=editor.state.doc.attrs.sources;
  const list=Array.isArray(held)?held:[];
  if(list.length>=MAX_DOCUMENT_SOURCES)return "limit";
  const errors:ValidationError[]=[];
  validateSources([record],errors,5);
  if(errors.length)return "invalid";
  editor.view.dispatch(editor.state.tr.setDocAttribute("sources",[...list,{...record}]));
  return "added";
}
