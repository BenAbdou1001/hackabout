"""Type et tags deduits de mots-cles. Volontairement simple : la moderation corrige."""

import re

from app.models.event import EventType

# L'ordre compte : le premier qui correspond gagne.
TYPES: list[tuple[EventType, str]] = [
    (EventType.STARTUP_WEEKEND, r"startup ?week-?end"),
    (EventType.CTF, r"\bctf\b|capture the flag"),
    (EventType.HACKATHON, r"hackath?on|datathon|\bhack ?(day|night|fest)|هاكاثون|\w+hack\b"),
    (EventType.BOOTCAMP, r"boot ?camp"),
    (EventType.WORKSHOP, r"workshops?|ateliers?|ورشة|codelab|study jam"),
    (EventType.CONFERENCE, r"conf[eé]rence|devfest|summit|sommet|مؤتمر|\bconf\b"),
    (EventType.MEETUP, r"meet-?up|rencontre|لقاء"),
]

TAGS: dict[str, str] = {
    "ai": r"\b(ai|ia|llms?|genai|gemini)\b|machine learning|deep learning|"
    r"artificial intelligence|intelligence artificielle|datathon|الذكاء الاصطناعي",
    "web": r"\bweb\b|front-?end|back-?end|javascript|react|angular",
    "mobile": r"\bmobile\b|android|\bios\b|flutter|kotlin",
    "cloud": r"\bcloud\b|\baws\b|\bazure\b|\bgcp\b|serverless",
    "security": r"cyber|security|s[eé]curit[eé] informatique|\bctf\b|pentest|الأمن السيبراني",
    "data": r"\bdata\b|datathon|big data|data ?science",
    "devops": r"devops|kubernetes|docker|ci/cd",
    "blockchain": r"blockchain|web3|ethereum|crypto(?!graph)",
    "iot": r"\biot\b|arduino|raspberry|internet of things|embedded|embarqu",
    "game-dev": r"game ?(dev|jam)|unity3?d?\b|unreal engine",
}


def guess_type(title: str, description: str | None) -> EventType:
    # Le titre d'abord : une conference peut mentionner un atelier dans sa description.
    for text in (title, description or ""):
        for event_type, pattern in TYPES:
            if re.search(pattern, text, re.IGNORECASE):
                return event_type
    return EventType.OTHER


def guess_tags(title: str, description: str | None) -> list[str]:
    text = f"{title}\n{description or ''}"
    return [slug for slug, pattern in TAGS.items() if re.search(pattern, text, re.IGNORECASE)]
