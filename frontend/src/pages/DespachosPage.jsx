import { useCallback, useEffect, useState } from 'react';
import { axios, extraerError } from '../api/client';
import ConfirmDialog from '../components/ConfirmDialog';
import EnvioForm from '../components/EnvioForm';
import GuiaDespacho from '../components/GuiaDespacho';
import { IconoMas } from '../components/Iconos';
import FiltroOperador from '../components/FiltroOperador';
import RangoFechas from '../components/RangoFechas';
import EstadoChip from '../components/EstadoChip';
import Modal from '../components/Modal';
import RutaDespachoDetalle from '../components/RutaDespachoDetalle';
import TablaEnvios from '../components/TablaEnvios';
import { useToast } from '../components/Toast';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { isAdmin } from '../services/authService';
import {
  actualizarEnvio,
  cambiarEstadoEnvio,
  crearEnvio,
  ESTADOS_ENVIO,
  exportarEnvios,
  eliminarEnvio,
  listarEnvios,
  obtenerEnvio,
} from '../services/enviosService';

const FILTROS_INICIALES = {
  pagina: 1,
  porPagina: 20,
  estado: '',
  usuarioId: null,
  desde: '',
  hasta: '',
};

function hayFiltros(filtros) {
  return Boolean(filtros.estado || filtros.usuarioId || filtros.desde || filtros.hasta);
}

