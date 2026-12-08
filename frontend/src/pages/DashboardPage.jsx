import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { axios, extraerError } from '../api/client';
import DistribucionEstados, { DistribucionDespachos } from '../components/DistribucionEstados';
import { IconoActualizar } from '../components/Iconos';
import ResumenMetodosPago from '../components/ResumenMetodosPago';
import TarjetaKPI from '../components/TarjetaKPI';
import UltimosPaquetes from '../components/UltimosPaquetes';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { obtenerResumenDashboard } from '../services/dashboardService';
import { formatearFecha, formatearTasa, formatearUSD, formatearVES } from '../utils/formato';

function estadoKPI(estado, nombre) {
  const item = (estado?.por_estado || []).find((entrada) => entrada.estado === nombre);
  return item ? item.cantidad : 0;
}

function ves(valor) {
  return valor === null || valor === undefined ? '—' : formatearVES(valor);
}

function tasa(valor) {
  return valor === null || valor === undefined ? '—' : formatearTasa(valor);
}

export default function DashboardPage() {
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const nuevaSenal = usePeticionCancelable();

  const cargar = useCallback(async () => {
    const signal = nuevaSenal();
    setCargando(true);
    setError('');
    try {
      setResumen(await obtenerResumenDashboard({ signal }));
    } catch (err) {
      if (!axios.isCancel(err)) setError(extraerError(err));
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, [nuevaSenal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const paquetes = resumen?.paquetes;
  const despachos = resumen?.despachos;
  const facturacion = resumen?.facturacion;

  return (
    <section className="panel-principal dashboard-panel">
      <div className="panel-cabecera">
        <div>
          <h1>Dashboard</h1>
          <p className="texto-suave">Resumen operativo del sistema de envíos.</p>
        </div>
        <button type="button" className="boton-secundario" onClick={cargar} disabled={cargando}>
          <IconoActualizar />
          {cargando ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      {resumen && !cargando && (
        <p className="dashboard-actualizado">
          Actualizado: {formatearFecha(resumen.generado_en)}
        </p>
      )}

      {cargando && !resumen && <p className="estado-carga" role="status">Cargando resumen...</p>}
      {cargando && resumen && <p className="estado-carga" role="status">Actualizando resumen...</p>}

      {error && !resumen && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}
      {error && resumen && (
        <p className="texto-ayuda">
          No se pudo actualizar: {error}. Mostrando los últimos datos disponibles.
        </p>
      )}

      {resumen && (
        <>
          <div className="dashboard-kpis">
            <TarjetaKPI etiqueta="Paquetes" valor={paquetes.total} detalle="Registrados" />
            <TarjetaKPI
              etiqueta="Pendientes"
              valor={estadoKPI(paquetes, 'Pendiente')}
              detalle="Por procesar"
              tono="tono-pendiente"
            />
            <TarjetaKPI
              etiqueta="En tránsito"
              valor={estadoKPI(paquetes, 'En tránsito')}
              detalle="En camino"
              tono="tono-transito"
            />
            <TarjetaKPI
              etiqueta="Entregados"
              valor={estadoKPI(paquetes, 'Entregado')}
              detalle="Completados"
              tono="tono-entregado"
            />
            <TarjetaKPI
              etiqueta="Sin despacho"
              valor={paquetes.sin_despacho}
              detalle="Por asignar"
            />
            <TarjetaKPI
              etiqueta="Despachos activos"
              valor={despachos.activos}
              detalle={`${despachos.programados} programados · ${despachos.en_ruta} en ruta`}
              tono="tono-transito"
            />
            <TarjetaKPI
              etiqueta="Despachos completados"
              valor={despachos.completados}
              detalle={`${despachos.total} despachos en total`}
              tono="tono-entregado"
            />
            <TarjetaKPI
              etiqueta="Facturado hoy"
              valor={formatearUSD(facturacion.hoy.total_usd)}
              detalle={`${facturacion.hoy.cantidad} facturas · ${ves(facturacion.hoy.total_ves)}`}
            />
            <TarjetaKPI
              etiqueta="Facturado histórico"
              valor={formatearUSD(facturacion.historico.total_usd)}
              detalle={`${facturacion.historico.cantidad} facturas · ${ves(facturacion.historico.total_ves)}`}
            />
          </div>

          <div className="dashboard-grid">
            <section className="dashboard-bloque">
              <div className="dashboard-bloque-cabecera">
                <h2>Estados de paquetes</h2>
                <Link className="dashboard-enlace" to="/paquetes">Ver paquetes →</Link>
              </div>
              <DistribucionEstados items={paquetes.por_estado} />
            </section>

            <section className="dashboard-bloque">
              <div className="dashboard-bloque-cabecera">
                <h2>Despachos</h2>
                <Link className="dashboard-enlace" to="/despachos">Ver despachos →</Link>
              </div>
              <DistribucionDespachos despachos={despachos} />
            </section>

            <section className="dashboard-bloque dashboard-bloque-ancho">
              <div className="dashboard-bloque-cabecera">
                <h2>Facturación</h2>
                {facturacion.tasa_configurada ? (
                  <span className="dashboard-tasa">
                    Tasa BCV: Bs. {tasa(facturacion.tasa_bs_por_usd)} / USD
                  </span>
                ) : (
                  <span className="dashboard-tasa">Sin tasa BCV configurada</span>
                )}
              </div>
              <div className="dashboard-resumen-montos">
                <div>
                  <span className="dashboard-kpi-etiqueta">Hoy</span>
                  <strong>{formatearUSD(facturacion.hoy.total_usd)}</strong>
                  <span>{ves(facturacion.hoy.total_ves)}</span>
                </div>
                <div>
                  <span className="dashboard-kpi-etiqueta">Histórico</span>
                  <strong>{formatearUSD(facturacion.historico.total_usd)}</strong>
                  <span>{ves(facturacion.historico.total_ves)}</span>
                </div>
              </div>
              <h3 className="dashboard-subtitulo">Métodos de pago</h3>
              <ResumenMetodosPago items={facturacion.por_metodo} />
            </section>
          </div>

          <UltimosPaquetes items={resumen.ultimos_paquetes} />
        </>
      )}
    </section>
  );
}
