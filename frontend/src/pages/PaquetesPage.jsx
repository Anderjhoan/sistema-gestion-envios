import { useCallback, useEffect, useState } from 'react';
import { axios, extraerError } from '../api/client';
import ConfirmDialog from '../components/ConfirmDialog';
import { IconoMas } from '../components/Iconos';
import EtiquetaPaquete from '../components/EtiquetaPaquete';
import FacturaForm from '../components/FacturaForm';
import FacturaPreview from '../components/FacturaPreview';
import FiltrosPaquetes from '../components/FiltrosPaquetes';
import HistorialPaquete from '../components/HistorialPaquete';
import IndicadorTasaBCV from '../components/IndicadorTasaBCV';
import Modal from '../components/Modal';
import PaqueteForm from '../components/PaqueteForm';
import RutaPaqueteDetalle from '../components/RutaPaqueteDetalle';
import TablaPaquetes from '../components/TablaPaquetes';
import TasaCambioForm from '../components/TasaCambioForm';
import { useToast } from '../components/Toast';
import useDebouncedCallback from '../hooks/useDebouncedCallback';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { isAdmin } from '../services/authService';
import { emitirFactura, obtenerFactura } from '../services/facturasService';
import {
  actualizarPaquete,
  crearPaquete,
  eliminarPaquete,
  exportarPaquetes,
  listarPaquetes,
} from '../services/paquetesService';
import {
  actualizarTasa,
  obtenerTasa,
  sincronizarTasa,
} from '../services/tasasService';

const FILTROS_INICIALES = {
  pagina: 1,
  porPagina: 20,
  estado: '',
  destinoCiudad: '',
  tipo: '',
  usuarioId: null,
  desde: '',
  hasta: '',
};

function hayFiltros(filtros) {
  return Boolean(
    filtros.estado || filtros.destinoCiudad || filtros.tipo ||
    filtros.usuarioId || filtros.desde || filtros.hasta,
  );
}

