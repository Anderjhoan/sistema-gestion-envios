// Iconos SVG minimalistas e inline. Sin dependencias externas; heredan el
// color del botón que los contiene mediante `stroke="currentColor"`.

function Icono({ children, tamaño = 16 }) {
  return (
    <svg
      width={tamaño}
      height={tamaño}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="icono"
    >
      {children}
    </svg>
  );
}

export function IconoMas(props) {
  return <Icono {...props}><path d="M12 5v14M5 12h14" /></Icono>;
}

export function IconoActualizar(props) {
  return (
    <Icono {...props}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 5v6h-6" />
    </Icono>
  );
}

export function IconoSincronizar(props) {
  return (
    <Icono {...props}>
      <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <path d="M3 21v-5h5" />
      <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
      <path d="M21 3v5h-5" />
    </Icono>
  );
}

export function IconoSalir(props) {
  return (
    <Icono {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </Icono>
  );
}

export function IconoMapa(props) {
  return (
    <Icono {...props}>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </Icono>
  );
}

export function IconoFactura(props) {
  return (
    <Icono {...props}>
      <path d="M5 3h14v18l-3-2-3 2-2-2-2 2-4-2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </Icono>
  );
}

export function IconoHistorial(props) {
  return (
    <Icono {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3.5 2" />
    </Icono>
  );
}

export function IconoEditar(props) {
  return (
    <Icono {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" />
    </Icono>
  );
}

export function IconoEliminar(props) {
  return (
    <Icono {...props}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
      <path d="M10 11v5M14 11v5" />
    </Icono>
  );
}

export function IconoManifiesto(props) {
  return (
    <Icono {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h6" />
    </Icono>
  );
}

export function IconoRuta(props) {
  return (
    <Icono {...props}>
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
      <path d="M7 19h5a4 4 0 0 0 0-8h-1a4 4 0 0 1 0-8h6" />
    </Icono>
  );
}

export function IconoCompletar(props) {
  return (
    <Icono {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </Icono>
  );
}

export function IconoRol(props) {
  return (
    <Icono {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
    </Icono>
  );
}

export function IconoPower(props) {
  return (
    <Icono {...props}>
      <path d="M12 3v9" />
      <path d="M18.4 6.6a9 9 0 1 1-12.8 0" />
    </Icono>
  );
}

export function IconoImprimir(props) {
  return (
    <Icono {...props}>
      <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <path d="M6 14h12v8H6z" />
    </Icono>
  );
}

export function IconoCerrar(props) {
  return (
    <Icono {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </Icono>
  );
}

export function IconoVerificar(props) {
  return (
    <Icono {...props}>
      <path d="m5 12 4 4L19 6" />
    </Icono>
  );
}
