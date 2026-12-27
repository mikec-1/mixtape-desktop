// Listing pages are metadata references. They say nothing about playback rights.
export function canonicalLink(source) {
  const [platform, id] = String(source).split(/:(.*)/s);
  if (platform === "yt" && /^[\w-]{11}$/.test(id ?? "")) return "https://www.youtube.com/watch?v=" + id;
  if (platform === "sc" && /^[\w-]+\/[\w-]+$/.test(id ?? "")) return "https://soundcloud.com/" + id;
  if (platform === "ia" && /^[\w-][\w.-]*$/.test(id ?? "")) return "https://archive.org/details/" + id;
  return null;
}