export default function PaquetesPage() {
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState('');
  const [confirmando, setConfirmando] = useState(null);
  const [historial, setHistorial] = useState(null);
  const [tasa, setTasa] = useState(null);
  const [modalTasa, setModalTasa] = useState(false);
  const [facturaModal, setFacturaModal] = useState(null);
  const [facturaVista, setFacturaVista] = useState(null);
  const [rutaPaquete, setRutaPaquete] = useState(null);
  const [etiqueta, setEtiqueta] = useState(null);
  const [guardandoFactura, setGuardandoFactura] = useState(false);
  const [errorFactura, setErrorFactura] = useState('');
  const [sincronizando, setSincronizando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [cargandoFactura, setCargandoFactura] = useState(false);
  const [errorFacturaVista, setErrorFacturaVista] = useState('');
  const toast = useToast();
  const nuevaSenal = usePeticionCancelable();
  const esAdmin = isAdmin();
  const puedeEliminar = esAdmin;

  const cargar = useCallback(async () => {
    if (filtros.desde && filtros.hasta && filtros.desde > filtros.hasta) {
      setError('La fecha inicial no puede ser mayor que la final');
      return;
    }
    const signal = nuevaSenal();
    setCargando(true);
    setError('');
    try {
      const data = await listarPaquetes({ ...filtros, signal });
      setResultado(data);
    } catch (err) {
      if (!axios.isCancel(err)) setError(extraerError(err));
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, [filtros, nuevaSenal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    const control = new AbortController();
    obtenerTasa({ signal: control.signal }).then(setTasa).catch(() => {});
    return () => control.abort();
  }, []);

  async function guardarTasa(valor) {
    setSincronizando(true);
    try {
      const datos = await actualizarTasa(valor);
      setTasa(datos);
      setModalTasa(false);
      toast.exito('Tasa de cambio actualizada');
    } catch (err) {
      setErrorFactura(extraerError(err));
    } finally {
      setSincronizando(false);
    }
  }

  async function sincronizar() {
    setSincronizando(true);
    try {
      setTasa(await sincronizarTasa());
      toast.exito('Tasa BCV sincronizada');
    } catch (err) {
      const mensaje = extraerError(err);
      setErrorFactura(mensaje);
      toast.error(mensaje);
    } finally {
      setSincronizando(false);
    }
  }

  async function exportar() {
    setExportando(true);
    try {
      await exportarPaquetes(filtros);
      toast.exito('Archivo CSV descargado');
    } catch (err) {
      toast.error(extraerError(err));
    } finally {
      setExportando(false);
    }
  }

  async function verFactura(paquete) {
    const control = new AbortController();
    setCargandoFactura(true);
    setErrorFacturaVista('');
    try {
      setFacturaVista(await obtenerFactura(paquete.id, { signal: control.signal }));
      setFacturaModal(null);
    } catch (err) {
      if (axios.isCancel(err)) return;
      const mensaje = extraerError(err);
      setErrorFacturaVista(mensaje);
      toast.error(mensaje);
    } finally {
      if (!control.signal.aborted) setCargandoFactura(false);
    }
  }

  async function abrirFactura(paquete) {
    setErrorFactura('');
    if (paquete.factura_id) {
      await verFactura(paquete);
      return;
    }
    setFacturaModal(paquete);
  }

  async function emitir(datos) {
    setGuardandoFactura(true);
    setErrorFactura('');
    try {
      const factura = await emitirFactura(facturaModal.id, datos);
      setFacturaModal(null);
      setFacturaVista(factura);
      toast.exito(`Factura ${factura.correlativo} emitida`);
      await cargar();
    } catch (err) {
      if (err.response?.status === 409 && facturaModal) {
        await verFactura(facturaModal);
      } else {
        setErrorFactura(extraerError(err));
      }
    } finally {
      setGuardandoFactura(false);
    }
  }

  function cambiarFiltros(nuevos) {
    setFiltros(nuevos);
  }

  const cambiarCiudadDebounced = useDebouncedCallback((valor) => {
    setFiltros((prev) => ({ ...prev, destinoCiudad: valor, pagina: 1 }));
  }, 350);

  function cambiarPagina(pagina) {
    setFiltros((prev) => ({ ...prev, pagina }));
  }

  function cambiarPorPagina(porPagina, pagina) {
    setFiltros((prev) => ({ ...prev, porPagina, pagina }));
  }

  function abrirCrear() {
    setErrorForm('');
    setModal({ modo: 'crear' });
  }

  function abrirEditar(paquete) {
    setErrorForm('');
    setModal({ modo: 'editar', paquete });
  }

  async function guardar(datos) {
    setGuardando(true);
    setErrorForm('');
    try {
      if (modal.modo === 'editar') {
        await actualizarPaquete(modal.paquete.id, datos);
      } else {
        await crearPaquete(datos);
      }
      setModal(null);
      toast.exito(modal.modo === 'editar' ? 'Paquete actualizado' : 'Paquete creado');
      await cargar();
    } catch (err) {
      setErrorForm(extraerError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarEliminacion() {
    setGuardando(true);
    try {
      await eliminarPaquete(confirmando.id);
      const codigo = confirmando.codigo;
      setConfirmando(null);
      toast.exito(`Paquete ${codigo} eliminado`);
      await cargar();
    } catch (err) {
      toast.error(extraerError(err));
      setConfirmando(null);
    } finally {
      setGuardando(false);
    }
  }

  const items = resultado?.items ?? [];

  return (
    <section className="panel-principal">
      <div className="panel-cabecera">
        <div>
          <h1>Paquetes</h1>
          <p className="texto-suave">Gestiona los envíos registrados en el sistema.</p>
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
            Nuevo paquete
          </button>
        </div>
      </div>

      <IndicadorTasaBCV
        tasa={tasa}
        esAdmin={esAdmin}
        onAbrir={() => { setErrorFactura(''); setModalTasa(true); }}
        onSincronizar={sincronizar}
        cargando={sincronizando}
      />

      <FiltrosPaquetes
        filtros={filtros}
        onChange={cambiarFiltros}
        onCiudadChange={cambiarCiudadDebounced}
        onLimpiar={() => setFiltros({ ...FILTROS_INICIALES, porPagina: filtros.porPagina })}
      />

      {error && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}

      {cargando && <p className="estado-carga" role="status">Cargando paquetes...</p>}

      {!cargando && !error && (
        <TablaPaquetes
          items={items}
          total={resultado?.total ?? 0}
          pagina={resultado?.pagina ?? 1}
          porPagina={resultado?.por_pagina ?? filtros.porPagina}
          puedeEliminar={puedeEliminar}
          vacioTitulo={hayFiltros(filtros) ? 'No hay paquetes con estos filtros' : 'Aún no hay paquetes registrados'}
          vacioDetalle={hayFiltros(filtros) ? 'Prueba a quitar alguno de los filtros aplicados.' : 'Crea el primer paquete para empezar.'}
          vacioAccion={hayFiltros(filtros) ? (
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setFiltros({ ...FILTROS_INICIALES, porPagina: filtros.porPagina })}
            >
              Limpiar filtros
            </button>
          ) : (
            <button type="button" className="boton-secundario" onClick={abrirCrear}>
              Nuevo paquete
            </button>
          )}
          onEditar={abrirEditar}
          onEliminar={setConfirmando}
          onHistorial={setHistorial}
          onFactura={abrirFactura}
          onEtiqueta={setEtiqueta}
          onMapa={setRutaPaquete}
          onPaginaChange={cambiarPagina}
          onPorPaginaChange={cambiarPorPagina}
        />
      )}

      {cargandoFactura && <p className="estado-carga" role="status">Cargando factura...</p>}
      {errorFacturaVista && !cargandoFactura && (
        <p className="error-mensaje" role="alert">
          {errorFacturaVista}
          <button type="button" className="boton-link" onClick={() => setErrorFacturaVista('')}>Cerrar</button>
        </p>
      )}

      {modal && (
        <Modal
          titulo={modal.modo === 'editar' ? 'Editar paquete' : 'Nuevo paquete'}
          onCerrar={() => setModal(null)}
        >
          <PaqueteForm
            initial={modal.paquete}
            onSubmit={guardar}
            onCancelar={() => setModal(null)}
            error={errorForm}
            cargando={guardando}
          />
        </Modal>
      )}

      {historial && (
        <Modal titulo={`Historial — ${historial.codigo}`} onCerrar={() => setHistorial(null)}>
          <HistorialPaquete paquete={historial} />
        </Modal>
      )}

      {etiqueta && (
        <EtiquetaPaquete paquete={etiqueta} onCerrar={() => setEtiqueta(null)} />
      )}

      {rutaPaquete && (
        <Modal
          titulo={`Ruta — ${rutaPaquete.codigo}`}
          className="modal-mapa"
          onCerrar={() => setRutaPaquete(null)}
        >
          <RutaPaqueteDetalle paquete={rutaPaquete} onCerrar={() => setRutaPaquete(null)} />
        </Modal>
      )}

      {modalTasa && (
        <Modal titulo="Tasa de cambio BCV" onCerrar={() => setModalTasa(false)}>
          <TasaCambioForm
            tasa={tasa}
            esAdmin={esAdmin}
            onGuardar={guardarTasa}
            onSincronizar={sincronizar}
            onCancelar={() => setModalTasa(false)}
            cargando={sincronizando}
            error={errorFactura}
          />
        </Modal>
      )}

      {facturaModal && (
        <Modal titulo={`Factura — ${facturaModal.codigo}`} onCerrar={() => setFacturaModal(null)}>
          <FacturaForm
            paquete={facturaModal}
            tasa={tasa}
            onSubmit={emitir}
            onCancelar={() => setFacturaModal(null)}
            cargando={guardandoFactura}
            error={errorFactura}
          />
        </Modal>
      )}

      {facturaVista && (
        <FacturaPreview factura={facturaVista} onCerrar={() => setFacturaVista(null)} />
      )}

      {confirmando && (
        <ConfirmDialog
          mensaje={`¿Eliminar el paquete "${confirmando.codigo}"? Esta acción no se puede deshacer.`}
          onConfirmar={confirmarEliminacion}
          onCancelar={() => setConfirmando(null)}
          cargando={guardando}
        />
      )}
    </section>
  );
}
