import { IconoEditar, IconoSincronizar } from './Iconos';
import { formatearFecha, formatearTasa } from '../utils/formato';

export default function IndicadorTasaBCV({ tasa, esAdmin, onAbrir, onSincronizar, cargando }) {
  return (
    <div className="indicador-tasa">
      <div className="tasa-info">
        <span className={`tasa-badge ${tasa?.configurada ? '' : 'tasa-badge-inactiva'}`}>
          <span className="tasa-punto" aria-hidden="true" />
          BCV
        </span>
        <strong className="tasa-valor">
          {tasa?.configurada ? `Bs. ${formatearTasa(tasa.tasa_bs_por_usd)} / USD` : 'Sin tasa configurada'}
        </strong>
        {tasa?.configurada && (
          <span className="tasa-fecha">{formatearFecha(tasa.fecha_actualizacion)}</span>
        )}
      </div>
      <div className="tasa-acciones">
        {esAdmin && (
          <button type="button" className="boton-secundario" onClick={onAbrir}>
            <IconoEditar />
            Editar
          </button>
        )}
        <button type="button" className="boton-secundario" onClick={onSincronizar} disabled={cargando}>
          <IconoSincronizar />
          {cargando ? '...' : 'Sincronizar'}
        </button>
      </div>
    </div>
  );
}
