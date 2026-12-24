/** Live checks for the Add / Edit user and Reset password forms. The server repeats them (backend/accounts/views.py). */
export const PASSWORD_HINT = "at least 10 characters with a letter, a number and a special character";

export const nameError = (v: string) => (v.trim() ? null : "Enter the full name.");

export function usernameError(v: string, takenNames: string[]) {
  if (!v) return "Enter a username.";
  if (!/^[a-z0-9._-]+$/.test(v)) return "Use only lowercase letters, numbers, dot, dash or underscore.";
  if (!/[a-z]/.test(v) || !/[0-9]/.test(v)) return "Include both letters and numbers.";
  return takenNames.includes(v) ? "This username is already taken." : null;
}

export function emailError(v: string, takenEmails: string[]) {
  const email = v.trim().toLowerCase();
  if (!email) return null; // optional
  if (!/^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(email)) return "Enter a valid email, e.g. name@company.com.";
  return takenEmails.includes(email) ? "Another active user already has this email." : null;
}

export function passwordError(v: string) {
  if (!v) return "Enter a password.";
  return /^(?=.*[A-Za-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{10,128}$/.test(v) ? null : `Use ${PASSWORD_HINT}.`;
}
