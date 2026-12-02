import type { createApi } from "@/client/api";
import { postViaApi } from "@/client/work-attachments";
import { uploadImage } from "@/components/editor/rich/table-image/attachment";

export function uploadWorkImage(attachmentClient: ReturnType<typeof createApi>, assignmentId: string, image: Blob) {
  return uploadImage(image, postViaApi(attachmentClient, assignmentId));
}
