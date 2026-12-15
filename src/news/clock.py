from datetime import datetime
from zoneinfo import ZoneInfo


def day(timestamp: datetime) -> str:
    return timestamp.astimezone(ZoneInfo("America/Guatemala")).date().isoformat()
