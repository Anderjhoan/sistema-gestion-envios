import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { axios, extraerError } from '../api/client';
import EstadoChip from '../components/EstadoChip';
import LineaTiempo from '../components/LineaTiempo';
import { estaAutenticado } from '../services/authService';
import { consultarRastreo } from '../services/rastreoService';

function formatearFecha(valor) {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mensajeError(error) {
  const status = error.response?.status;
  if (status === 404) return 'No encontramos un paquete con ese código.';
  if (status === 422) return 'El código no es válido.';
  return extraerError(error);
}

export default function RastreoPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const codigoUrl = (searchParams.get('codigo') || '').slice(0, 50);
  const [codigo, setCodigo] = useState(codigoUrl);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const resultadoRef = useRef(null);
  const consultationRef = useRef(null);

  const consultar = useCallback(async (valor) => {
    const texto = valor.trim();
    if (!texto) {
      setError('Ingresa el código del envío.');
      setResultado(null);
      return;
    }
    consultationRef.current?.abort();
    const control = new AbortController();
    consultationRef.current = control;
    setCargando(true);
    setError('');
    setResultado(null);
    try {
      const datos = await consultarRastreo(texto, { signal: control.signal });
      if (control.signal.aborted) return;
      setResultado(datos);
      window.requestAnimationFrame(() => resultadoRef.current?.focus());
    } catch (err) {
      if (axios.isCancel(err) || control.signal.aborted) return;
      setError(mensajeError(err));
    } finally {
      if (!control.signal.aborted) setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (codigoUrl) {
      setCodigo(codigoUrl);
      consultar(codigoUrl);
    }
    return () => consultationRef.current?.abort();
  }, [codigoUrl, consultar]);

  function manejarSubmit(evento) {
    evento.preventDefault();
    const texto = codigo.trim();
    if (!texto) {
      consultar('');
      return;
    }
    if (texto === codigoUrl) {
      // La URL ya contiene este código: el efecto ya hizo (o hará) la consulta.
      consultar(texto);
      return;
    }
    setSearchParams({ codigo: texto });
    // El efecto disparará la única petición cuando cambie `codigoUrl`.
  }

  function limpiar() {
    consultationRef.current?.abort();
    setCodigo('');
    setResultado(null);
    setError('');
    setSearchParams({});
  }

  return (
    <div className="rastreo-page">
      <div className="rastreo-card">
        <h1>Rastrea tu envío</h1>
        <p className="texto-suave">
          Ingresa el código que aparece en tu comprobante (por ejemplo, ENV-AAAAMMDDHHMMSS-XXXXXX).
        </p>

        <form className="rastreo-form" onSubmit={manejarSubmit}>
          <label htmlFor="codigo-rastreo">Código del paquete</label>
          <div className="campo-codigo">
            <input
              id="codigo-rastreo"
              value={codigo}
              maxLength={50}
              placeholder="ENV-..."
              onChange={(e) => setCodigo(e.target.value)}
              autoComplete="off"
              aria-invalid={Boolean(error)}
            />
            <button type="submit" disabled={cargando}>
              {cargando ? 'Buscando...' : 'Rastrear'}
            </button>
            {(codigo || resultado || error) && (
              <button type="button" className="boton-secundario" onClick={limpiar}>
                Limpiar
              </button>
            )}
          </div>
        </form>

        <div aria-live="polite" aria-busy={cargando}>
          {cargando && <p className="estado-carga" role="status">Buscando tu envío...</p>}
          {error && <p className="error-mensaje" role="alert">{error}</p>}

          {resultado && (
            <section className="rastreo-resultado" ref={resultadoRef} tabIndex={-1}>
              <div className="rastreo-resumen">
                <div>
                  <span className="rastreo-etiqueta">Código</span>
                  <strong>{resultado.codigo}</strong>
                </div>
                <div>
                  <span className="rastreo-etiqueta">Estado actual</span>
                  <EstadoChip estado={resultado.estado} />
                </div>
                <div>
                  <span className="rastreo-etiqueta">Destinatario</span>
                  <strong>{resultado.destinatario}</strong>
                </div>
                <div>
                  <span className="rastreo-etiqueta">Tipo</span>
                  <strong>{resultado.tipo}</strong>
                </div>
                <div>
                  <span className="rastreo-etiqueta">Destino</span>
                  <strong>{resultado.destino_ciudad}</strong>
                </div>
                <div>
                  <span className="rastreo-etiqueta">Fecha de registro</span>
                  <strong>{formatearFecha(resultado.fecha_creacion)}</strong>
                </div>
              </div>

              <h2>Movimientos</h2>
              <LineaTiempo movimientos={resultado.historial} />
            </section>
          )}
        </div>

        <Link
          className="enlace-rastreo"
          to={estaAutenticado() ? '/paquetes' : '/login'}
        >
          {estaAutenticado() ? 'Volver a paquetes' : 'Volver al inicio de sesión'}
        </Link>
      </div>
    </div>
  );
}
