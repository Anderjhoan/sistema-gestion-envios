import { useCallback, useEffect, useRef, useState } from 'react';
import { extraerError } from '../api/client';
import useTarifas from '../hooks/useTarifas';
import {
  ESTADOS,
  TIPOS,
  calcularCostoLocal,
  esCedulaValida,
  generarCodigoLocal,
} from '../services/paquetesService';
import {
  cotizarRuta,
  geocodificarReversa,
  obtenerOrigenPredeterminado,
} from '../services/rutasService';
import MapaRuta from './MapaRuta';
import ResumenRuta from './ResumenRuta';
import SelectorUbicacion from './SelectorUbicacion';

const VACIO = {
  codigo: '',
  remitente: '',
  remitente_cedula: '',
  destinatario: '',
  direccion: '',
  destino_ciudad: '',
  peso: '',
  tipo: 'Caja',
  estado: 'Pendiente',
  costo: '',
  origen_texto: '',
  origen_lat: null,
  origen_lon: null,
  destino_lat: null,
  destino_lon: null,
};

function validar(datos, esEdicion) {
  const errores = {};
  if (!esEdicion && datos.codigo.length > 50) errores.codigo = 'Máximo 50 caracteres';
  if (esEdicion && !datos.codigo) errores.codigo = 'El código del paquete es obligatorio';
  if (!datos.remitente.trim()) errores.remitente = 'Requerido (máx. 100 caracteres)';
  else if (datos.remitente.length > 100) errores.remitente = 'Máximo 100 caracteres';
  if (!esCedulaValida(datos.remitente_cedula)) {
    errores.remitente_cedula = 'Ej. V-12345678-9, E-1234567 o 12345678 (máx. 20 caracteres)';
  }
  if (!datos.destinatario.trim()) errores.destinatario = 'Requerido (máx. 100 caracteres)';
  else if (datos.destinatario.length > 100) errores.destinatario = 'Máximo 100 caracteres';
  if (!datos.direccion.trim()) errores.direccion = 'Requerido';
  if (!datos.destino_ciudad.trim()) errores.destino_ciudad = 'Requerido (máx. 100 caracteres)';
  else if (datos.destino_ciudad.length > 100) errores.destino_ciudad = 'Máximo 100 caracteres';

  const peso = Number(datos.peso);
  if (datos.peso === '' || !Number.isFinite(peso) || peso <= 0 || peso > 999.99) {
    errores.peso = 'Debe ser mayor que 0 y hasta 999.99';
  }
  const costo = Number(datos.costo);
  if (datos.costo === '' || !Number.isFinite(costo) || costo < 0 || costo > 99999999.99) {
    errores.costo = 'Debe ser 0 o mayor';
  }
  if (!TIPOS.includes(datos.tipo)) errores.tipo = 'Tipo no válido';
  if (!ESTADOS.includes(datos.estado)) errores.estado = 'Estado no válido';
  if (datos.nota && datos.nota.length > 500) errores.nota = 'Máximo 500 caracteres';
  return errores;
}

function formatearCosto(valor) {
  if (valor === null || valor === undefined) return '—';
  return Number(valor).toFixed(2);
}

function prepararDatos(initial, sede, tarifas) {
  const esEdicion = Boolean(initial);
  const base = {
    ...VACIO,
    codigo: esEdicion ? initial.codigo : generarCodigoLocal(),
    ...(initial || {}),
  };
  if (!base.origen_texto && sede) {
    base.origen_texto = sede.nombre;
    base.origen_lat = sede.latitud;
    base.origen_lon = sede.longitud;
  }
  if (esEdicion) {
    return { ...base, costo: formatearCosto(base.costo) };
  }
  const calculado = calcularCostoLocal(base.peso, base.tipo, tarifas);
  return { ...base, costo: calculado === null ? '' : formatearCosto(calculado) };
}

