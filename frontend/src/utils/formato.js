export function formatearUSD(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return '—';
  return `$${numero.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatearVES(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return '—';
  return `Bs. ${numero.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatearTasa(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return '—';
  return numero.toLocaleString('es-VE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

export function formatearFecha(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calcularMontos(subtotal, porcentajeIva, tasa) {
  const base = Math.round(Number(subtotal) * 100) / 100;
  const iva = Math.round(base * Number(porcentajeIva)) / 100;
  const totalUsd = Math.round((base + iva) * 100) / 100;
  const totalVes = Math.round(totalUsd * Number(tasa) * 100) / 100;
  return { subtotal: base, iva, totalUsd, totalVes };
}
