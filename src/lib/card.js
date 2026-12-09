// Layout for the "Now spinning" share card: pure text fitting, so it can be tested without a canvas.

function clip(line, measure, maxWidth, force) {
  if (!force && measure(line) <= maxWidth) return { text: line, cut: false };
  let s = line;
  while (s.length > 1 && measure(`${s}…`) > maxWidth) s = s.slice(0, -1);
  return { text: `${s.trimEnd()}…`, cut: true };
}

/** Lines no wider than maxWidth, at most maxLines; `cut` says whether anything had to be trimmed. */
function layout(text, measure, maxWidth, maxLines) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (!cur || measure(next) <= maxWidth) { cur = next; continue; }
    lines.push(cur);
    cur = word;
    if (lines.length === maxLines) break;
  }
  const overflow = lines.length === maxLines; // words left over with no line to put them on
  if (!overflow && cur) lines.push(cur);
  const out = lines.map((l, i) => clip(l, measure, maxWidth, overflow && i === lines.length - 1));
  return { lines: out.map((o) => o.text), cut: out.some((o) => o.cut) };
}

export const wrapText = (text, measure, maxWidth, maxLines = 2) => layout(text, measure, maxWidth, maxLines).lines;

/**
 * The biggest size (from `sizes`, biggest first) at which the title fits in maxLines without
 * trimming; failing that, the smallest size, trimmed with …. measureAt(text, size) gives a width.
 */
export function fitTitle(text, measureAt, maxWidth, sizes, maxLines = 2) {
  for (const size of sizes) {
    const { lines, cut } = layout(text, (s) => measureAt(s, size), maxWidth, maxLines);
    if (!cut) return { size, lines };
  }
  const size = sizes.at(-1);
  return { size, lines: wrapText(text, (s) => measureAt(s, size), maxWidth, maxLines) };
}

export function cardFileName(track) {
  const slug = String(track?.name ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `needledrop-${slug || 'now-spinning'}.png`;
}
