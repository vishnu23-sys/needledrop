// A standard material that recompiles when its texture arrives or changes.
// (three.js won't add a map to an already-compiled material on its own.)
import { useLayoutEffect, useRef } from 'react';

export default function MapMaterial({ map, ...props }) {
  const ref = useRef();
  useLayoutEffect(() => { if (ref.current) ref.current.needsUpdate = true; }, [map]);
  return <meshStandardMaterial ref={ref} map={map ?? null} {...props} />;
}
