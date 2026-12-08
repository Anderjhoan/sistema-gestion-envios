import { useCallback, useEffect, useState } from 'react';
import { axios, extraerError } from '../api/client';
import EstadoTabla from '../components/EstadoTabla';
import FiltroOperador from '../components/FiltroOperador';
import Modal from '../components/Modal';
import Paginacion from '../components/Paginacion';
import RangoFechas from '../components/RangoFechas';
import { useToast } from '../components/Toast';
import useDebouncedCallback from '../hooks/useDebouncedCallback';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { formatearFecha } from '../utils/formato';
import { validarRango } from '../utils/fechas';
import {
  ACCIONES,
  ENTIDADES,
  exportarAuditoria,
  listarAuditoria,
} from '../services/auditoriaService';

const INICIALES = {
  pagina: 1,
  porPagina: 20,
  entidad: '',
  accion: '',
  usuarioId: null,
  desde: '',
  hasta: '',
  q: '',
};

function hayFiltros(filtros) {
  return Boolean(filtros.entidad || filtros.accion || filtros.usuarioId || filtros.desde || filtros.hasta || filtros.q);
}

export default function AuditoriaPage() {
  const [filtros, setFiltros] = useState(INICIALES);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [q, setQ] = useState('');
  const toast = useToast();
  const nuevaSenal = usePeticionCancelable();

  const cargar = useCallback(async () => {
    const problema = validarRango(filtros.desde, filtros.hasta);
    if (problema) { setError(problema); return; }
    const signal = nuevaSenal();
    setCargando(true);
    setError('');
    try {
      setResultado(await listarAuditoria({ ...filtros, signal }));
    } catch (err) {
      if (!axios.isCancel(err)) setError(extraerError(err));
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, [filtros, nuevaSenal]);

  useEffect(() => { cargar(); }, [cargar]);

  function actualizar(cambios) {
    setFiltros((prev) => ({ ...prev, ...cambios, pagina: 1 }));
  }

  const buscarDebounced = useDebouncedCallback((valor) => actualizar({ q: valor }), 350);

  async function exportar() {
    setExportando(true);
    try {
      await exportarAuditoria(filtros);
      toast.exito('Archivo CSV descargado');
    } catch (err) {
      toast.error(extraerError(err));
    } finally {
      setExportando(false);
    }
  }

  function verDetalle(item) {
    let antes = item.datos_antes;
    let despues = item.datos_despues;
    try { if (antes) antes = JSON.stringify(JSON.parse(antes), null, 2); } catch { /* texto */ }
    try { if (despues) despues = JSON.stringify(JSON.parse(despues), null, 2); } catch { /* texto */ }
    setDetalle({ ...item, datos_antes: antes, datos_despues: despues });
  }

  const items = resultado?.items ?? [];

  return (
    <section className="panel-principal">
      <div className="panel-cabecera">
        <div>
          <h1>Auditoría</h1>
          <p className="texto-suave">Registro interno de operaciones del sistema.</p>
        </div>
        <button
          type="button"
          className="boton-secundario"
          onClick={exportar}
          disabled={exportando}
        >
          {exportando ? 'Exportando...' : 'Exportar CSV'}
        </button>
      </div>

      <div className="filtros">
        <div className="campo-filtro">
          <label htmlFor="a-entidad">Entidad</label>
          <select
            id="a-entidad"
            value={filtros.entidad}
            onChange={(e) => actualizar({ entidad: e.target.value })}
          >
            <option value="">Todas</option>
            {ENTIDADES.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <div className="campo-filtro">
          <label htmlFor="a-accion">Acción</label>
          <select
            id="a-accion"
            value={filtros.accion}
            onChange={(e) => actualizar({ accion: e.target.value })}
          >
            <option value="">Todas</option>
            {ACCIONES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <FiltroOperador
          value={filtros.usuarioId}
          onChange={(id) => actualizar({ usuarioId: id })}
        />
        <RangoFechas
          desde={filtros.desde}
          hasta={filtros.hasta}
          onChange={({ desde, hasta }) => actualizar({ desde, hasta })}
        />
        <div className="campo-filtro">
          <label htmlFor="a-q">Buscar</label>
          <input
            id="a-q"
            type="search"
            maxLength={100}
            placeholder="Código, detalle o usuario"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              buscarDebounced(e.target.value);
            }}
          />
        </div>
        <button
          type="button"
          className="boton-secundario"
          onClick={() => { setQ(''); setFiltros({ ...INICIALES, porPagina: filtros.porPagina }); }}
        >
          Limpiar filtros
        </button>
      </div>

      {error && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}
      {cargando && <p className="estado-carga" role="status">Cargando auditoría...</p>}

      {!cargando && !error && resultado && (
        <>
          <div className="tabla-scroll">
            <table className="tabla-datos">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Entidad</th>
                  <th>Acción</th>
                  <th>Detalle</th>
                  <th>Ver</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <EstadoTabla
                    colSpan={6}
                    titulo={hayFiltros(filtros) ? 'No hay registros con estos filtros' : 'Aún no hay registros de auditoría'}
                    detalle={hayFiltros(filtros) ? 'Prueba a quitar alguno de los filtros aplicados.' : 'Las operaciones se registrarán aquí automáticamente.'}
                  />
                ) : items.map((item) => (
                  <tr key={item.id}>
                    <td className="celda-ajustada">{formatearFecha(item.fecha)}</td>
                    <td>{item.usuario_nombre || 'Sistema'}</td>
                    <td>{item.entidad_codigo || item.entidad}</td>
                    <td><span className="estado-chip">{item.accion}</span></td>
                    <td>{item.detalle || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="boton-accion btn-neutro"
                        onClick={() => verDetalle(item)}
                      >
                        Detalle
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {items.length > 0 && (
            <Paginacion
              total={resultado.total}
              pagina={resultado.pagina}
              porPagina={resultado.por_pagina}
              onChange={(pagina) => setFiltros((prev) => ({ ...prev, pagina }))}
              onPorPaginaChange={(porPagina, pagina) => setFiltros((prev) => ({ ...prev, porPagina, pagina }))}
            />
          )}
        </>
      )}

      {detalle && (
        <Modal titulo={`Auditoría #${detalle.id}`} onCerrar={() => setDetalle(null)}>
          <div className="audit-detalle">
            <p><strong>Fecha:</strong> {formatearFecha(detalle.fecha)}</p>
            <p><strong>Usuario:</strong> {detalle.usuario_nombre || 'Sistema'}</p>
            <p><strong>Entidad:</strong> {detalle.entidad} {detalle.entidad_codigo && `— ${detalle.entidad_codigo}`}</p>
            <p><strong>Acción:</strong> {detalle.accion}</p>
            <p><strong>Detalle:</strong> {detalle.detalle || '—'}</p>
            <p><strong>IP:</strong> {detalle.ip || '—'}</p>
            {detalle.datos_antes && <pre className="audit-json">{detalle.datos_antes}</pre>}
            {detalle.datos_despues && <pre className="audit-json">{detalle.datos_despues}</pre>}
          </div>
        </Modal>
      )}
    </section>
  );
}
