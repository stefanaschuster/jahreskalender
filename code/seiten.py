"""Eigene Seiten des Kalenders (wie bei racedat statt Dialogen): So geht's, Gruppen, Kalender-Abo,
Einstellungen, Meine Veranstalter. Alle liefern static/seite.html aus; seite.js baut den Inhalt.
Geladen von db.init_db() beim Start der App.
"""
from pathlib import Path

from fastapi.responses import FileResponse

from app import app

PAGE = Path(__file__).resolve().parent / "static" / "seite.html"


def _page():
    return FileResponse(PAGE, headers={"Cache-Control": "no-store"})


for _path in ("/so-gehts", "/gruppen", "/abo", "/einstellungen", "/veranstalter"):
    app.add_api_route(_path, _page, methods=["GET"], include_in_schema=False)
