import { useEffect, useId, useRef } from 'react';
import { IconoCerrar } from './Iconos';

export default function Modal({ titulo, className = '', onCerrar, children, alertdialog = false }) {
  const tituloId = useId();
  const cerrarRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

  useEffect(() => {
    const anterior = document.activeElement;
    const desbordamiento = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrarRef.current?.focus();

    function manejarTecla(evento) {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        onCerrarRef.current?.();
      }
    }
    document.addEventListener('keydown', manejarTecla, true);
    return () => {
      document.removeEventListener('keydown', manejarTecla, true);
      document.body.style.overflow = desbordamiento;
      if (anterior instanceof HTMLElement) anterior.focus();
    };
  }, []);

  return (
    <div className="modal-overlay" onMouseDown={onCerrar}>
      <div
        className={`modal-contenido ${className}`.trim()}
        role={alertdialog ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={tituloId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-cabecera">
          <h2 id={tituloId}>{titulo}</h2>
          <button
            ref={cerrarRef}
            type="button"
            className="boton-cerrar"
            onClick={onCerrar}
            aria-label="Cerrar"
          >
            <IconoCerrar tamaño={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
