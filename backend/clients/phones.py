"""Phone numbers of clients, stored as "+91 9876543210". Same table as frontend/src/lib/phone.ts."""
import re

from rest_framework.exceptions import ValidationError

# dialling code: (country, fewest digits, most digits)
COUNTRIES = {
    "91": ("India", 10, 10),
    "1": ("USA / Canada", 10, 10),
    "44": ("United Kingdom", 10, 10),
    "61": ("Australia", 9, 9),
    "49": ("Germany", 10, 11),
    "65": ("Singapore", 8, 8),
    "60": ("Malaysia", 9, 10),
    "64": ("New Zealand", 8, 10),
    "27": ("South Africa", 9, 9),
    "94": ("Sri Lanka", 9, 9),
    "977": ("Nepal", 10, 10),
    "880": ("Bangladesh", 10, 10),
    "971": ("United Arab Emirates", 8, 9),
    "966": ("Saudi Arabia", 9, 9),
    "974": ("Qatar", 8, 8),
    "965": ("Kuwait", 8, 8),
    "968": ("Oman", 8, 8),
    "973": ("Bahrain", 8, 8),
}


def clean_phone(value, field):
    """"+91 98765 43210" → "+91 9876543210". Empty stays empty; anything else raises a field error."""
    text = str(value or "").strip()
    if not text:
        return ""
    if not re.fullmatch(r"\+[\d\s().-]+", text):
        raise ValidationError({field: "Choose the country code and enter the number."})
    digits = re.sub(r"\D", "", text)
    code = next((c for c in sorted(COUNTRIES, key=len, reverse=True) if digits.startswith(c)), None)
    if not code:
        raise ValidationError({field: "This country code is not in the list."})
    country, low, high = COUNTRIES[code]
    number = digits[len(code):]
    if not low <= len(number) <= high or number.startswith("0"):
        size = str(low) if low == high else f"{low} to {high}"
        raise ValidationError({field: f"{country} numbers have {size} digits and don't start with 0."})
    return f"+{code} {number}"
