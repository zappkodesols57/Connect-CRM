/** Phone numbers are stored as "+91 9876543210". Same table as backend/clients/phones.py. */
export const COUNTRIES: { code: string; iso: string; name: string; min: number; max: number }[] = [
  { code: "91", iso: "IN", name: "India", min: 10, max: 10 },
  { code: "1", iso: "US", name: "USA / Canada", min: 10, max: 10 },
  { code: "44", iso: "GB", name: "United Kingdom", min: 10, max: 10 },
  { code: "971", iso: "AE", name: "United Arab Emirates", min: 8, max: 9 },
  { code: "61", iso: "AU", name: "Australia", min: 9, max: 9 },
  { code: "880", iso: "BD", name: "Bangladesh", min: 10, max: 10 },
  { code: "973", iso: "BH", name: "Bahrain", min: 8, max: 8 },
  { code: "49", iso: "DE", name: "Germany", min: 10, max: 11 },
  { code: "965", iso: "KW", name: "Kuwait", min: 8, max: 8 },
  { code: "60", iso: "MY", name: "Malaysia", min: 9, max: 10 },
  { code: "977", iso: "NP", name: "Nepal", min: 10, max: 10 },
  { code: "64", iso: "NZ", name: "New Zealand", min: 8, max: 10 },
  { code: "968", iso: "OM", name: "Oman", min: 8, max: 8 },
  { code: "974", iso: "QA", name: "Qatar", min: 8, max: 8 },
  { code: "966", iso: "SA", name: "Saudi Arabia", min: 9, max: 9 },
  { code: "65", iso: "SG", name: "Singapore", min: 8, max: 8 },
  { code: "27", iso: "ZA", name: "South Africa", min: 9, max: 9 },
  { code: "94", iso: "LK", name: "Sri Lanka", min: 9, max: 9 }
];
const byLength = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);
const country = (code: string) => COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];

/** "+91 98765 43210" → { code: "91", number: "9876543210" }. Without a "+" the number belongs to `code`. */
export function splitPhone(text: string, code = "91") {
  const digits = text.replace(/\D/g, "");
  const found = text.trim().startsWith("+") ? byLength.find((c) => digits.startsWith(c.code)) : undefined;
  return found ? { code: found.code, number: digits.slice(found.code.length) } : { code, number: digits };
}
export const joinPhone = (code: string, number: string) => (number ? `+${code} ${number}` : "");

/** Error for a stored value, or null. An empty number is fine: the fields are optional. */
export function phoneError(value: string) {
  const { code, number } = splitPhone(value);
  if (!number) return null;
  const c = country(code);
  const size = c.min === c.max ? `${c.min}` : `${c.min} to ${c.max}`;
  if (number.startsWith("0")) return "Leave out the 0 at the start.";
  if (number.length >= c.min && number.length <= c.max) return null;
  return `${c.name} numbers have ${size} digits (${number.length} entered).`;
}
export const maxDigits = (code: string) => country(code).max;
