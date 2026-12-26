"""Eigene Seiten des Kalenders (wie bei racedat statt Dialogen): So geht's, Gruppen, Packliste, Kalender-Abo,
Einstellungen, Meine Veranstalter. Alle liefern static/seite.html aus; seite.js baut den Inhalt.
Dazu: Aufrufe von Seiten über <app>.instant-run.com gehen auf die Hauptadresse (PUBLIC_URL in der .env), denn
Anmeldungen gelten nur pro Adresse – sonst ist man auf der einen angemeldet und auf der anderen nicht.
Geladen von db.init_db() beim Start der App.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi.responses import FileResponse, RedirectResponse

from app import app

PAGE = Path(__file__).resolve().parent / "static" / "seite.html"


def _page():
    return FileResponse(PAGE, headers={"Cache-Control": "no-store"})


for _path in ("/so-gehts", "/gruppen", "/packliste", "/abo", "/einstellungen", "/veranstalter"):
    app.add_api_route(_path, _page, methods=["GET"], include_in_schema=False)


def _news():
    """News gibt es einmal für alle Racing-Apps, bei racedat (RACEDAT_URL in der .env)."""
    base = os.environ.get("RACEDAT_URL", "").strip().rstrip("/")
    return RedirectResponse(f"{base}/news" if base else "/", status_code=302)


app.add_api_route("/news", _news, methods=["GET"], include_in_schema=False)


PUBLIC_URL = os.environ.get("PUBLIC_URL", "").strip().rstrip("/")


def main_address(scope) -> str:
    """Ziel auf der Hauptadresse, wenn ein Browser eine Seite über *.instant-run.com öffnet, sonst "".
    Kalender-Abos, API, Dateien und Prüfungen (kein Accept: text/html) laufen dort unverändert weiter."""
    if not PUBLIC_URL or scope["type"] != "http" or scope["method"] != "GET":
        return ""
    head = {k: v.decode("latin-1") for k, v in scope["headers"]}
    host = head.get(b"host", "").split(":")[0].lower()
    if not host.endswith(".instant-run.com") or host == urlsplit(PUBLIC_URL).hostname:
        return ""
    if "text/html" not in head.get(b"accept", ""):
        return ""
    query = scope.get("query_string", b"").decode("latin-1")
    path = (scope.get("raw_path") or scope["path"].encode()).decode("latin-1")
    return PUBLIC_URL + path + ("?" + query if query else "")


def _with_main_address(inner):
    async def run(scope, receive, send):
        url = main_address(scope)
        if url:
            await RedirectResponse(url, status_code=302, headers={"Cache-Control": "no-store"})(scope, receive, send)
        else:
            await inner(scope, receive, send)
    return run


# Beim Laden ist der Middleware-Stapel schon gebaut (Lifespan), add_middleware ginge nicht mehr
app.middleware_stack = _with_main_address(app.middleware_stack)
