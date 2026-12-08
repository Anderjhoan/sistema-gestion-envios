import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconoCerrar, IconoVerificar } from './Iconos';

const ToastContext = createContext(null);
const DURACION = 4500;
const MAXIMO = 3;

export function ToastProvider({ children }) {
  const [avisos, setAvisos] = useState([]);
  const contador = useRef(0);
  const temporizadores = useRef(new Map());

  const cerrar = useCallback((id) => {
    window.clearTimeout(temporizadores.current.get(id));
    temporizadores.current.delete(id);
    setAvisos((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const mostrar = useCallback((mensaje, tipo = 'exito') => {
    if (!mensaje) return;
    const id = ++contador.current;
    setAvisos((prev) => [...prev.slice(-(MAXIMO - 1)), { id, mensaje, tipo }]);
    temporizadores.current.set(id, window.setTimeout(() => cerrar(id), DURACION));
  }, [cerrar]);

  useEffect(() => {
    const mapa = temporizadores.current;
    return () => mapa.forEach((t) => window.clearTimeout(t));
  }, []);

  const exito = useCallback((mensaje) => mostrar(mensaje, 'exito'), [mostrar]);
  const error = useCallback((mensaje) => mostrar(mensaje, 'error'), [mostrar]);
  const info = useCallback((mensaje) => mostrar(mensaje, 'info'), [mostrar]);

  return (
    <ToastContext.Provider value={{ exito, error, info }}>
      {children}
      {createPortal(
        <div className="toast-contenedor" role="region" aria-label="Notificaciones">
          {avisos.map((aviso) => (
            <div
              key={aviso.id}
              className={`toast toast-${aviso.tipo}`}
              role={aviso.tipo === 'error' ? 'alert' : 'status'}
            >
              <span className="toast-icono" aria-hidden="true">
                {aviso.tipo === 'error' ? '!' : <IconoVerificar tamaño={16} />}
              </span>
              <span className="toast-mensaje">{aviso.mensaje}</span>
              <button
                type="button"
                className="toast-cerrar"
                onClick={() => cerrar(aviso.id)}
                aria-label="Cerrar notificación"
              >
                <IconoCerrar tamaño={14} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const contexto = useContext(ToastContext);
  if (!contexto) return { exito: () => {}, error: () => {}, info: () => {} };
  return contexto;
}
