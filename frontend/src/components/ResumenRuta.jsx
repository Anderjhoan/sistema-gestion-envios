import { formatearUSD } from '../utils/formato';

function formatearNumero(valor, sufijo = '') {
  if (valor === null || valor === undefined) return '—';
  return `${Number(valor).toFixed(2)}${sufijo}`;
}

function formatearMonto(valor) {
  if (valor === null || valor === undefined) return '—';
  return formatearUSD(valor);
}

export default function ResumenRuta({
  distancia,
  duracion,
  tarifa,
  base,
  recargo,
  origen,
  avisos = [],
  noUbicados = [],
}) {
  return (
    <div className="resumen-ruta">
      <div className="ruta-metricas">
        <div className="ruta-metrica">
          <span className="rastreo-etiqueta">Origen</span>
          <strong>{origen?.nombre || '—'}</strong>
        </div>
        <div className="ruta-metrica">
          <span className="rastreo-etiqueta">Distancia total</span>
          <strong>{formatearNumero(distancia, ' km')}</strong>
        </div>
        <div className="ruta-metrica">
          <span className="rastreo-etiqueta">Tiempo estimado</span>
          <strong>{duracion === null || duracion === undefined ? '—' : `${Number(duracion).toFixed(1)} min`}</strong>
        </div>
        {tarifa !== undefined && (
          <div className="ruta-metrica">
            <span className="rastreo-etiqueta">Tarifa sugerida</span>
            <strong>{formatearMonto(tarifa)}</strong>
          </div>
        )}
      </div>

      {base !== undefined && (
        <p className="texto-ayuda">
          Costo base {formatearMonto(base)} + recargo por distancia {formatearMonto(recargo)}
        </p>
      )}

      {avisos.filter(Boolean).map((aviso, indice) => (
        <p key={indice} className="ruta-aviso" role="status">{aviso}</p>
      ))}

      {noUbicados.length > 0 && (
        <div className="ruta-no-ubicados">
          <strong>Destinos no ubicados</strong>
          <ul>
            {noUbicados.map((item) => (
              <li key={item.paquete_id}>
                {item.codigo} — {item.destino_ciudad}: {item.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
