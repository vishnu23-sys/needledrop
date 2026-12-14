// What the custom cursor should say while it's over something in a 3D scene (a crate, a cover).
// DOM elements use a data-cursor attribute instead; the 3D scenes can't, so they call this.
export function hoverCursor(label) {
  document.body.style.cursor = label ? 'pointer' : '';
  if (label) document.body.dataset.cursor = label;
  else delete document.body.dataset.cursor;
}
