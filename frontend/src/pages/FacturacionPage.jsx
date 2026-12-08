import { useCallback, useEffect, useState } from 'react';
import { axios, extraerError } from '../api/client';
import EstadoTabla from '../components/EstadoTabla';
import FacturaPreview from '../components/FacturaPreview';
import FiltroOperador from '../components/FiltroOperador';
import Paginacion from '../components/Paginacion';
import RangoFechas from '../components/RangoFechas';
import { useToast } from '../components/Toast';
import useDebouncedCallback from '../hooks/useDebouncedCallback';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { formatearFecha, formatearUSD, formatearVES } from '../utils/formato';
import { validarRango } from '../utils/fechas';
import {
  exportarFacturas,
  listarFacturas,
  METODOS_PAGO_POR_MONEDA,
} from '../services/facturasService';

const METODOS = [...new Set(Object.values(METODOS_PAGO_POR_MONEDA).flat())];
const INICIALES = {
  pagina: 1,
  porPagina: 20,
  metodoPago: '',
  usuarioId: null,
  desde: '',
  hasta: '',
  q: '',
};

function hayFiltros(filtros) {
  return Boolean(filtros.metodoPago || filtros.usuarioId || filtros.desde || filtros.hasta || filtros.q);
}

export default function FacturacionPage() {
  const [filtros, setFiltros] = useState(INICIALES);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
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
      setResultado(await listarFacturas({ ...filtros, signal }));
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
      await exportarFacturas(filtros);
      toast.exito('Archivo CSV descargado');
    } catch (err) {
      toast.error(extraerError(err));
    } finally {
      setExportando(false);
    }
  }

  const items = resultado?.items ?? [];
  const totales = resultado?.totales ?? { total_usd: 0, total_ves: 0 };

  return (
    <section className="panel-principal">
      <div className="panel-cabecera">
        <div>
          <h1>Facturación</h1>
          <p className="texto-suave">Consulta facturas emitidas y montos cobrados.</p>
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
          <label htmlFor="fa-metodo">Método de pago</label>
          <select
            id="fa-metodo"
            value={filtros.metodoPago}
            onChange={(e) => actualizar({ metodoPago: e.target.value })}
          >
            <option value="">Todos</option>
            {METODOS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <FiltroOperador
          value={filtros.usuarioId}
          onChange={(id) => actualizar({ usuarioId: id })}
          etiqueta="Emitido por"
        />
        <RangoFechas
          desde={filtros.desde}
          hasta={filtros.hasta}
          onChange={({ desde, hasta }) => actualizar({ desde, hasta })}
        />
        <div className="campo-filtro">
          <label htmlFor="fa-q">Buscar</label>
          <input
            id="fa-q"
            type="search"
            maxLength={100}
            placeholder="Factura, paquete, cliente o referencia"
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
      {cargando && <p className="estado-carga" role="status">Cargando facturas...</p>}

      {!cargando && !error && resultado && (
        <>
          <p className="texto-suave">
            Totales del filtro: <strong>{formatearUSD(totales.total_usd)}</strong> ·{' '}
            <strong>{formatearVES(totales.total_ves)}</strong> ({resultado.total} facturas)
          </p>

          <div className="tabla-scroll">
            <table className="tabla-datos">
              <thead>
                <tr>
                  <th>Factura</th><th>Fecha</th><th>Paquete</th><th>Remitente</th>
                  <th>Total USD</th><th>Total Bs.</th><th>Método</th><th>Referencia</th><th>Ver</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <EstadoTabla
                    colSpan={9}
                    titulo={hayFiltros(filtros) ? 'No hay facturas con estos filtros' : 'Aún no hay facturas emitidas'}
                    detalle={hayFiltros(filtros) ? 'Prueba a quitar alguno de los filtros aplicados.' : 'Las facturas se emiten desde la pestaña Paquetes.'}
                  />
                ) : items.map((f) => (
                  <tr key={f.id}>
                    <td className="celda-ajustada">{f.correlativo}</td>
                    <td className="celda-ajustada">{formatearFecha(f.fecha_emision)}</td>
                    <td className="celda-ajustada">{f.paquete.codigo}</td>
                    <td>{f.paquete.remitente}</td>
                    <td className="celda-ajustada">{formatearUSD(f.total_usd)}</td>
                    <td className="celda-ajustada">{formatearVES(f.total_ves)}</td>
                    <td>{f.metodo_pago}</td>
                    <td>{f.referencia_pago || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="boton-accion btn-factura"
                        onClick={() => setPreview(f)}
                      >
                        Ver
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

      {preview && <FacturaPreview factura={preview} onCerrar={() => setPreview(null)} />}
    </section>
  );
}
