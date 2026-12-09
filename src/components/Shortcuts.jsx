// Every keyboard shortcut in one place. Press ? anywhere (or pick it from your name menu).
import { useStore } from '../store.js';

const GROUPS = [
  ['Anywhere', [
    [['Space'], 'Play / pause'],
    [['Shift', '→'], 'Next song'],
    [['Shift', '←'], 'Previous song'],
    [['S'], 'Shuffle on / off'],
    [['M'], 'Pop out the mini player'],
    [['L'], 'Like the song (in the mini player)'],
    [['R'], 'Repeat: off, crate, song'],
    [['?'], 'This list'],
  ]],
  ['Now playing', [
    [['T'], 'Tap along to the beat (4+ taps) to make the sky move with it'],
    [['F'], 'Flip the sleeve'],
    [['C'], 'Make a “now spinning” card to share'],
  ]],
  ['Record room', [
    [['Scroll'], 'Walk the aisle'],
    [['↑', '↓'], 'One row at a time'],
    [['Click'], 'Dig through a crate'],
  ]],
  ['In a crate', [
    [['Mouse ↕'], 'Move the mouse up or down over the crate to flip records'],
    [['↑', '↓'], 'One record at a time'],
    [['Enter'], 'Play from this record'],
    [['Q'], 'Add it to the queue'],
    [['Esc'], 'Back to the room'],
  ]],
  ['All crates', [
    [['↑', '↓'], 'Move through your crates'],
    [['Enter'], 'Dig in'],
  ]],
];

export default function Shortcuts() {
  const open = useStore((s) => s.help);
  const set = useStore((s) => s.set);
  if (!open) return null;
  return (
    <div className="keys" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={() => set({ help: false })}>
      <div className="keys-card" onClick={(e) => e.stopPropagation()}>
        <header>
          <p className="eyebrow">Keyboard shortcuts</p>
          <button className="ghost" onClick={() => set({ help: false })}>Close <kbd>Esc</kbd></button>
        </header>
        <div className="keys-groups">
          {GROUPS.map(([title, rows]) => (
            <section key={title}>
              <h3>{title}</h3>
              <dl>
                {rows.map(([keys, what]) => (
                  <div key={what} className="keys-row">
                    <dt>{keys.map((k, i) => <kbd key={i}>{k}</kbd>)}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
