import { useCallback, useEffect, useRef } from 'react';

/** Devuelve una función estabilizada que retrasa la ejecución `espera` ms. */
export default function useDebouncedCallback(fn, espera = 350) {
  const temporizador = useRef(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => () => window.clearTimeout(temporizador.current), []);

  return useCallback((...args) => {
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => fnRef.current(...args), espera);
  }, [espera]);
}
