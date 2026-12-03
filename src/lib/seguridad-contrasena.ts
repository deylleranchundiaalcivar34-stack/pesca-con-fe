export const minimumPasswordLength = 8;

export const passwordRequirements = [
  { label: `Al menos ${minimumPasswordLength} caracteres`, accepts: (password: string) => password.length >= minimumPasswordLength },
  { label: "Una letra mayúscula", accepts: (password: string) => /[A-Z]/.test(password) },
  { label: "Una letra minúscula", accepts: (password: string) => /[a-z]/.test(password) },
  { label: "Un número", accepts: (password: string) => /[0-9]/.test(password) },
  { label: "Un símbolo, como ! o @", accepts: (password: string) => /[\p{P}\p{S}]/u.test(password) },
];

export const passwordPolicyHint =
  "Usa al menos 8 caracteres, con mayúscula, minúscula, número y carácter especial.";

// Comparte los requisitos entre el registro y la recuperación de contraseña.
export function getPasswordValidationError(password: string) {
  return passwordRequirements.every(({ accepts }) => accepts(password)) ? null : passwordPolicyHint;
}
