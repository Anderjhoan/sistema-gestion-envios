import { useEffect, useState } from 'react';
import { axios } from '../api/client';
import useTarifas from '../hooks/useTarifas';
import {
  TIPOS,
  calcularCostoLocal,
  esCedulaValida,
  generarCodigoLocal,
} from '../services/paquetesService';
import {
  listarPaquetesPendientes,
} from '../services/enviosService';
import { obtenerOrigenPredeterminado } from '../services/rutasService';
import SelectorUbicacion from './SelectorUbicacion';

const PAQUETE_VACIO = () => ({
  codigo: generarCodigoLocal(),
  remitente: '',
  remitente_cedula: '',
  destinatario: '',
  direccion: '',
  destino_ciudad: '',
  peso: '',
  tipo: 'Caja',
});

const ESTADOS_SIGUIENTES = {
  Programado: ['Programado', 'En ruta'],
  'En ruta': ['En ruta', 'Completado'],
  Completado: ['Completado'],
};

function validarPaquete(paquete, indice) {
  const errores = {};
  const prefijo = `Paquete ${indice + 1}`;
  const clave = (campo) => `p${indice}.${campo}`;
  if (paquete.codigo.length > 50) errores[clave('codigo')] = `${prefijo}: código demasiado largo`;
  if (!paquete.remitente.trim()) errores[clave('remitente')] = `${prefijo}: remitente requerido`;
  else if (paquete.remitente.length > 100) errores[clave('remitente')] = `${prefijo}: máximo 100 caracteres`;
  if (!esCedulaValida(paquete.remitente_cedula)) {
    errores[clave('remitente_cedula')] = `${prefijo}: cédula no válida (ej. V-12345678-9)`;
  }
  if (!paquete.destinatario.trim()) errores[clave('destinatario')] = `${prefijo}: destinatario requerido`;
  else if (paquete.destinatario.length > 100) errores[clave('destinatario')] = `${prefijo}: máximo 100 caracteres`;
  if (!paquete.direccion.trim()) errores[clave('direccion')] = `${prefijo}: dirección requerida`;
  else if (paquete.direccion.length > 255) errores[clave('direccion')] = `${prefijo}: máximo 255 caracteres`;
  if (!paquete.destino_ciudad.trim()) errores[clave('destino_ciudad')] = `${prefijo}: destino requerido`;
  else if (paquete.destino_ciudad.length > 100) errores[clave('destino_ciudad')] = `${prefijo}: máximo 100 caracteres`;
  const peso = Number(paquete.peso);
  if (paquete.peso === '' || !Number.isFinite(peso) || peso <= 0 || peso > 999.99) {
    errores[clave('peso')] = `${prefijo}: peso inválido`;
  }
  return errores;
}

function formatear(valor) {
  if (valor === null || valor === undefined) return '';
  return Number(valor).toFixed(2);
}

function datosIniciales(initial, sede) {
  return {
    descripcion: initial?.descripcion || '',
    notas: initial?.notas || '',
    distancia_km: initial?.distancia_km == null ? '' : formatear(initial.distancia_km),
    costo_operativo: initial?.costo_operativo == null ? '' : formatear(initial.costo_operativo),
    estado: initial?.estado || 'Programado',
    origen_texto: initial?.origen_texto || sede?.nombre || '',
    origen_lat: initial?.origen_lat ?? sede?.latitud ?? null,
    origen_lon: initial?.origen_lon ?? sede?.longitud ?? null,
  };
}

