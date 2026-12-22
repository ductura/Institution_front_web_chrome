import { notFound } from "next/navigation";

import MessagesPage from "../../../../src/host/poruke/MessagesPage";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Everyone signed in: one conversation of "Poruke" (PORUKE-WEB). A malformed id is the same "not found" as an unknown one. */
export default async function Page({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  if (!uuid.test(conversationId)) notFound();
  return <MessagesPage conversationId={conversationId.toLowerCase()} />;
}
