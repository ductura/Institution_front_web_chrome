"use client";
import {lazy,Suspense,useState} from "react";
import {Button} from "@ductura/ui";
import type {Editor} from "@tiptap/core";

// Loaded on demand: the list and the fields of every type stay out of the editor's first load.
const Panel=lazy(()=>import("./SourceRecordsPanel").catch(()=>({default:Unavailable})));
function Unavailable(){return <p role="status">Popis zasad nije dostupan.</p>;}

// `work` is the editor of a v5 work: only it can hold every type, so only there is "Dodaj u rad" offered.
export function SourceRecords(props:{assignmentId:string;editable:boolean;work?:Editor|undefined}){
 const [open,set]=useState(false);
 const closed=<Button tone="quiet" disabled={open} onClick={()=>set(true)}>Izvori na računu</Button>;
 return open?<Suspense fallback={closed}><Panel {...props}/></Suspense>:<div>{closed}</div>;
}