export default function EnvioForm({ initial, onSubmit, onCancelar, error, cargando }) {
  const esEdicion = Boolean(initial);
  const tarifas = useTarifas();
  const completado = esEdicion && initial.estado === 'Completado';
  const [datos, setDatos] = useState(() => datosIniciales(initial, null));
  const [paquetes, setPaquetes] = useState([]);
  const [disponibles, setDisponibles] = useState([]);
  const [asignados, setAsignados] = useState([]);
  const [seleccionados, setSeleccionados] = useState([]);
  const [cargandoDisponibles, setCargandoDisponibles] = useState(true);
  const [errores, setErrores] = useState({});

  useEffect(() => {
    let activo = true;
    const control = new AbortController();
    Promise.all([
      listarPaquetesPendientes({ signal: control.signal }),
      obtenerOrigenPredeterminado().catch(() => null),
    ])
      .then(([items, sede]) => {
        if (!activo) return;
        setDisponibles(items);
        setAsignados(esEdicion ? (initial.paquetes || []) : []);
        setSeleccionados(esEdicion ? (initial.paquetes || []).map((p) => p.id) : []);
        setDatos((prev) => {
          if (prev.origen_texto) return prev;
          if (!sede) return prev;
          return { ...prev, origen_texto: sede.nombre, origen_lat: sede.latitud, origen_lon: sede.longitud };
        });
      })
      .catch((err) => {
        if (!activo || axios.isCancel(err)) return;
        setDisponibles([]);
        setAsignados(esEdicion ? (initial.paquetes || []) : []);
        setSeleccionados(esEdicion ? (initial.paquetes || []).map((p) => p.id) : []);
      })
      .finally(() => { if (activo) setCargandoDisponibles(false); });
    return () => { activo = false; control.abort(); };
  }, [esEdicion, initial]);

  function actualizarDato(campo, valor) {
    setDatos((prev) => ({ ...prev, [campo]: valor }));
  }

  function actualizarPaquete(indice, campo, valor) {
    setPaquetes((prev) => prev.map((paquete, i) => (
      i === indice ? { ...paquete, [campo]: valor } : paquete
    )));
    if (errores[`p${indice}.${campo}`]) {
      setErrores((prev) => ({ ...prev, [`p${indice}.${campo}`]: '' }));
    }
  }

  function agregarPaquete() {
    setPaquetes((prev) => [...prev, PAQUETE_VACIO()]);
  }

  function quitarPaquete(indice) {
    setPaquetes((prev) => prev.filter((_, i) => i !== indice));
    setErrores({});
  }

  function alternarSeleccion(id) {
    setSeleccionados((prev) => (
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    ));
  }

  function seleccionarOrigen(item) {
    setDatos((prev) => ({
      ...prev,
      origen_texto: item.nombre,
      origen_lat: item.latitud,
      origen_lon: item.longitud,
    }));
  }

  function escribirOrigen(valor) {
    setDatos((prev) => ({ ...prev, origen_texto: valor, origen_lat: null, origen_lon: null }));
  }

  function restaurarSede() {
    obtenerOrigenPredeterminado()
      .then((sede) => setDatos((prev) => ({
        ...prev,
        origen_texto: sede.nombre,
        origen_lat: sede.latitud,
        origen_lon: sede.longitud,
      })))
      .catch(() => {});
  }

  function manejarSubmit(evento) {
    evento.preventDefault();
    const nuevosErrores = {};
    paquetes.forEach((paquete, indice) => {
      Object.assign(nuevosErrores, validarPaquete(paquete, indice));
    });
    if (paquetes.length === 0 && seleccionados.length === 0) {
      nuevosErrores.general = esEdicion
        ? 'El despacho debe conservar al menos un paquete'
        : 'Agregue al menos un paquete nuevo o seleccione uno existente';
    }
    const distancia = datos.distancia_km === '' ? null : Number(datos.distancia_km);
    const costo = datos.costo_operativo === '' ? null : Number(datos.costo_operativo);
    if (datos.distancia_km !== '' && (!Number.isFinite(distancia) || distancia < 0)) {
      nuevosErrores.distancia_km = 'Ingrese una distancia válida (0 o mayor)';
    }
    if (datos.costo_operativo !== '' && (!Number.isFinite(costo) || costo < 0)) {
      nuevosErrores.costo_operativo = 'Ingrese un costo válido (0 o mayor)';
    }
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    const payload = {
      descripcion: datos.descripcion.trim() || null,
      notas: datos.notas.trim() || null,
      distancia_km: distancia,
      costo_operativo: costo,
      origen_texto: datos.origen_texto.trim() || null,
      origen_lat: datos.origen_lat,
      origen_lon: datos.origen_lon,
    };

    if (!completado) {
      payload.estado = datos.estado;
      payload.paquetes_existentes = seleccionados;
    }
    if (!esEdicion) {
      payload.paquetes_nuevos = paquetes.map((paquete) => ({
        codigo: paquete.codigo.trim() || null,
        remitente: paquete.remitente.trim(),
        remitente_cedula: paquete.remitente_cedula.trim() || null,
        destinatario: paquete.destinatario.trim(),
        direccion: paquete.direccion.trim(),
        destino_ciudad: paquete.destino_ciudad.trim(),
        peso: Number(paquete.peso),
        tipo: paquete.tipo,
      }));
    }
    onSubmit(payload);
  }

  const estados = ESTADOS_SIGUIENTES[datos.estado] || [datos.estado];
  const idsAsignados = new Set(asignados.map((paquete) => paquete.id));
  const bloquearPaquetes = completado || (esEdicion && datos.estado === 'Completado');
  const visibles = esEdicion ? [...asignados, ...disponibles.filter((p) => !idsAsignados.has(p.id))] : disponibles;

  return (
    <form className="modal-form" onSubmit={manejarSubmit}>
      <div className="campo-form">
        <label htmlFor="e-descripcion">Descripción / ruta (opcional)</label>
        <input
          id="e-descripcion"
          value={datos.descripcion}
          maxLength={255}
          onChange={(e) => actualizarDato('descripcion', e.target.value)}
          placeholder="Ej. Ruta norte — zona industrial"
        />
      </div>

      <div className="campo-form">
        <label htmlFor="e-origen">Origen del despacho</label>
        <SelectorUbicacion
          id="e-origen"
          valor={datos.origen_texto}
          onChange={escribirOrigen}
          onSeleccionar={seleccionarOrigen}
          placeholder="Ej. Barquisimeto, Lara"
        />
        <button type="button" className="boton-link" onClick={restaurarSede}>
          Usar sede por defecto
        </button>
      </div>

      <div className="fila-form">
        <div className="campo-form">
          <label htmlFor="e-distancia">Distancia (km, opcional)</label>
          <input
            id="e-distancia"
            type="number"
            step="0.01"
            min="0"
            value={datos.distancia_km}
            onChange={(e) => actualizarDato('distancia_km', e.target.value)}
            aria-invalid={Boolean(errores.distancia_km)}
          />
          {errores.distancia_km && <span className="campo-error" role="alert">{errores.distancia_km}</span>}
        </div>
        <div className="campo-form">
          <label htmlFor="e-costo">Costo operativo (opcional)</label>
          <input
            id="e-costo"
            type="number"
            step="0.01"
            min="0"
            value={datos.costo_operativo}
            onChange={(e) => actualizarDato('costo_operativo', e.target.value)}
            aria-invalid={Boolean(errores.costo_operativo)}
          />
          {errores.costo_operativo && <span className="campo-error" role="alert">{errores.costo_operativo}</span>}
        </div>
      </div>

      <div className="campo-form">
        <label htmlFor="e-notas">Notas (opcional)</label>
        <textarea
          id="e-notas"
          rows="2"
          maxLength={500}
          value={datos.notas}
          onChange={(e) => actualizarDato('notas', e.target.value)}
        />
      </div>

      {esEdicion && (
        <div className="campo-form">
          <label htmlFor="e-estado">Estado</label>
          <select
            id="e-estado"
            value={datos.estado}
            disabled={completado}
            onChange={(e) => actualizarDato('estado', e.target.value)}
          >
            {estados.map((estado) => <option key={estado} value={estado}>{estado}</option>)}
          </select>
        </div>
      )}

      <h3 className="seccion-titulo">Paquetes del despacho</h3>
      {bloquearPaquetes && (
        <p className="texto-ayuda">
          El estado completado fija los paquetes del despacho; solo se pueden editar los datos generales.
        </p>
      )}
      {cargandoDisponibles ? (
        <p className="estado-carga" role="status">Cargando paquetes disponibles...</p>
      ) : visibles.length === 0 ? (
        <p className="texto-ayuda">No hay paquetes pendientes disponibles.</p>
      ) : (
        <div className="lista-seleccion">
          {visibles.map((paquete) => (
            <label key={paquete.id} className="item-seleccion">
              <input
                type="checkbox"
                checked={seleccionados.includes(paquete.id)}
                disabled={bloquearPaquetes}
                onChange={() => alternarSeleccion(paquete.id)}
              />
              <span>
                <strong>{paquete.codigo}</strong> — {paquete.destinatario} · {paquete.destino_ciudad}
                {idsAsignados.has(paquete.id) && (
                  <span className="badge-despacho">En este despacho</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}

      {!esEdicion && (
        <>
          <h3 className="seccion-titulo">Paquetes nuevos</h3>
          {paquetes.length === 0 && (
            <p className="texto-ayuda">Todavía no agregaste paquetes nuevos. Usa el botón de abajo.</p>
          )}
          {paquetes.map((paquete, indice) => (
            <fieldset key={indice} className="bloque-paquete">
              <legend>Paquete {indice + 1}</legend>
              <div className="campo-form">
                <label htmlFor={`e-codigo-${indice}`}>Código (autogenerado)</label>
                <div className="campo-codigo">
                  <input
                    id={`e-codigo-${indice}`}
                    value={paquete.codigo}
                    maxLength={50}
                    onChange={(e) => actualizarPaquete(indice, 'codigo', e.target.value)}
                  />
                  <button
                    type="button"
                    className="boton-secundario"
                    onClick={() => actualizarPaquete(indice, 'codigo', generarCodigoLocal())}
                  >
                    Regenerar
                  </button>
                </div>
                {errores[`p${indice}.codigo`] && <span className="campo-error">{errores[`p${indice}.codigo`]}</span>}
              </div>
              <div className="fila-form">
                <div className="campo-form">
                  <label htmlFor={`e-remitente-${indice}`}>Remitente</label>
                  <input
                    id={`e-remitente-${indice}`}
                    value={paquete.remitente}
                    maxLength={100}
                    onChange={(e) => actualizarPaquete(indice, 'remitente', e.target.value)}
                  />
                  {errores[`p${indice}.remitente`] && <span className="campo-error">{errores[`p${indice}.remitente`]}</span>}
                </div>
                <div className="campo-form">
                  <label htmlFor={`e-cedula-${indice}`}>Cédula del remitente (opcional)</label>
                  <input
                    id={`e-cedula-${indice}`}
                    maxLength={20}
                    placeholder="Ej. V-12345678-9"
                    value={paquete.remitente_cedula}
                    onChange={(e) => actualizarPaquete(indice, 'remitente_cedula', e.target.value)}
                  />
                  {errores[`p${indice}.remitente_cedula`] && <span className="campo-error">{errores[`p${indice}.remitente_cedula`]}</span>}
                </div>
                <div className="campo-form">
                  <label htmlFor={`e-destinatario-${indice}`}>Destinatario</label>
                  <input
                    id={`e-destinatario-${indice}`}
                    value={paquete.destinatario}
                    maxLength={100}
                    onChange={(e) => actualizarPaquete(indice, 'destinatario', e.target.value)}
                  />
                  {errores[`p${indice}.destinatario`] && <span className="campo-error">{errores[`p${indice}.destinatario`]}</span>}
                </div>
              </div>
              <div className="campo-form">
                <label htmlFor={`e-direccion-${indice}`}>Dirección</label>
                <input
                  id={`e-direccion-${indice}`}
                  value={paquete.direccion}
                  maxLength={255}
                  onChange={(e) => actualizarPaquete(indice, 'direccion', e.target.value)}
                />
                {errores[`p${indice}.direccion`] && <span className="campo-error">{errores[`p${indice}.direccion`]}</span>}
              </div>
              <div className="fila-form">
                <div className="campo-form">
                  <label htmlFor={`e-ciudad-${indice}`}>Ciudad de destino</label>
                  <input
                    id={`e-ciudad-${indice}`}
                    value={paquete.destino_ciudad}
                    maxLength={100}
                    onChange={(e) => actualizarPaquete(indice, 'destino_ciudad', e.target.value)}
                  />
                  {errores[`p${indice}.destino_ciudad`] && <span className="campo-error">{errores[`p${indice}.destino_ciudad`]}</span>}
                </div>
                <div className="campo-form">
                  <label htmlFor={`e-peso-${indice}`}>Peso (kg)</label>
                  <input
                    id={`e-peso-${indice}`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="999.99"
                    value={paquete.peso}
                    onChange={(e) => actualizarPaquete(indice, 'peso', e.target.value)}
                  />
                  {errores[`p${indice}.peso`] && <span className="campo-error">{errores[`p${indice}.peso`]}</span>}
                </div>
                <div className="campo-form">
                  <label htmlFor={`e-tipo-${indice}`}>Tipo</label>
                  <select
                    id={`e-tipo-${indice}`}
                    value={paquete.tipo}
                    onChange={(e) => actualizarPaquete(indice, 'tipo', e.target.value)}
                  >
                    {TIPOS.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
                  </select>
                </div>
              </div>
              <span className="texto-ayuda">
                Costo estimado: {formatear(calcularCostoLocal(paquete.peso, paquete.tipo, tarifas))}
              </span>
              {paquetes.length > 1 && (
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => quitarPaquete(indice)}
                >
                  Quitar paquete
                </button>
              )}
            </fieldset>
          ))}

          <button type="button" className="boton-secundario" onClick={agregarPaquete}>
            + Agregar paquete nuevo
          </button>
        </>
      )}

      {errores.general && <span className="campo-error" role="alert">{errores.general}</span>}
      {error && <p className="error-mensaje" role="alert">{error}</p>}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCancelar}>Cancelar</button>
        <button type="submit" disabled={cargando}>
          {cargando ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear despacho'}
        </button>
      </div>
    </form>
  );
}