export default function PaqueteForm({ initial, onSubmit, onCancelar, error, cargando }) {
  const esEdicion = Boolean(initial);
  const tarifas = useTarifas();
  const [sede, setSede] = useState(null);
  const [datos, setDatos] = useState(() => prepararDatos(initial, null, tarifas));
  const [errores, setErrores] = useState({});
  const [nota, setNota] = useState('');
  const [costoManual, setCostoManual] = useState(esEdicion);
  const [cotizando, setCotizando] = useState(false);
  const [cotizacion, setCotizacion] = useState(null);
  const [modoMarcado, setModoMarcado] = useState(null);
  const [errorRuta, setErrorRuta] = useState('');
  const [versionMapa, setVersionMapa] = useState(0);
  const [sugerencia, setSugerencia] = useState('');
  const temporizador = useRef(null);
  const datosRef = useRef(datos);
  datosRef.current = datos;

  useEffect(() => {
    let activo = true;
    obtenerOrigenPredeterminado()
      .then((valor) => {
        if (!activo) return;
        setSede(valor);
        setDatos((prev) => {
          if (prev.origen_texto) return prev;
          return {
            ...prev,
            origen_texto: valor.nombre,
            origen_lat: valor.latitud,
            origen_lon: valor.longitud,
          };
        });
      })
      .catch(() => {});
    return () => { activo = false; };
  }, []);

  useEffect(() => {
    setDatos(prepararDatos(initial, sede, tarifas));
    setErrores({});
    setNota('');
    setCostoManual(Boolean(initial));
    setCotizacion(null);
    setModoMarcado(null);
    setErrorRuta('');
    setVersionMapa((v) => v + 1);
  }, [initial, esEdicion, sede]);

  useEffect(() => {
    if (esEdicion || costoManual) return;
    setDatos((prev) => {
      const calculado = calcularCostoLocal(prev.peso, prev.tipo, tarifas);
      return calculado === null ? prev : { ...prev, costo: formatearCosto(calculado) };
    });
  }, [tarifas, esEdicion, costoManual]);

  useEffect(() => () => window.clearTimeout(temporizador.current), []);

  const calcular = useCallback(async (actuales, aplicarCosto) => {
    if (!actuales.direccion.trim() || !actuales.destino_ciudad.trim()) return;
    setCotizando(true);
    setErrorRuta('');
    try {
      const resultado = await cotizarRuta({
        direccion: actuales.direccion,
        destino_ciudad: actuales.destino_ciudad,
        peso: actuales.peso === '' ? null : Number(actuales.peso),
        tipo: actuales.tipo || null,
        origen_texto: actuales.origen_texto || null,
        origen_lat: actuales.origen_lat,
        origen_lon: actuales.origen_lon,
        destino_lat: actuales.destino_lat,
        destino_lon: actuales.destino_lon,
      });
      setCotizacion(resultado);
      if (aplicarCosto && !costoManual && resultado.tarifa_sugerida !== null) {
        setDatos((prev) => ({ ...prev, costo: formatearCosto(resultado.tarifa_sugerida) }));
      }
      setSugerencia(!costoManual && resultado.tarifa_sugerida !== null ? '' : `Tarifa sugerida: $${formatearCosto(resultado.tarifa_sugerida)}`);
    } catch (err) {
      setErrorRuta(extraerError(err));
    } finally {
      setCotizando(false);
    }
  }, [costoManual]);

  function recotizar(actuales, aplicarCosto = false) {
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => calcular(actuales, aplicarCosto), 550);
  }

  function actualizar(campo, valor) {
    setDatos((prev) => {
      const siguientes = { ...prev, [campo]: valor };
      if ((campo === 'peso' || campo === 'tipo') && !costoManual) {
        const calculado = calcularCostoLocal(siguientes.peso, siguientes.tipo, tarifas);
        siguientes.costo = calculado === null ? '' : formatearCosto(calculado);
      }
      return siguientes;
    });
    if (['direccion', 'destino_ciudad', 'peso', 'tipo'].includes(campo) && cotizacion) {
      const siguientes = { ...datosRef.current, [campo]: valor };
      if (campo === 'direccion' || campo === 'destino_ciudad') {
        siguientes.destino_lat = null;
        siguientes.destino_lon = null;
      }
      recotizar(siguientes);
    }
  }

  function seleccionarDestino(item) {
    const siguientes = {
      ...datosRef.current,
      direccion: item.nombre,
      destino_ciudad: item.ciudad || datosRef.current.destino_ciudad,
      destino_lat: item.latitud,
      destino_lon: item.longitud,
    };
    setDatos(siguientes);
    recotizar(siguientes);
  }

  function seleccionarOrigen(item) {
    const siguientes = {
      ...datosRef.current,
      origen_texto: item.nombre,
      origen_lat: item.latitud,
      origen_lon: item.longitud,
    };
    setDatos(siguientes);
    recotizar(siguientes);
  }

  function restaurarSede() {
    if (!sede) return;
    const siguientes = {
      ...datosRef.current,
      origen_texto: sede.nombre,
      origen_lat: sede.latitud,
      origen_lon: sede.longitud,
    };
    setDatos(siguientes);
    recotizar(siguientes);
  }

  async function marcar(modo, latlng) {
    const latitud = Number(latlng.lat.toFixed(7));
    const longitud = Number(latlng.lng.toFixed(7));
    const siguientes = { ...datosRef.current };
    if (modo === 'origen') {
      siguientes.origen_lat = latitud;
      siguientes.origen_lon = longitud;
    } else {
      siguientes.destino_lat = latitud;
      siguientes.destino_lon = longitud;
    }
    setDatos(siguientes);
    setModoMarcado(null);
    setVersionMapa((v) => v + 1);
    try {
      const lugar = await geocodificarReversa(latitud, longitud);
      if (modo === 'origen') siguientes.origen_texto = lugar.nombre;
      else siguientes.direccion = lugar.nombre;
      setDatos(siguientes);
    } catch {
      if (modo === 'origen' && !siguientes.origen_texto) siguientes.origen_texto = 'Origen marcado';
    }
    recotizar(siguientes);
  }

  function mover(tipo, latlng) {
    const latitud = Number(latlng.lat.toFixed(7));
    const longitud = Number(latlng.lng.toFixed(7));
    const siguientes = { ...datosRef.current };
    if (tipo === 'origen') {
      siguientes.origen_lat = latitud;
      siguientes.origen_lon = longitud;
    } else {
      siguientes.destino_lat = latitud;
      siguientes.destino_lon = longitud;
    }
    setDatos(siguientes);
    recotizar(siguientes);
  }

  function regenerar() {
    actualizar('codigo', generarCodigoLocal());
  }

  function aplicarTarifa() {
    if (!cotizacion?.tarifa_sugerida) return;
    setCostoManual(true);
    setDatos((prev) => ({ ...prev, costo: formatearCosto(cotizacion.tarifa_sugerida) }));
    setSugerencia('');
  }

  function manejarSubmit(evento) {
    evento.preventDefault();
    const datosValidar = { ...datos, nota: cambioEstado ? nota.trim() : '' };
    const nuevos = validar(datosValidar, esEdicion);
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;
    const payload = {
      ...datosValidar,
      codigo: esEdicion ? datos.codigo : datos.codigo.trim() || null,
      peso: Number(datos.peso),
      costo: Number(datos.costo),
      origen_lat: datos.origen_lat ?? null,
      origen_lon: datos.origen_lon ?? null,
      destino_lat: datos.destino_lat ?? null,
      destino_lon: datos.destino_lon ?? null,
    };
    delete payload.nota;
    if (cambioEstado && nota.trim()) payload.nota = nota.trim();
    onSubmit(payload);
  }

  const cambioEstado = esEdicion && datos.estado !== (initial?.estado ?? '');
  const pesoValido = datos.peso !== '' && Number.isFinite(Number(datos.peso)) && Number(datos.peso) > 0;
  const origenPunto = datos.origen_lat !== null && datos.origen_lon !== null ? {
    nombre: datos.origen_texto || 'Origen',
    latitud: datos.origen_lat,
    longitud: datos.origen_lon,
  } : null;
  const destinoPunto = datos.destino_lat !== null && datos.destino_lon !== null ? {
    nombre: datos.direccion || 'Destino',
    latitud: datos.destino_lat,
    longitud: datos.destino_lon,
  } : (cotizacion ? cotizacion.destino : null);

  const camposTexto = [
    ['remitente', 'Remitente'],
    ['destinatario', 'Destinatario'],
  ];

  return (
    <form className="modal-form" onSubmit={manejarSubmit}>
      <div className="campo-form">
        <label htmlFor="p-codigo">
          Código {esEdicion ? '(no editable)' : '(autogenerado)'}
        </label>
        <div className="campo-codigo">
          <input
            id="p-codigo"
            value={datos.codigo}
            readOnly={esEdicion}
            onChange={(e) => !esEdicion && actualizar('codigo', e.target.value)}
          />
          {!esEdicion && (
            <button type="button" className="boton-secundario" onClick={regenerar}>
              Regenerar
            </button>
          )}
        </div>
        <span className="texto-ayuda">
          {esEdicion
            ? 'El código identifica este paquete y no se puede modificar.'
            : 'Se genera automáticamente. El backend garantiza que sea único.'}
        </span>
        {errores.codigo && <span className="campo-error">{errores.codigo}</span>}
      </div>

      {camposTexto.map(([campo, etiqueta]) => (
        <div className="campo-form" key={campo}>
          <label htmlFor={`p-${campo}`}>{etiqueta}</label>
          <input
            id={`p-${campo}`}
            value={datos[campo] ?? ''}
            maxLength={100}
            onChange={(e) => actualizar(campo, e.target.value)}
            aria-invalid={Boolean(errores[campo])}
          />
          {errores[campo] && <span className="campo-error" role="alert">{errores[campo]}</span>}
        </div>
      ))}

      <div className="campo-form">
        <label htmlFor="p-remitente_cedula">Cédula del remitente (opcional)</label>
        <input
          id="p-remitente_cedula"
          maxLength={20}
          placeholder="Ej. V-12345678-9"
          value={datos.remitente_cedula ?? ''}
          onChange={(e) => actualizar('remitente_cedula', e.target.value)}
          aria-invalid={Boolean(errores.remitente_cedula)}
        />
        <span className="texto-ayuda">Se muestra en la factura debajo del remitente.</span>
        {errores.remitente_cedula && (
          <span className="campo-error" role="alert">{errores.remitente_cedula}</span>
        )}
      </div>

      <div className="campo-form">
        <label htmlFor="p-origen">Origen (sede o punto de partida)</label>
        <SelectorUbicacion
          id="p-origen"
          valor={datos.origen_texto}
          onChange={(valor) => actualizar('origen_texto', valor)}
          onSeleccionar={seleccionarOrigen}
          placeholder="Ej. Barquisimeto, Lara"
        />
        <button type="button" className="boton-link" onClick={restaurarSede}>
          Usar sede por defecto
        </button>
      </div>

      <div className="campo-form">
        <label htmlFor="p-direccion">Dirección de destino</label>
        <SelectorUbicacion
          id="p-direccion"
          valor={datos.direccion}
          onChange={(valor) => actualizar('direccion', valor)}
          onSeleccionar={seleccionarDestino}
          placeholder="Ej. Avenida Libertador, Barquisimeto"
          maxLength={255}
        />
        {errores.direccion && <span className="campo-error" role="alert">{errores.direccion}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="p-destino_ciudad">Ciudad de destino</label>
        <input
          id="p-destino_ciudad"
          value={datos.destino_ciudad ?? ''}
          maxLength={100}
          onChange={(e) => actualizar('destino_ciudad', e.target.value)}
          aria-invalid={Boolean(errores.destino_ciudad)}
        />
        {errores.destino_ciudad && <span className="campo-error" role="alert">{errores.destino_ciudad}</span>}
      </div>

      <div className="fila-form">
        <div className="campo-form">
          <label htmlFor="p-peso">Peso (kg)</label>
          <input
            id="p-peso"
            type="number"
            step="0.01"
            min="0.01"
            max="999.99"
            value={datos.peso}
            onChange={(e) => actualizar('peso', e.target.value)}
            aria-invalid={Boolean(errores.peso)}
          />
          {errores.peso && <span className="campo-error" role="alert">{errores.peso}</span>}
        </div>
        <div className="campo-form">
          <label htmlFor="p-costo">Costo (USD, editable)</label>
          <input
            id="p-costo"
            type="number"
            step="0.01"
            min="0"
            value={datos.costo}
            onChange={(e) => {
              setCostoManual(true);
              actualizar('costo', e.target.value);
            }}
            aria-invalid={Boolean(errores.costo)}
          />
          <span className="texto-ayuda">
            Según peso y tipo: {formatearCosto(calcularCostoLocal(datos.peso, datos.tipo, tarifas))}
            {costoManual && ' · Valor manual o sugerido por distancia'}
          </span>
          {errores.costo && <span className="campo-error" role="alert">{errores.costo}</span>}
        </div>
      </div>

      <div className="fila-form">
        <div className="campo-form">
          <label htmlFor="p-tipo">Tipo</label>
          <select
            id="p-tipo"
            value={datos.tipo}
            onChange={(e) => actualizar('tipo', e.target.value)}
          >
            {TIPOS.map((tipo) => (
              <option key={tipo} value={tipo}>{tipo}</option>
            ))}
          </select>
          {errores.tipo && <span className="campo-error">{errores.tipo}</span>}
        </div>
        <div className="campo-form">
          <label htmlFor="p-estado">Estado</label>
          <select
            id="p-estado"
            value={datos.estado}
            onChange={(e) => actualizar('estado', e.target.value)}
          >
            {ESTADOS.map((estado) => (
              <option key={estado} value={estado}>{estado}</option>
            ))}
          </select>
          {errores.estado && <span className="campo-error">{errores.estado}</span>}
        </div>
      </div>

      <div className="bloque-ruta">
        <div className="controles-mapa">
          <button
            type="button"
            className={`boton-secundario ${modoMarcado === 'origen' ? 'activo' : ''}`}
            onClick={() => setModoMarcado(modoMarcado === 'origen' ? null : 'origen')}
          >
            Marcar origen
          </button>
          <button
            type="button"
            className={`boton-secundario ${modoMarcado === 'destino' ? 'activo' : ''}`}
            onClick={() => setModoMarcado(modoMarcado === 'destino' ? null : 'destino')}
          >
            Marcar destino
          </button>
          <button
            type="button"
            className="boton-secundario"
            disabled={!pesoValido || !datos.direccion.trim() || cotizando}
            onClick={() => calcular(datosRef.current, true)}
          >
            {cotizando ? 'Calculando ruta...' : 'Calcular distancia y tarifa'}
          </button>
        </div>
        {modoMarcado && (
          <span className="texto-ayuda">
            Haga clic en el mapa para colocar el {modoMarcado} o arrastre el marcador.
          </span>
        )}
        {errorRuta && <p className="error-mensaje" role="alert">{errorRuta}</p>}
        {cotizacion && (
          <ResumenRuta
            distancia={cotizacion.distancia_km}
            duracion={cotizacion.duracion_min}
            tarifa={cotizacion.tarifa_sugerida}
            base={cotizacion.costo_base}
            recargo={cotizacion.recargo_distancia}
            origen={cotizacion.origen}
            avisos={[cotizacion.advertencia]}
          />
        )}
        {sugerencia && (
          <div className="ruta-sugerencia">
            <span>{sugerencia}</span>
            <button type="button" className="boton-link" onClick={aplicarTarifa}>Aplicar</button>
          </div>
        )}
        {(origenPunto || destinoPunto) && (
          <MapaRuta
            origen={origenPunto}
            destino={destinoPunto}
            geometria={cotizacion?.geometria || []}
            altura={260}
            interactivo
            modoMarcado={modoMarcado}
            onMarcar={marcar}
            onMover={mover}
            autoAjustar={false}
            version={versionMapa}
          />
        )}
      </div>

      {cambioEstado && (
        <div className="campo-form campo-nota">
          <label htmlFor="p-nota">Nota del cambio (opcional)</label>
          <textarea
            id="p-nota"
            rows="3"
            maxLength={500}
            placeholder="Ej. Salió del centro de distribución"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
          <span className="texto-ayuda">
            Visible en el rastreo público. <span className="contador-caracteres">{nota.length}/500</span>
          </span>
          {errores.nota && <span className="campo-error" role="alert">{errores.nota}</span>}
        </div>
      )}

      {error && <p className="error-mensaje" role="alert">{error}</p>}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCancelar}>
          Cancelar
        </button>
        <button type="submit" disabled={cargando}>
          {cargando ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
