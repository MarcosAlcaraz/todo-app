/** Longest title quoted inside a notice. */
export const NOTICE_TITLE_MAX = 40;

/** The title cut for a notice («Comprar pan y…»), at a word when there is one near the end. */
export function shortTitle(title: string, max = NOTICE_TITLE_MAX): string {
  const chars = [...title];
  if (chars.length <= max) return title;
  // One character more than fits: a space there means the last word is whole.
  const room = chars.slice(0, max).join('');
  const space = room.lastIndexOf(' ');
  const cut = space > room.length / 2 ? room.slice(0, space) : chars.slice(0, max - 1).join('');
  return `${cut.trimEnd()}…`;
}
