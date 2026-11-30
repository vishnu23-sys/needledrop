// The songs inside a crate, for peeking without opening it. Waits a moment so sweeping the
// mouse across many crates doesn't fire a request for each one. Results are cached by loadRecords.
import { useEffect, useState } from 'react';
import { loadRecords } from '../library.js';

export function useRecords(crate, delay = 140) {
  const [res, setRes] = useState({ id: null, tracks: null, error: null });
  useEffect(() => {
    if (!crate) return;
    let live = true;
    const t = setTimeout(() => {
      loadRecords(crate)
        .then((tracks) => live && setRes({ id: crate.id, tracks, error: null }))
        .catch((e) => live && setRes({ id: crate.id, tracks: null, error: e.message }));
    }, delay);
    return () => { live = false; clearTimeout(t); };
  }, [crate, delay]);
  const fresh = res.id === crate?.id;
  return { tracks: fresh ? res.tracks : null, error: fresh ? res.error : null, loading: !!crate && !fresh };
}
