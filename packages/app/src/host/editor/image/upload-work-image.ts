import type { createApi } from "@/client/api";
import { postViaApi } from "@/client/work-attachments";
import { sendImage, uploadImage, type Ready } from "@/components/editor/rich/table-image/attachment";

export function uploadWorkImage(attachmentClient: ReturnType<typeof createApi>, assignmentId: string, image: Blob) {
  return uploadImage(image, postViaApi(attachmentClient, assignmentId));
}

/** SL-1: the bytes the dialog has already prepared and shown the size of. */
export function sendWorkImage(attachmentClient: ReturnType<typeof createApi>, assignmentId: string, ready: Ready) {
  return sendImage(ready, postViaApi(attachmentClient, assignmentId));
}
