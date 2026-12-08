import { useCallback, useEffect, useRef } from 'react';

/**
 * Devuelve `nuevaSenal()` que cancela la petición anterior. Úsalo en un
 * useEffect de carga: `const senal = nuevaSenal(); api.get(..., { signal: senal })`.
 * Las peticiones canceladas se ignoran en el catch de la vista.
 */
export default function usePeticionCancelable() {
  const controlador = useRef(null);

  useEffect(() => () => controlador.current?.abort(), []);

  return useCallback(() => {
    controlador.current?.abort();
    controlador.current = new AbortController();
    return controlador.current.signal;
  }, []);
}
