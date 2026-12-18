/** Code-unit order, matching the API's `COLLATE "C"` ordering of `position`. */
export const byPosition = (a: { position: string }, b: { position: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/** Merges `incoming` into `prev` by id (incoming wins), so a task never appears twice. */
export const mergeById = <T extends { id: string }>(prev: T[] | null, incoming: T[]): T[] => {
  const byId = new Map((prev ?? []).map((x) => [x.id, x]));
  for (const x of incoming) byId.set(x.id, x);
  return [...byId.values()];
};
