// Revision plans from Institution_server API 1.357.0.
export type RevisionPlanOperations = {
  "work.revision-plans.get": {
    params: { "documentId": string };
    query: { "sources"?: "1" };
    body: undefined;
    success: { status: 200; body: { "linked"?: true; "plans": ({ "id": string; "revision": number; "createdAt": string; "items": ({ "id": string; "position": number; "text": string; "nodeId": string | null; "threadId"?: string; "steps": ({ "seq": number; "kind": "response" | "decision"; "state": "revised" | "kept" | "accepted" | "returned"; "text": string | null; "createdAt": string })[] })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.revision-plans.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "revision": number; "items": ({ "text": string; "threadId"?: string; "nodeId"?: string | null })[] };
    success: { status: 201; body: { "id": string; "revision": number; "createdAt": string; "items": ({ "id": string; "position": number; "text": string; "nodeId": string | null; "threadId"?: string; "steps": ({ "seq": number; "kind": "response" | "decision"; "state": "revised" | "kept" | "accepted" | "returned"; "text": string | null; "createdAt": string })[] })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.revision-plan-steps.post": {
    params: { "documentId": string; "planId": string; "itemId": string };
    query: undefined;
    body: { "kind": "response" | "decision"; "state": "revised" | "kept" | "accepted" | "returned"; "text"?: string };
    success: { status: 201; body: { "seq": number; "kind": "response" | "decision"; "state": "revised" | "kept" | "accepted" | "returned"; "text": string | null; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
};
