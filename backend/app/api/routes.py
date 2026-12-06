import json
from pathlib import Path

from fastapi import APIRouter, Response

from backend.app.models.alert import Alert
from backend.app.services.alert_service import get_active_alerts


router = APIRouter()

LINES_FILE = Path(__file__).resolve().parents[2] / "data" / "lines.json"

@router.get("/health")
def health_check():
    return {"status": "ok"}

@router.get("/alerts", response_model=list[Alert])
async def alerts(response: Response):
    alerts, last_modified = await get_active_alerts()

    response.headers["Last-Modified"] = last_modified.strftime("%a, %d %b %Y %H:%M:%S GMT")

    return alerts

@router.get("/lines")
def get_lines():
    with LINES_FILE.open(encoding="utf-8") as file:
        return json.load(file)