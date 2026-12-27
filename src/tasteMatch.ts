import type { Profile, PublicProfile } from "./account";

// Compare only lists both people show. A snapshot can still contain hidden widgets.
export function tasteMatch(mine: Profile | undefined, other: PublicProfile | null | undefined, history: boolean) {
  const theirs = other?.profile;
  if (!history || other?.blocked || !mine?.snap || !theirs?.snap) return;
  const visible = (key: string) => mine.widgets?.includes(key) && theirs.widgets?.includes(key);
  const top = visible("top") && compare(mine.snap.top, theirs.snap.top);
  const repeat = visible("repeat") && compare(mine.snap.repeat, theirs.snap.repeat);
  if (!top && !repeat) return;
  // Count each shared pick on both sides so the percentage is the same for either listener.
  const left = (top ? top.left : 0) + (repeat ? repeat.left : 0);
  const right = (top ? top.right : 0) + (repeat ? repeat.right : 0);
  const shared = (top ? top.shared.length : 0) + (repeat ? repeat.shared.length : 0);
  const percent = Math.min(left, right) >= 3 ? Math.round(200 * shared / (left + right)) : undefined;
  return { percent, top: top || undefined, repeat: repeat || undefined };
}

// Names can collide and local files get temporary IDs when shared.
function compare<T extends { id?: string }>(mine: T[], theirs: T[]) {
  const stable = (item: T) => item.id?.trim() && !/^(jam-)?file:/.test(item.id);
  const ids = new Set(mine?.slice(0, 5).filter(stable).map(item => item.id));
  const list = theirs?.slice(0, 5).filter(stable);
  if (!ids.size || !list?.length) return;
  const unique = list.filter((item, i) => list.findIndex(x => x.id === item.id) === i);
  return { left: ids.size, right: unique.length, shared: unique.filter(item => ids.has(item.id)), suggestion: unique.find(item => !ids.has(item.id)) };
}
