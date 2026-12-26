"""Écriture d'une phrase wolof telle qu'elle se dit : la voix ne sait lire ni les chiffres ni les sigles."""

import re

UNITS = ["", "benn", "ñaar", "ñett", "ñeent", "juróom", "juróom benn", "juróom ñaar", "juróom ñett", "juróom ñeent"]
# Devant ce qu'il compte, le nombre prend un -i : « ñaar », mais « ñaari téeméer ».
COUNTING = ["", "", "ñaari", "ñetti", "ñeenti", "juróomi", "juróom benni", "juróom ñaari", "juróom ñetti", "juróom ñeenti"]
SPOKEN = {"FCFA": "fraŋ", "F CFA": "fraŋ", "F": "fraŋ", "kg": "kilo", "%": "ci téeméer", "°C": "degre"}
NUMBER = re.compile(r"\d{1,3}(?:[ \u00a0\u202f.]\d{3})+(?!\d)|\d+")


def number(value: int) -> str:
    if value == 0:
        return "tus"
    if value >= 1_000_000_000:
        return " ".join(number(int(digit)) for digit in str(value))
    parts = []
    for size, name in ((1_000_000, "milioŋ"), (1_000, "junni"), (100, "téeméer")):
        count, value = divmod(value, size)
        if count:
            parts.append(name if count == 1 and size < 1_000_000 else f"{counting(count)} {name}")
    tens, unit = divmod(value, 10)
    if tens == 3:
        parts.append("fanweer")
    elif tens:
        parts.append("fukk" if tens == 1 else f"{COUNTING[tens].removesuffix('i')} fukk")
    if unit:
        parts.append(UNITS[unit])
    return " ak ".join(parts)


def counting(value: int) -> str:
    return "benn" if value == 1 else COUNTING[value] if value < 10 else f"{number(value)}i" if value % 10 == 0 else number(value)


def linked(value: int) -> str:
    """Nombre suivi de ce qu'il compte : « ñaar fukki nen », « fukk ak ñaari cuuj »."""
    words = number(value)
    return words if words.endswith(("benn", "i", "ŋ", "tus")) else f"{words}i"


def spoken(text: str) -> str:
    for sign, words in SPOKEN.items():
        text = re.sub(rf"(?<=\d)(\s*){re.escape(sign)}(?!\w)", f" {words}", text)

    def read(found: re.Match[str]) -> str:
        counts = re.match(r"\s*(?!ak\b|ci\b)[^\W\d]", text[found.end() :])
        return f" {(linked if counts else number)(int(re.sub(r'\D', '', found[0])))} "

    text = NUMBER.sub(read, text)
    return re.sub(r"\s+([.,?!])", r"\1", re.sub(r"\s+", " ", text)).strip()
