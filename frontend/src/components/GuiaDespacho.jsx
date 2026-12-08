import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatearFecha } from '../utils/formato';

const EMPRESA = import.meta.env.VITE_EMPRESA_NOMBRE || 'Sistema de Envíos';

export default function GuiaDespacho({ envio, onCerrar }) {
  useEffect(() => {
    const titulo = document.title;
    document.title = `Guía ${envio.codigo}`;
    const restaurar = () => { document.title = titulo; };
    window.addEventListener('afterprint', restaurar);
    return () => {
      window.removeEventListener('afterprint', restaurar);
      document.title = titulo;
    };
  }, [envio.codigo]);

  return createPortal(
    <div className="factura-overlay impresion-overlay">
      <div className="impresion-doc guia-despacho factura-print">
        <div className="factura-barra no-print">
          <button type="button" onClick={() => window.print()}>Imprimir guía</button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cerrar</button>
        </div>
        <header className="guia-cabecera">
          <div>
            <h1>{EMPRESA}</h1>
            <span className="rastreo-etiqueta">Guía de despacho</span>
          </div>
          <div>
            <strong className="guia-codigo">{envio.codigo}</strong>
            <span className="texto-ayuda">{formatearFecha(envio.fecha_creacion)}</span>
          </div>
        </header>
        <div className="guia-resumen">
          <span><span className="rastreo-etiqueta">Paquetes</span> {envio.cantidad_paquetes}</span>
          <span><span className="rastreo-etiqueta">Peso total</span> {Number(envio.peso_total).toFixed(2)} kg</span>
          <span><span className="rastreo-etiqueta">Distancia</span> {envio.distancia_km ? `${envio.distancia_km} km` : '—'}</span>
          <span><span className="rastreo-etiqueta">Origen</span> {envio.origen_texto || 'Sede'}</span>
          {envio.descripcion && <span><span className="rastreo-etiqueta">Ruta</span> {envio.descripcion}</span>}
        </div>
        <table className="factura-tabla">
          <thead>
            <tr>
              <th>#</th><th>Código</th><th>Destinatario</th><th>Destino</th><th>Peso</th><th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {(envio.paquetes || []).map((p, i) => (
              <tr key={p.id}>
                <td>{i + 1}</td>
                <td>{p.codigo}</td>
                <td>{p.destinatario}</td>
                <td>{p.destino_ciudad}</td>
                <td>{Number(p.peso).toFixed(2)}</td>
                <td>{p.estado}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {envio.notas && <p className="texto-ayuda">Notas: {envio.notas}</p>}
        <footer className="guia-firmas">
          <span>Preparado por: ______________________</span>
          <span>Recibido por: ______________________</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
