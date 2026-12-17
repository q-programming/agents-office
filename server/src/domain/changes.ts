/** Agent ids touched by one state mutation, used to build client patches. */
export interface Changes {
  upsert: Set<string>;
  removed: Set<string>;
}

export function emptyChanges(): Changes {
  return { upsert: new Set<string>(), removed: new Set<string>() };
}
