// A standard material that recompiles when its texture arrives or changes.
// (three.js won't add a map to an already-compiled material on its own.)
// A ref passed in (React 19 passes refs as props) gets the material too.
import { useCallback, useLayoutEffect, useRef } from 'react';

export default function MapMaterial({ map, ref: outer, ...props }) {
  const ref = useRef();
  useLayoutEffect(() => { if (ref.current) ref.current.needsUpdate = true; }, [map]);
  const setRef = useCallback((m) => {
    ref.current = m;
    if (typeof outer === 'function') outer(m);
    else if (outer) outer.current = m;
  }, [outer]);
  return <meshStandardMaterial ref={setRef} map={map ?? null} {...props} />;
}
