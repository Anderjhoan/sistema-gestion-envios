import { useState } from 'react';
import { METODOS_PAGO_POR_MONEDA } from '../services/facturasService';
import { calcularMontos, formatearUSD, formatearVES } from '../utils/formato';

const EFECTIVO = ['Efectivo', 'Efectivo USD', 'Efectivo Bs.'];

export default function FacturaForm({ paquete, tasa, onSubmit, onCancelar, cargando, error }) {
  const [moneda, setMoneda] = useState('USD');
  const [metodoPago, setMetodoPago] = useState(METODOS_PAGO_POR_MONEDA.USD[0]);
  const [porcentajeIva, setPorcentajeIva] = useState(16);
  const [referencia, setReferencia] = useState('');
  const [errorLocal, setErrorLocal] = useState('');

  const montos = calcularMontos(paquete.costo, porcentajeIva, tasa?.tasa_bs_por_usd ?? 0);
  const sinTasa = !tasa?.configurada;
  const requiereReferencia = !EFECTIVO.includes(metodoPago);

  function cambiarMoneda(valor) {
    const opciones = METODOS_PAGO_POR_MONEDA[valor];
    setMoneda(valor);
    setMetodoPago(opciones[0]);
    setErrorLocal('');
  }

  function manejarSubmit(evento) {
    evento.preventDefault();
    if (requiereReferencia && referencia.trim().length < 3) {
      setErrorLocal('Indique la referencia de pago (mínimo 3 caracteres).');
      return;
    }
    setErrorLocal('');
    onSubmit({
      metodo_pago: metodoPago,
      porcentaje_iva: porcentajeIva,
      referencia_pago: requiereReferencia ? referencia.trim() : null,
    });
  }

  return (
    <form className="modal-form factura-form" onSubmit={manejarSubmit}>
      <div className="factura-resumen">
        <div><span className="rastreo-etiqueta">Paquete</span><strong>{paquete.codigo}</strong></div>
        <div>
          <span className="rastreo-etiqueta">Remitente</span>
          <strong>{paquete.remitente}</strong>
          {paquete.remitente_cedula && (
            <span className="texto-ayuda">C.I.: {paquete.remitente_cedula}</span>
          )}
        </div>
        <div><span className="rastreo-etiqueta">Destinatario</span><strong>{paquete.destinatario}</strong></div>
        <div><span className="rastreo-etiqueta">Destino</span><strong>{paquete.destino_ciudad}</strong></div>
        <div><span className="rastreo-etiqueta">Costo</span><strong>{formatearUSD(paquete.costo)}</strong></div>
      </div>

      {sinTasa && (
        <p className="error-mensaje" role="alert">
          No hay tasa BCV configurada. Configúrala antes de emitir la factura.
        </p>
      )}

      <div className="fila-form">
        <div className="campo-form">
          <label htmlFor="f-moneda">Moneda de pago</label>
          <select
            id="f-moneda"
            value={moneda}
            onChange={(evento) => cambiarMoneda(evento.target.value)}
          >
            <option value="USD">Dólares (USD)</option>
            <option value="VES">Bolívares (Bs.)</option>
          </select>
        </div>
        <div className="campo-form">
          <label htmlFor="f-metodo">Método de pago</label>
          <select
            id="f-metodo"
            value={metodoPago}
            onChange={(evento) => setMetodoPago(evento.target.value)}
          >
            {METODOS_PAGO_POR_MONEDA[moneda].map((metodo) => (
              <option key={metodo} value={metodo}>{metodo}</option>
            ))}
          </select>
        </div>
        <div className="campo-form">
          <label htmlFor="f-iva">IVA</label>
          <select
            id="f-iva"
            value={porcentajeIva}
            onChange={(evento) => setPorcentajeIva(Number(evento.target.value))}
          >
            <option value={0}>0% (exento)</option>
            <option value={16}>16%</option>
          </select>
        </div>
      </div>

      {requiereReferencia && (
        <div className="campo-form factura-referencia">
          <label htmlFor="f-referencia">Referencia de pago (obligatoria)</label>
          <input
            id="f-referencia"
            maxLength={50}
            required
            placeholder="Nro. de referencia / comprobante"
            value={referencia}
            onChange={(evento) => setReferencia(evento.target.value)}
          />
        </div>
      )}

      <div className="factura-totales">
        <div className="fila-totales">
          <div><span>Subtotal</span><strong>{formatearUSD(montos.subtotal)}</strong></div>
          <div><span>IVA ({porcentajeIva}%)</span><strong>{formatearUSD(montos.iva)}</strong></div>
        </div>
        <div className="total-destacado"><span>Total USD</span><strong>{formatearUSD(montos.totalUsd)}</strong></div>
        <div className="total-ves"><span>Total Bs. (tasa {tasa?.tasa_bs_por_usd ?? '—'})</span><strong>{formatearVES(montos.totalVes)}</strong></div>
      </div>

      {(errorLocal || error) && (
        <p className="error-mensaje" role="alert">{errorLocal || error}</p>
      )}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCancelar}>Cancelar</button>
        <button type="submit" disabled={cargando || sinTasa}>
          {cargando ? 'Emitiendo...' : 'Emitir factura'}
        </button>
      </div>
    </form>
  );
}
