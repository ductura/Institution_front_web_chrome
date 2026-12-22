// PORUKE-WEB: where the conversations live, for everyone signed in (any role of the institution).
export const MESSAGES_PATH = "/poruke";

/** The page of one conversation (the bell's line leads here). */
export const conversationPath = (conversationId: string): string => `${MESSAGES_PATH}/${encodeURIComponent(conversationId)}`;
