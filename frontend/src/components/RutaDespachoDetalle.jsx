import { useEffect, useState } from 'react';
import { extraerError } from '../api/client';
import { obtenerRutaDespacho } from '../services/rutasService';
import MapaRuta from './MapaRuta';
import ResumenRuta from './ResumenRuta';

export default function RutaDespachoDetalle({ envio, onCerrar }) {
  const [ruta, setRuta] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;
    obtenerRutaDespacho(envio.id)
      .then((data) => { if (activo) setRuta(data); })
      .catch((err) => { if (activo) setError(extraerError(err)); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [envio.id]);

  return (
    <div className="ruta-detalle">
      <p className="texto-suave">
        Recorrido del despacho <strong>{envio.codigo}</strong> desde {ruta?.origen?.nombre || 'el origen configurado'}
      </p>
      {cargando && <p className="estado-carga">Calculando ruta y orden de paradas...</p>}
      {error && <p className="error-mensaje" role="alert">{error}</p>}
      {ruta && (
        <>
          <ResumenRuta
            distancia={ruta.distancia_km}
            duracion={ruta.duracion_min}
            origen={ruta.origen}
            avisos={[ruta.advertencia]}
            noUbicados={ruta.no_ubicados}
          />
          {ruta.paradas.length > 0 ? (
            <>
              <MapaRuta
                origen={ruta.origen}
                paradas={ruta.paradas}
                geometria={ruta.geometria}
                altura="clamp(240px, 38vh, 340px)"
              />
              <h3 className="seccion-titulo">Paradas en orden</h3>
              <ol className="ruta-paradas">
                {ruta.paradas.map((parada) => (
                  <li key={`${parada.paquete_id}-${parada.orden}`}>
                    <strong>{parada.codigo}</strong> — {parada.destinatario}
                    <span className="texto-suave"> · {parada.direccion}, {parada.destino_ciudad}</span>
                    {parada.precision === 'ciudad' && (
                      <span className="ruta-aviso-inline"> (solo ciudad)</span>
                    )}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="estado-vacio">No hay paradas ubicadas para mostrar en el mapa.</p>
          )}
        </>
      )}
      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCerrar}>Cerrar</button>
      </div>
    </div>
  );
}
