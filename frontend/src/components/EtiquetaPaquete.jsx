import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { rectangulosCode39 } from '../utils/codigoBarras';

const EMPRESA = import.meta.env.VITE_EMPRESA_NOMBRE || 'Sistema de Envíos';

export default function EtiquetaPaquete({ paquete, onCerrar }) {
  useEffect(() => {
    const titulo = document.title;
    document.title = `Etiqueta ${paquete.codigo}`;
    const restaurar = () => { document.title = titulo; };
    window.addEventListener('afterprint', restaurar);
    return () => {
      window.removeEventListener('afterprint', restaurar);
      document.title = titulo;
    };
  }, [paquete.codigo]);

  const { rects, anchoTotal } = rectangulosCode39(paquete.codigo, 30);

  return createPortal(
    <div className="factura-overlay impresion-overlay">
      <div className="impresion-doc etiqueta-paquete">
        <div className="factura-barra no-print">
          <button type="button" onClick={() => window.print()}>Imprimir etiqueta</button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cerrar</button>
        </div>
        <header className="etiqueta-cabecera">
          <strong>{EMPRESA}</strong>
          <span className="rastreo-etiqueta">Guía de envío</span>
        </header>
        <div className="etiqueta-codigo">
          <svg
            viewBox={`0 0 ${anchoTotal} 30`}
            width="100%"
            height="30"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Código de barras ${paquete.codigo}`}
          >
            {rects.map((r, i) => (
              <rect key={i} x={r.x} y="0" width={r.ancho} height={r.alto} fill="#000" />
            ))}
          </svg>
          <strong>{paquete.codigo}</strong>
        </div>
        {paquete.envio_codigo && (
          <p className="etiqueta-despacho">Despacho: {paquete.envio_codigo}</p>
        )}
        <div className="etiqueta-datos">
          <div>
            <span className="rastreo-etiqueta">Destinatario</span>
            <strong>{paquete.destinatario}</strong>
          </div>
          <div>
            <span className="rastreo-etiqueta">Dirección</span>
            <strong>{paquete.direccion}</strong>
          </div>
          <div>
            <span className="rastreo-etiqueta">Destino</span>
            <strong>{paquete.destino_ciudad}</strong>
          </div>
          <div className="etiqueta-fila">
            <span><span className="rastreo-etiqueta">Remitente</span> {paquete.remitente}</span>
            <span><span className="rastreo-etiqueta">Peso</span> {Number(paquete.peso).toFixed(2)} kg</span>
            <span><span className="rastreo-etiqueta">Tipo</span> {paquete.tipo}</span>
          </div>
        </div>
        <footer className="etiqueta-pie">
          Rastrea tu envío con el código mostrado · Sistema de Envíos
        </footer>
      </div>
    </div>,
    document.body,
  );
}
