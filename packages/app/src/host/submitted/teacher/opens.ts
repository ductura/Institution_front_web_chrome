/**
 * A submitted work opens in the reader. An address that asks for anything else (a conversation, Studio, the criteria, a
 * session of the process) opens the mentor's view, which holds those tools.
 */
export const opensReader = ({ search, hash }: Pick<Location, "search" | "hash">): boolean =>
  new URLSearchParams(search).get("prikaz") === "predano" || (search === "" && hash === "");
