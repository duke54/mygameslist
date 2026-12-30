/** Names that differ only in upper and lower case, or in the space around them, are the same name. */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
