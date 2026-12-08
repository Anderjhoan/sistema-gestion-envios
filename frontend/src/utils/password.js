// Espejo de _validar_password en backend/app/schemas.py.
export function validarPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return 'Debe tener entre 8 y 72 caracteres';
  }
  if (!/[A-Z]/.test(password)) return 'Debe incluir una mayúscula';
  if (!/[a-z]/.test(password)) return 'Debe incluir una minúscula';
  if (!/\d/.test(password)) return 'Debe incluir un número';
  return '';
}
