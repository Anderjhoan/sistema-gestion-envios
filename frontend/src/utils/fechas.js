export function validarRango(desde, hasta) {
  if (desde && hasta && desde > hasta) return 'La fecha inicial no puede ser mayor que la final';
  return '';
}

export function hoyISO() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
