// Espejo de EMAIL_PATRON / DOMINIO_FICTICIO en backend/app/schemas.py.
const EMAIL_PATRON = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const DOMINIO_FICTICIO = '@sistemaenvios.local';

export function normalizarEmail(valor) {
  if (typeof valor !== 'string') return '';
  return valor.trim().toLowerCase();
}

export function esEmailValido(valor) {
  const email = normalizarEmail(valor);
  if (!email || email.length > 255) return false;
  if (email.includes(DOMINIO_FICTICIO)) return false;
  return EMAIL_PATRON.test(email);
}
