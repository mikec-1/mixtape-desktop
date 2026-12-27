import { canonicalLink } from "./links.mjs";

export function soundCloudId(value) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  const id = String(value ?? "").trim().match(/^(?:sc:|soundcloud:tracks:)?([1-9]\d*)$/);
  return id ? "sc:" + id[1] : null;
}

export function soundCloudPath(value) {
  const text = String(value ?? "").trim();
  const path = text.replace(/^sc:/, "").replace(/^https?:\/\/(?:(?:www|m)\.)?soundcloud\.com\//i, "")
    .split(/[?#]/)[0].replace(/\/$/, "");
  if (!/^[\w-]+\/[\w-]+$/.test(path) || /^(?:sets|discover|tracks|search|you)\//i.test(path)) return null;
  return "sc:" + path.toLowerCase();
}

// A current permalink can be renamed or reused. Only contemporaneous evidence
// for the exact reviewed pair can bind a legacy decision to a numeric track.
export function soundCloudIndex(bindings = []) {
  const paths = new Map(), urls = new Map(), historical = new Map();
  const add = (map, k, v) => {
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(v);
  };
  const one = values => values?.size === 1 ? [...values][0] : null;
  const pair = (recording, path) => JSON.stringify([recording, path]);
  for (const b of bindings) {
    const id = soundCloudId(b.trackId), path = soundCloudPath(b.permalink);
    if (!id || !path) throw Error("Invalid SoundCloud binding");
    add(paths, path, id);
    if (b.reviewedRecording) add(historical, pair(b.reviewedRecording, path), id);
    else add(urls, id, path);
  }
  function reviewed(row) {
    if (!/^(?:sc:|soundcloud:tracks:|https?:\/\/(?:www\.|m\.)?soundcloud\.com\/)/i.test(row.source)) return row;
    const path = soundCloudPath(row.source);
    const id = soundCloudId(row.source) ?? (path && one(historical.get(pair(row.recording, path))));
    if (!id && !path) return row;
    return { ...row, source: id ?? path };
  }
  function listing(row) {
    const raw = String(row.source ?? "").trim();
    if (!raw.startsWith("sc:") && row.platform !== "sc" && !raw.startsWith("soundcloud:tracks:")
      && !/^https?:\/\/(?:www\.|m\.)?soundcloud\.com\//i.test(raw) && !String(row.urn).startsWith("soundcloud:tracks:")) return row;
    if (row.urn && !/^soundcloud:tracks:[1-9]\d*$/.test(row.urn)) return { ...row, identityConflict: true };
    const named = soundCloudPath(raw);
    const supplied = soundCloudPath(row.permalink_url ?? row.url);
    const path = named ?? supplied;
    if (named && supplied && named !== supplied) return { ...row, identityConflict: true };
    const ids = new Set([row.source, row.trackId, row.urn, row.id].map(soundCloudId).filter(Boolean));
    if (ids.size > 1 || (!ids.size && !path) || [row.source, row.trackId, row.id].some(i => typeof i === "number" && !Number.isSafeInteger(i))) return { ...row, identityConflict: true };
    const id = one(ids);
    const source = id ?? path;
    const known = paths.get(path);
    // Never guess the numeric ID of an old, permalink-only listing.
    const conflict = Boolean(known && (!id || known.size > 1 || !known.has(id)));
    return { ...row, source, platform: "sc", scPath: path, identityConflict: conflict,
      slug: row.slug ?? path?.slice(3).replace(/[/_-]+/g, " ") };
  }
  function link(source, observed = null) {
    const path = soundCloudPath(source) ?? one(urls.get(source));
    if (!path) {
      if (soundCloudId(source) && !urls.has(source) && soundCloudPath(observed)) return canonicalLink(soundCloudPath(observed));
      return canonicalLink(source);
    }
    const ids = paths.get(path);
    return ids && (ids.size > 1 || source === path) ? null : canonicalLink(path);
  }
  function blocked(sources) {
    const out = new Set(sources);
    for (const source of sources) {
      if (soundCloudId(source)) out.add(soundCloudId(source));
      const path = soundCloudPath(source);
      if (path) {
        out.add(path);
        for (const id of paths.get(path) ?? []) out.add(id);
      }
    }
    for (const [path, ids] of paths) if ([...ids].some(id => out.has(id))) out.add(path);
    return out;
  }
  function observing(rows) {
    const observed = [];
    for (const row of rows) {
      if (!row || (!row.url && !row.permalink_url && !row.trackId && !row.id && !row.urn)) continue;
      const entry = listing(row);
      const trackId = soundCloudId(entry.source);
      if (trackId && entry.scPath) observed.push({ trackId, permalink: entry.scPath });
    }
    return observed.length ? soundCloudIndex([...bindings, ...observed]) : api;
  }
  const api = { reviewed, listing, link, blocked, observing };
  return api;
}
