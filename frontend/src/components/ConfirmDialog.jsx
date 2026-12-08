import { useEffect, useRef } from 'react';
import Modal from './Modal';

export default function ConfirmDialog({
  titulo = 'Confirmar acción',
  mensaje,
  etiquetaConfirmar = 'Eliminar',
  peligro = true,
  onConfirmar,
  onCancelar,
  cargando,
}) {
  const cancelarRef = useRef(null);

  useEffect(() => {
    cancelarRef.current?.focus();
  }, []);

  return (
    <Modal titulo={titulo} onCerrar={onCancelar} alertdialog>
      <div className="confirm-dialog">
        <p>{mensaje}</p>
        <div className="acciones-modal">
          <button ref={cancelarRef} type="button" className="boton-secundario" onClick={onCancelar}>
            Cancelar
          </button>
          <button
            type="button"
            className={peligro ? 'boton-peligro' : undefined}
            onClick={onConfirmar}
            disabled={cargando}
          >
            {cargando ? 'Procesando...' : etiquetaConfirmar}
          </button>
        </div>
      </div>
    </Modal>
  );
}
