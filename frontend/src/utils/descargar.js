import { api, extraerError } from '../api/client';

/**
 * Descarga un CSV autenticado. Si el backend devuelve un error JSON con
 * responseType blob, lo lee y lanza un Error con el mensaje real.
 */
export async function descargarCSV(url, params, nombre) {
  const respuesta = await api.get(url, { params, responseType: 'blob' });
  const tipo = respuesta.data?.type || '';

  if (tipo.includes('application/json') || tipo.includes('text/plain')) {
    let mensaje = 'No se pudo generar el archivo';
    try {
      const texto = await respuesta.data.text();
      const datos = JSON.parse(texto);
      if (datos?.detail) {
        mensaje = Array.isArray(datos.detail)
          ? datos.detail.map((d) => d.msg || JSON.stringify(d)).join('; ')
          : String(datos.detail);
      } else if (Array.isArray(datos?.errores)) {
        mensaje = datos.errores.map((e) => e.msg || JSON.stringify(e)).join('; ');
      }
    } catch { /* cuerpo no legible */ }
    throw new Error(mensaje);
  }

  const blob = new Blob([respuesta.data], { type: 'text/csv;charset=utf-8' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(enlace.href);
}

export { extraerError };