export default function DespachosPage() {
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [rutaEnvio, setRutaEnvio] = useState(null);
  const [guia, setGuia] = useState(null);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [accionando, setAccionando] = useState(false);
  const [confirmando, setConfirmando] = useState(null);
  const [cambioEstado, setCambioEstado] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const toast = useToast();
  const nuevaSenal = usePeticionCancelable();
  const puedeEliminar = isAdmin();

  const cargar = useCallback(async () => {
    if (filtros.desde && filtros.hasta && filtros.desde > filtros.hasta) {
      setError('La fecha inicial no puede ser mayor que la final');
      return;
    }
    const signal = nuevaSenal();
    setCargando(true);
    setError('');
    try {
      const res = await listarEnvios({ ...filtros, signal });
      // `res.items ?? res`: soporta tanto la respuesta paginada como un array
      // plano (backend no reiniciado), sin perder el totalReportado.
      const items = res?.items ?? (Array.isArray(res) ? res : []);
      setResultado({
        total: res?.total ?? items.length,
        pagina: res?.pagina ?? 1,
        por_pagina: res?.por_pagina ?? filtros.porPagina,
        items,
      });
    } catch (err) {
      if (!axios.isCancel(err)) setError(extraerError(err));
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, [filtros, nuevaSenal]);

  useEffect(() => { cargar(); }, [cargar]);

  function cambiarPagina(pagina) {
    setFiltros((prev) => ({ ...prev, pagina }));
  }

  function cambiarPorPagina(porPagina, pagina) {
    setFiltros((prev) => ({ ...prev, porPagina, pagina }));
  }

  function limpiarFiltros() {
    setFiltros({ ...FILTROS_INICIALES, porPagina: filtros.porPagina });
  }

  async function exportar() {
    setExportando(true);
    try {
      await exportarEnvios(filtros);
      toast.exito('Archivo CSV descargado');
    } catch (err) {
      toast.error(extraerError(err));
    } finally {
      setExportando(false);
    }
  }

  function abrirCrear() {
    setErrorForm('');
    setModal({ modo: 'crear' });
  }

  async function abrirEditar(envio) {
    setErrorForm('');
    setCargandoDetalle(true);
    const control = new AbortController();
    try {
      const completo = await obtenerEnvio(envio.id, { signal: control.signal });
      setModal({ modo: 'editar', envio: completo });
    } catch (err) {
      if (!axios.isCancel(err)) toast.error(extraerError(err));
    } finally {
      if (!control.signal.aborted) setCargandoDetalle(false);
    }
  }

  async function guardar(datos) {
    setGuardando(true);
    setErrorForm('');
    try {
      const resultado = modal.modo === 'editar'
        ? await actualizarEnvio(modal.envio.id, datos)
        : await crearEnvio(datos);
      setModal(null);
      setDetalle((prev) => (modal.modo === 'editar' && prev?.id === modal.envio.id ? resultado : prev));
      toast.exito(modal.modo === 'editar' ? 'Despacho actualizado' : 'Despacho creado');
      await cargar();
    } catch (err) {
      setErrorForm(extraerError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function verDetalle(envio) {
    const control = new AbortController();
    setCargandoDetalle(true);
    try {
      setDetalle(await obtenerEnvio(envio.id, { signal: control.signal }));
    } catch (err) {
      if (!axios.isCancel(err)) toast.error(extraerError(err));
    } finally {
      if (!control.signal.aborted) setCargandoDetalle(false);
    }
  }

  async function verGuia(envio) {
    const control = new AbortController();
    try {
      setGuia(await obtenerEnvio(envio.id, { signal: control.signal }));
    } catch (err) {
      if (!axios.isCancel(err)) toast.error(extraerError(err));
    }
  }

  function pedirAvance(envio, estado) {
    setCambioEstado({ envio, estado });
  }

  async function avanzar() {
    const { envio, estado } = cambioEstado;
    setAccionando(true);
    try {
      const actualizado = await cambiarEstadoEnvio(envio.id, estado);
      setDetalle((prev) => (prev && prev.id === envio.id ? actualizado : prev));
      setCambioEstado(null);
      toast.exito(estado === 'En ruta' ? 'Ruta iniciada' : 'Despacho completado');
      await cargar();
    } catch (err) {
      toast.error(extraerError(err));
      setCambioEstado(null);
    } finally {
      setAccionando(false);
    }
  }

  async function confirmarEliminacion() {
    setGuardando(true);
    try {
      const id = confirmando.id;
      await eliminarEnvio(id);
      const codigo = confirmando.codigo;
      setConfirmando(null);
      setDetalle((prev) => (prev?.id === id ? null : prev));
      setRutaEnvio((prev) => (prev?.id === id ? null : prev));
      setModal((prev) => (prev?.modo === 'editar' && prev.envio.id === id ? null : prev));
      toast.exito(`Despacho ${codigo} eliminado`);
      await cargar();
    } catch (err) {
      toast.error(extraerError(err));
      setConfirmando(null);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="panel-principal panel-despachos">
      <div className="panel-cabecera">
        <div>
          <h1>Despachos</h1>
          <p className="texto-suave">Agrupa paquetes de distintos remitentes en un mismo recorrido.</p>
        </div>
        <div className="acciones-grupo">
          <button
            type="button"
            className="boton-secundario"
            onClick={exportar}
            disabled={exportando}
          >
            {exportando ? 'Exportando...' : 'Exportar CSV'}
          </button>
          <button type="button" className="btn-primario" onClick={abrirCrear}>
            <IconoMas />
            Nuevo despacho
          </button>
        </div>
      </div>

      <div className="filtros">
        <div className="campo-filtro">
          <label htmlFor="d-estado">Estado</label>
          <select
            id="d-estado"
            value={filtros.estado}
            onChange={(e) => setFiltros((prev) => ({ ...prev, estado: e.target.value, pagina: 1 }))}
          >
            <option value="">Todos</option>
            {ESTADOS_ENVIO.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <FiltroOperador
          value={filtros.usuarioId}
          onChange={(id) => setFiltros((prev) => ({ ...prev, usuarioId: id, pagina: 1 }))}
        />
        <RangoFechas
          desde={filtros.desde}
          hasta={filtros.hasta}
          onChange={({ desde, hasta }) => setFiltros((prev) => ({ ...prev, desde, hasta, pagina: 1 }))}
        />
        <button
          type="button"
          className="boton-secundario"
          onClick={limpiarFiltros}
        >
          Limpiar filtros
        </button>
      </div>

      {error && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}
      {cargando && <p className="estado-carga" role="status">Cargando despachos...</p>}
      {cargandoDetalle && <p className="estado-carga" role="status">Cargando detalle...</p>}

      {!cargando && !error && (
        <TablaEnvios
          items={resultado?.items ?? []}
          total={resultado?.total ?? 0}
          pagina={resultado?.pagina ?? 1}
          porPagina={resultado?.por_pagina ?? filtros.porPagina}
          onPaginaChange={cambiarPagina}
          onPorPaginaChange={cambiarPorPagina}
          onVer={verDetalle}
          onGuia={verGuia}
          onRuta={setRutaEnvio}
          onEditar={abrirEditar}
          onEliminar={setConfirmando}
          onIniciar={(envio) => pedirAvance(envio, 'En ruta')}
          onCompletar={(envio) => pedirAvance(envio, 'Completado')}
          accionando={accionando || cargandoDetalle}
          puedeEliminar={puedeEliminar}
          vacioTitulo={hayFiltros(filtros) ? 'No hay despachos con estos filtros' : 'Aún no hay despachos registrados'}
          vacioDetalle={hayFiltros(filtros) ? 'Prueba a quitar alguno de los filtros aplicados.' : 'Crea un despacho para agrupar paquetes en una ruta.'}
          vacioAccion={hayFiltros(filtros) ? (
            <button type="button" className="boton-secundario" onClick={limpiarFiltros}>
              Limpiar filtros
            </button>
          ) : (
            <button type="button" className="boton-secundario" onClick={abrirCrear}>Nuevo despacho</button>
          )}
        />
      )}

      {modal && (
        <Modal
          titulo={modal.modo === 'editar' ? `Editar despacho — ${modal.envio.codigo}` : 'Nuevo despacho'}
          onCerrar={() => setModal(null)}
        >
          <EnvioForm
            key={`${modal.modo}-${modal.envio?.id || 'nuevo'}`}
            initial={modal.modo === 'editar' ? modal.envio : null}
            onSubmit={guardar}
            onCancelar={() => setModal(null)}
            error={errorForm}
            cargando={guardando}
          />
        </Modal>
      )}

      {guia && <GuiaDespacho envio={guia} onCerrar={() => setGuia(null)} />}

      {rutaEnvio && (
        <Modal
          titulo={`Ruta — ${rutaEnvio.codigo}`}
          className="modal-mapa"
          onCerrar={() => setRutaEnvio(null)}
        >
          <RutaDespachoDetalle envio={rutaEnvio} onCerrar={() => setRutaEnvio(null)} />
        </Modal>
      )}

      {detalle && (
        <Modal
          titulo={`Manifiesto — ${detalle.codigo}`}
          className="modal-manifiesto"
          onCerrar={() => setDetalle(null)}
        >
          <div className="manifiesto">
            <div className="manifiesto-cabecera">
              <div><span className="rastreo-etiqueta">Estado</span><EstadoChip estado={detalle.estado} /></div>
              <div><span className="rastreo-etiqueta">Paquetes</span><strong>{detalle.cantidad_paquetes}</strong></div>
              <div><span className="rastreo-etiqueta">Peso total</span><strong>{Number(detalle.peso_total).toFixed(2)} kg</strong></div>
              <div><span className="rastreo-etiqueta">Distancia</span><strong>{detalle.distancia_km == null ? '—' : `${Number(detalle.distancia_km).toFixed(2)} km`}</strong></div>
              <div><span className="rastreo-etiqueta">Costo operativo</span><strong>{detalle.costo_operativo == null ? '—' : Number(detalle.costo_operativo).toFixed(2)}</strong></div>
            </div>
            {detalle.descripcion && <p><strong>Ruta:</strong> {detalle.descripcion}</p>}
            {detalle.notas && <p><strong>Notas:</strong> {detalle.notas}</p>}

            <h3>Paquetes del despacho</h3>
            {detalle.paquetes.length === 0 ? (
              <p className="texto-ayuda">Este despacho no tiene paquetes asociados.</p>
            ) : (
              <div className="manifiesto-tabla-scroll">
                <table className="tabla-datos">
                  <thead>
                    <tr>
                      <th>Código</th><th>Remitente</th><th>Destinatario</th>
                      <th>Destino</th><th>Peso</th><th>Tipo</th><th>Estado</th><th>Costo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalle.paquetes.map((paquete) => (
                      <tr key={paquete.id}>
                        <td className="celda-ajustada">{paquete.codigo}</td>
                        <td>{paquete.remitente}</td>
                        <td>{paquete.destinatario}</td>
                        <td>{paquete.destino_ciudad}</td>
                        <td className="celda-ajustada">{Number(paquete.peso).toFixed(2)} kg</td>
                        <td className="celda-ajustada">{paquete.tipo}</td>
                        <td><EstadoChip estado={paquete.estado} /></td>
                        <td className="celda-ajustada">{Number(paquete.costo).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="acciones-modal">
              {detalle.estado === 'Programado' && (
                <button type="button" disabled={accionando} onClick={() => pedirAvance(detalle, 'En ruta')}>
                  Iniciar ruta
                </button>
              )}
              {detalle.estado === 'En ruta' && (
                <button type="button" disabled={accionando} onClick={() => pedirAvance(detalle, 'Completado')}>
                  Completar despacho
                </button>
              )}
              <button type="button" className="boton-secundario" onClick={() => setDetalle(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {cambioEstado && (
        <ConfirmDialog
          titulo={cambioEstado.estado === 'En ruta' ? 'Iniciar ruta' : 'Completar despacho'}
          mensaje={
            cambioEstado.estado === 'En ruta'
              ? `¿Iniciar la ruta del despacho "${cambioEstado.envio.codigo}"? Sus paquetes pasarán a "En tránsito".`
              : `¿Marcar como completado el despacho "${cambioEstado.envio.codigo}"? Sus paquetes pasarán a "Entregado". Esta acción no se puede deshacer.`
          }
          etiquetaConfirmar={cambioEstado.estado === 'En ruta' ? 'Iniciar ruta' : 'Completar'}
          peligro={false}
          onConfirmar={avanzar}
          onCancelar={() => setCambioEstado(null)}
          cargando={accionando}
        />
      )}

      {confirmando && (
        <ConfirmDialog
          mensaje={`¿Eliminar el despacho "${confirmando.codigo}"? Sus paquetes se desvincularán y volverán a Pendiente. Esta acción no se puede deshacer.`}
          onConfirmar={confirmarEliminacion}
          onCancelar={() => setConfirmando(null)}
          cargando={guardando}
        />
      )}
    </section>
  );
}
