import { useEffect, useState } from 'react';
import { extraerError } from '../api/client';
import { obtenerRutaPaquete } from '../services/rutasService';
import MapaRuta from './MapaRuta';
import ResumenRuta from './ResumenRuta';

export default function RutaPaqueteDetalle({ paquete, onCerrar }) {
  const [ruta, setRuta] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;
    obtenerRutaPaquete(paquete.id)
      .then((data) => { if (activo) setRuta(data); })
      .catch((err) => { if (activo) setError(extraerError(err)); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [paquete.id]);

  return (
    <div className="ruta-detalle">
      <p className="texto-suave">
        Trayecto de <strong>{paquete.codigo}</strong> a {paquete.destino_ciudad}
      </p>
      {cargando && <p className="estado-carga">Calculando ruta...</p>}
      {error && <p className="error-mensaje" role="alert">{error}</p>}
      {ruta && (
        <>
          <ResumenRuta
            distancia={ruta.distancia_km}
            duracion={ruta.duracion_min}
            tarifa={ruta.tarifa_sugerida}
            base={ruta.costo_base}
            recargo={ruta.recargo_distancia}
            origen={ruta.origen}
            avisos={[ruta.advertencia]}
          />
          <MapaRuta
            origen={ruta.origen}
            paradas={[{
              codigo: paquete.codigo,
              destinatario: paquete.destinatario,
              direccion: paquete.direccion,
              destino_ciudad: paquete.destino_ciudad,
              latitud: ruta.destino.latitud,
              longitud: ruta.destino.longitud,
              precision: ruta.destino.precision,
              orden: 1,
            }]}
            geometria={ruta.geometria}
            altura="clamp(240px, 38vh, 340px)"
          />
        </>
      )}
      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCerrar}>Cerrar</button>
      </div>
    </div>
  );
}
