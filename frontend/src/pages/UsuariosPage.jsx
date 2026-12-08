import { useCallback, useEffect, useState } from 'react';
import { axios, extraerError } from '../api/client';
import ConfirmDialog from '../components/ConfirmDialog';
import { IconoEditar, IconoMas, IconoPower, IconoRol } from '../components/Iconos';
import Modal from '../components/Modal';
import Paginacion from '../components/Paginacion';
import EstadoTabla from '../components/EstadoTabla';
import { useToast } from '../components/Toast';
import usePeticionCancelable from '../hooks/usePeticionCancelable';
import { formatearFecha } from '../utils/formato';
import { getUsuario } from '../services/authService';
import {
  actualizarUsuario,
  cambiarActivo,
  cambiarRol,
  listarUsuarios,
  registrarUsuario,
} from '../services/usuariosService';

export default function UsuariosPage() {
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(20);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [errorAccion, setErrorAccion] = useState('');
  const toast = useToast();
  const nuevaSenal = usePeticionCancelable();
  const usuarioActual = getUsuario();

  const cargar = useCallback(async () => {
    const signal = nuevaSenal();
    setCargando(true);
    setError('');
    try {
      const data = await listarUsuarios({ pagina, porPagina, signal });
      setResultado(data);
    } catch (err) {
      if (!axios.isCancel(err)) setError(extraerError(err));
    } finally {
      if (!signal.aborted) setCargando(false);
    }
  }, [pagina, porPagina, nuevaSenal]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  function abrirRegistro() {
    setErrorAccion('');
    setModal({ modo: 'crear' });
  }

  function abrirEdicion(usuario) {
    setErrorAccion('');
    setModal({ modo: 'editar', usuario });
  }

  async function guardar(datos) {
    setProcesando(true);
    setErrorAccion('');
    try {
      if (modal.modo === 'editar') {
        await actualizarUsuario(modal.usuario.id, datos);
      } else {
        await registrarUsuario(datos);
      }
      setModal(null);
      toast.exito(modal.modo === 'editar' ? 'Usuario actualizado' : 'Usuario creado');
      await cargar();
    } catch (err) {
      setErrorAccion(extraerError(err));
    } finally {
      setProcesando(false);
    }
  }

  function pedirCambioRol(usuario) {
    if (usuario.id === usuarioActual?.id) {
      setError('No puedes cambiar tu propio rol. Usa otro administrador para hacerlo.');
      return;
    }
    setError('');
    setErrorAccion('');
    setConfirmacion({
      tipo: 'rol',
      usuario,
      nuevoRol: usuario.rol === 'admin' ? 'operador' : 'admin',
    });
  }

  function pedirCambioActivo(usuario) {
    if (usuario.id === usuarioActual?.id && usuario.activo) {
      setError('No puedes desactivar tu propio usuario.');
      return;
    }
    setError('');
    setErrorAccion('');
    setConfirmacion({ tipo: 'activo', usuario, nuevoActivo: !usuario.activo });
  }

  async function confirmarAccion() {
    setProcesando(true);
    try {
      const accion = confirmacion.tipo === 'rol' ? 'Rol actualizado' : (confirmacion.nuevoActivo ? 'Usuario activado' : 'Usuario desactivado');
      if (confirmacion.tipo === 'rol') {
        await cambiarRol(confirmacion.usuario.id, confirmacion.nuevoRol);
      } else {
        await cambiarActivo(confirmacion.usuario.id, confirmacion.nuevoActivo);
      }
      setConfirmacion(null);
      toast.exito(accion);
      await cargar();
    } catch (err) {
      toast.error(extraerError(err));
      setConfirmacion(null);
    } finally {
      setProcesando(false);
    }
  }

  function cambiarPagina(nueva) {
    setPagina(nueva);
  }

  function cambiarPorPagina(nuevo, nuevaPagina) {
    setPorPagina(nuevo);
    setPagina(nuevaPagina);
  }

  const items = resultado?.items ?? [];

  return (
    <section className="panel-principal">
      <div className="panel-cabecera">
        <div>
          <h1>Usuarios</h1>
          <p className="texto-suave">Gestiona las cuentas y permisos del sistema.</p>
        </div>
        <button type="button" className="btn-primario" onClick={abrirRegistro}>
          <IconoMas />
          Nuevo usuario
        </button>
      </div>

      {error && (
        <p className="error-mensaje" role="alert">
          {error} <button type="button" className="boton-link" onClick={cargar}>Reintentar</button>
        </p>
      )}
      {cargando && <p className="estado-carga" role="status">Cargando usuarios...</p>}

      {!cargando && !error && resultado && (
        <>
          <div className="tabla-scroll">
            <table className="tabla-datos">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Usuario</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Creación</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <EstadoTabla
                    colSpan={8}
                    titulo="Aún no hay usuarios registrados"
                    detalle="Crea el primer usuario para empezar."
                    accion={<button type="button" className="boton-secundario" onClick={abrirRegistro}>Nuevo usuario</button>}
                  />
                ) : items.map((usuario) => (
                  <tr key={usuario.id}>
                    <td>{usuario.id}</td>
                    <td>{usuario.nombre_completo}</td>
                    <td>{usuario.usuario}</td>
                    <td>{usuario.email || <span className="correo-sin-valor">Sin correo</span>}</td>
                    <td>
                      <span className={`rol-badge rol-${usuario.rol}`}>{usuario.rol}</span>
                    </td>
                    <td>
                      <span className={`estado-chip ${usuario.activo ? 'estado-entregado' : 'estado-cancelado'}`}>
                        {usuario.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="celda-ajustada">{formatearFecha(usuario.fecha_creacion)}</td>
                    <td className="acciones-tabla">
                      <div className="acciones-grupo">
                        <button
                          type="button"
                          className="boton-accion btn-editar"
                          onClick={() => abrirEdicion(usuario)}
                          title="Editar usuario"
                        >
                          <IconoEditar />
                          Editar
                        </button>
                        <button
                          type="button"
                          className="boton-accion btn-rol"
                          onClick={() => pedirCambioRol(usuario)}
                          title="Cambiar rol"
                        >
                          <IconoRol />
                          Cambiar rol
                        </button>
                        <button
                          type="button"
                          className={`boton-accion ${usuario.activo ? 'btn-eliminar' : 'btn-completar'}`}
                          onClick={() => pedirCambioActivo(usuario)}
                          title={usuario.activo ? 'Desactivar usuario' : 'Activar usuario'}
                        >
                          <IconoPower />
                          {usuario.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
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
              onChange={cambiarPagina}
              onPorPaginaChange={cambiarPorPagina}
            />
          )}
        </>
      )}

      {modal && (
        <Modal
          titulo={modal.modo === 'editar' ? 'Editar usuario' : 'Nuevo usuario'}
          onCerrar={() => setModal(null)}
        >
          <UsuarioForm
            initial={modal.usuario}
            esEdicion={modal.modo === 'editar'}
            permiteAdmin
            onSubmit={guardar}
            onCancelar={() => setModal(null)}
            error={errorAccion}
            cargando={procesando}
          />
        </Modal>
      )}

      {confirmacion && (
        <ConfirmDialog
          titulo={confirmacion.tipo === 'rol' ? 'Cambiar rol' : 'Cambiar estado'}
          mensaje={
            confirmacion.tipo === 'rol'
              ? `¿Cambiar el rol de "${confirmacion.usuario.usuario}" a "${confirmacion.nuevoRol}"?`
              : `¿${confirmacion.nuevoActivo ? 'Activar' : 'Desactivar'} al usuario "${confirmacion.usuario.usuario}"?`
          }
          etiquetaConfirmar={confirmacion.tipo === 'rol' ? 'Cambiar' : confirmacion.nuevoActivo ? 'Activar' : 'Desactivar'}
          peligro={confirmacion.tipo === 'activo' ? !confirmacion.nuevoActivo : false}
          onConfirmar={confirmarAccion}
          onCancelar={() => setConfirmacion(null)}
          cargando={procesando}
        />
      )}
    </section>
  );
}
