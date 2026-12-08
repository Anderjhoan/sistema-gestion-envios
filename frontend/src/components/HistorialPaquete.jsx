import { useCallback, useEffect, useState } from 'react';
import { extraerError } from '../api/client';
import { obtenerHistorial } from '../services/paquetesService';
import LineaTiempo from './LineaTiempo';

export default function HistorialPaquete({ paquete }) {
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const datos = await obtenerHistorial(paquete.id);
      setMovimientos(datos);
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }, [paquete.id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="historial-paquete">
      <p className="texto-suave">
        Movimientos registrados para <strong>{paquete.codigo}</strong>.
      </p>
      {cargando && <p className="estado-carga">Cargando historial...</p>}
      {error && !cargando && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}
      {!cargando && !error && (
        <LineaTiempo movimientos={movimientos} mostrarUsuario />
      )}
    </div>
  );
}
