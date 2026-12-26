/** Live checks for the Add / Edit user and Reset password forms. The server repeats them (backend/accounts/views.py). */
export const PASSWORD_HINT = "at least 8 characters with uppercase, lowercase, a number and a special character";

export const nameError = (v: string) => (v.trim() ? null : "Enter the full name.");

export function phoneError(v: string, required = false) {
  const s = v.trim();
  if (!s) return required ? "Enter a contact number." : null;
  const digits = s.replace(/\D/g, "");
  if (!/^[+()\d]{10,20}$/.test(s) || digits.length < 10 || digits.length > 15) {
    return "Enter a valid contact number (10–15 digits, only digits, + and ()).";
  }
  return null;
}

export function generateUsername(name: string, phone: string, takenNames: string[]): string {
  const base = name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12) || "user";
  const digits = phone.replace(/\D/g, "").slice(-4) || "01";
  let candidate = `${base}${digits}`;
  let i = 2;
  while (takenNames.includes(candidate)) {
    candidate = `${base}${digits}_${i++}`;
  }
  return candidate;
}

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
  return /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,128}$/.test(v) ? null : `Use ${PASSWORD_HINT}.`;
}
