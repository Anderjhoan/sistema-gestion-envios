import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatearFecha, formatearTasa, formatearUSD, formatearVES } from '../utils/formato';

const EMPRESA = {
  nombre: import.meta.env.VITE_EMPRESA_NOMBRE || 'Sistema de Envíos',
  rif: import.meta.env.VITE_EMPRESA_RIF || 'RIF: J-00000000-0',
  direccion: import.meta.env.VITE_EMPRESA_DIRECCION || 'Dirección fiscal no registrada',
  telefono: import.meta.env.VITE_EMPRESA_TELEFONO || 'Teléfono no registrado',
};

export default function FacturaPreview({ factura, onCerrar, formato = 'a4' }) {
  const [modo, setModo] = useState(formato);
  const esTicket = modo === 'ticket';
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

  useEffect(() => {
    const tituloOriginal = document.title;
    const tituloFactura = `Factura ${factura.correlativo}`;
    document.title = tituloFactura;
    const restaurar = () => { document.title = tituloOriginal; };
    const manejarTecla = (evento) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        onCerrarRef.current?.();
      }
    };
    window.addEventListener('afterprint', restaurar);
    window.addEventListener('keydown', manejarTecla);
    return () => {
      window.removeEventListener('afterprint', restaurar);
      window.removeEventListener('keydown', manejarTecla);
      document.title = tituloOriginal;
    };
  }, [factura.correlativo]);

  return createPortal(
    <div className="factura-overlay">
      <div className={`factura-preview factura-print ${esTicket ? 'factura-ticket' : ''}`}>
        <div className="factura-barra no-print" role="toolbar" aria-label="Acciones de la factura">
          <button
            type="button"
            className="boton-secundario"
            onClick={onCerrar}
            title="Volver a la vista anterior (Escape)"
          >
            ← Volver
          </button>
          <span className="factura-barra-espaciador" aria-hidden="true" />
          <button type="button" onClick={() => window.print()}>
            {esTicket ? 'Imprimir ticket' : 'Descargar PDF / Imprimir'}
          </button>
          <button
            type="button"
            className="boton-secundario"
            onClick={() => setModo(esTicket ? 'a4' : 'ticket')}
          >
            {esTicket ? 'Ver A4' : 'Ver ticket 80 mm'}
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cerrar</button>
        </div>

        <header className="factura-cabecera">
          <div className="factura-emisor">
            <h1>{EMPRESA.nombre}</h1>
            <p>{EMPRESA.rif}</p>
            <p>{EMPRESA.direccion}</p>
            <p>{EMPRESA.telefono}</p>
          </div>
          <div className="factura-identificacion">
            <span className="rastreo-etiqueta">Factura</span>
            <strong className="factura-correlativo">{factura.correlativo}</strong>
            <span className="texto-ayuda">{formatearFecha(factura.fecha_emision)}</span>
            <span className="texto-ayuda">Método de pago: {factura.metodo_pago}</span>
            {factura.referencia_pago && (
              <span className="texto-ayuda">Ref.: {factura.referencia_pago}</span>
            )}
          </div>
        </header>

        <div className="factura-datos">
          <div>
            <span className="rastreo-etiqueta">Remitente</span>
            <strong>{factura.paquete.remitente}</strong>
            {factura.paquete.remitente_cedula && (
              <span className="texto-ayuda">C.I.: {factura.paquete.remitente_cedula}</span>
            )}
          </div>
          <div>
            <span className="rastreo-etiqueta">Destinatario</span>
            <strong>{factura.paquete.destinatario}</strong>
          </div>
          <div>
            <span className="rastreo-etiqueta">Dirección de entrega</span>
            <strong>{factura.paquete.direccion}</strong>
          </div>
          <div>
            <span className="rastreo-etiqueta">Destino</span>
            <strong>{factura.paquete.destino_ciudad}</strong>
          </div>
        </div>

        <table className="factura-tabla">
          <colgroup>
            <col className="factura-col-descripcion" />
            <col className="factura-col-peso" />
            <col className="factura-col-tipo" />
            <col className="factura-col-monto" />
          </colgroup>
          <thead>
            <tr>
              <th>Descripción</th>
              <th>Peso</th>
              <th>Tipo</th>
              <th>Monto USD</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Servicio de envío — {factura.paquete.codigo}
                {factura.paquete.envio_codigo && ` (Despacho ${factura.paquete.envio_codigo})`}
              </td>
              <td>{Number(factura.paquete.peso).toFixed(2)} kg</td>
              <td>{factura.paquete.tipo}</td>
              <td>{formatearUSD(factura.subtotal_usd)}</td>
            </tr>
          </tbody>
        </table>

        <div className="factura-resumen-montos">
          <div><span>Subtotal</span><strong>{formatearUSD(factura.subtotal_usd)}</strong></div>
          <div><span>IVA ({Number(factura.porcentaje_iva)}%)</span><strong>{formatearUSD(factura.iva_usd)}</strong></div>
          <div className="total-destacado"><span>Total USD</span><strong>{formatearUSD(factura.total_usd)}</strong></div>
          <div className="factura-bimoneda">
            <span>
              Tasa BCV aplicada:{' '}
              <span className="factura-tasa-valor">
                Bs.&nbsp;{formatearTasa(factura.tasa_bcv)} / USD
              </span>
            </span>
            <strong className="factura-tasa-valor">{formatearVES(factura.total_ves)}</strong>
          </div>
          <p className="texto-ayuda">Tasa congelada al momento de la emisión.</p>
        </div>

        <footer className="factura-pie">
          <span>Emitido por: {factura.usuario_nombre || 'Sistema'}</span>
          <span>{formatearFecha(factura.fecha_emision)}</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
