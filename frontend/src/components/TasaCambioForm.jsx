import { useState } from 'react';
import { formatearFecha, formatearTasa } from '../utils/formato';

export default function TasaCambioForm({ tasa, esAdmin, onGuardar, onSincronizar, onCancelar, cargando, error = '' }) {
  const [valor, setValor] = useState(tasa?.tasa_bs_por_usd ? String(tasa.tasa_bs_por_usd) : '');
  const [errorLocal, setErrorLocal] = useState('');

  function guardar(evento) {
    evento.preventDefault();
    const numero = Number(valor);
    if (!valor || !Number.isFinite(numero) || numero <= 0 || numero > 1000000) {
      setErrorLocal('Ingresa una tasa mayor que 0 y menor que 1.000.000');
      return;
    }
    setErrorLocal('');
    onGuardar(numero);
  }

  return (
    <form className="modal-form" onSubmit={guardar}>
      <div className="tasa-actual">
        <span className="rastreo-etiqueta">Tasa vigente</span>
        <strong>
          {tasa?.configurada ? `Bs. ${formatearTasa(tasa.tasa_bs_por_usd)} / USD` : 'Sin tasa configurada'}
        </strong>
        {tasa?.configurada && (
          <span className="texto-ayuda">
            {tasa.fuente === 'api' ? 'Fuente oficial BCV' : 'Registro manual'} · {formatearFecha(tasa.fecha_actualizacion)}
          </span>
        )}
      </div>

      {esAdmin && (
        <div className="campo-form">
          <label htmlFor="tasa-valor">Nueva tasa (Bs. por USD)</label>
          <input
            id="tasa-valor"
            type="number"
            step="0.0001"
            min="0.0001"
            max="1000000"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
          />
        </div>
      )}

      {tasa?.advertencia && <p className="error-mensaje" role="alert">{tasa.advertencia}</p>}
      {(errorLocal || error) && <p className="error-mensaje" role="alert">{errorLocal || error}</p>}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onSincronizar} disabled={cargando}>
          Sincronizar desde API
        </button>
        {esAdmin && (
          <button type="submit" disabled={cargando}>
            {cargando ? 'Guardando...' : 'Guardar tasa'}
          </button>
        )}
        <button type="button" className="boton-secundario" onClick={onCancelar}>
          Cerrar
        </button>
      </div>
    </form>
  );
}
