"""Streckenkarten aus racedat im Kalender.

racedat veröffentlicht seine freigegebenen Karten unter <RACEDAT_URL>/trackmaps/api/public. Der Kalender
holt die Liste und die Streckenbilder alle 15 Minuten ab und liefert sie selbst aus (eigene Adresse, damit
die Seite nichts von fremden Servern laden muss). Zuordnung zu den Rennstrecken des Kalenders über den Namen:
klein, nur Buchstaben und Ziffern, doppelte Buchstaben einfach („Panonia Ring“ = „Pannoniaring“).

  GET /api/trackmaps          {"maps": [{id, name, norm, length_m, url, img}]}
  GET /trackmaps/{id}.svg     Streckenbild
Geladen von db.init_db() beim Start der App.
"""
import http.client
import json
import os
import re
import socket
import sys
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

from fastapi import Response
from fastapi.responses import JSONResponse

from app import RACEDAT_URL, app, err

RACEDAT = RACEDAT_URL or "https://racedat.instant-run.com"
EVERY_S = 15 * 60
UA = "racingkalender (+https://jahresplaner.instant-run.com)"
_maps: list = []
_svgs: dict = {}
_lock = threading.Lock()


def norm(s: str) -> str:
    s = re.sub(r"[^a-z0-9äöüß]", "", (s or "").lower())
    return re.sub(r"(.)\1+", r"\1", s)


def _socket_path() -> str:
    """racedat läuft beim selben Mandanten: direkt über dessen Unix-Socket (/run/apps/<Mandant>/racedat.sock).
    Der Weg über die öffentliche Adresse ist für Apps gesperrt (Firewall: kein Zugriff auf den eigenen Server).
    RACEDAT_SOCKET in der .env setzt den Pfad ausdrücklich."""
    p = os.environ.get("RACEDAT_SOCKET", "").strip()
    if not p and os.environ.get("APP_DATA"):
        tenant = Path(os.environ["APP_DATA"]).resolve().parent.parent.parent.name
        p = f"/run/apps/{tenant}/racedat.sock"
    return p if p and os.path.exists(p) else ""


class _UnixHTTP(http.client.HTTPConnection):
    def __init__(self, path: str, timeout: float):
        super().__init__("localhost", timeout=timeout)
        self._path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self._path)


def _fetch(base: str, path: str, limit: int) -> bytes:
    """GET auf racedat: über den Unix-Socket, wenn es ihn gibt, sonst über HTTPS."""
    host = urllib.parse.urlsplit(base).netloc or "racedat"
    sock = _socket_path()
    if sock:
        conn = _UnixHTTP(sock, 30)
        try:
            conn.request("GET", path, headers={"Host": host, "User-Agent": UA, "Accept": "*/*"})
            r = conn.getresponse()
            if r.status != 200:
                raise ValueError(f"HTTP {r.status} {path}")
            data = r.read(limit + 1)
        finally:
            conn.close()
    else:
        req = urllib.request.Request(base + path, headers={"User-Agent": UA, "Accept": "*/*"})
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError("zu groß")
    return data


def _get(path: str, limit: int = 2_000_000) -> bytes:
    return _fetch(RACEDAT, path, limit)


def sync() -> None:
    global _maps
    lst = json.loads(_get("/trackmaps/api/public"))["maps"]
    maps, svgs = [], {}
    for m in lst:
        i = int(m["id"])
        old = next((x for x in _maps if x["id"] == i), None)
        svg = _svgs.get(i) if old and old.get("hash") == m.get("hash") else None
        if svg is None:
            raw = _get(f"/trackmaps/{i}.svg", 500_000).decode("utf-8")
            if not raw.lstrip().startswith("<svg") or re.search(r"<script|<foreignobject|\son\w+\s*=|href", raw, re.I):
                continue                                  # nur reine Strecken-Bilder übernehmen
            svg = raw
        svgs[i] = svg
        maps.append({"id": i, "name": str(m["name"])[:80], "norm": norm(m["name"]), "hash": m.get("hash", ""),
                     "length_m": int(m.get("length_m") or 0), "url": RACEDAT + f"/trackmaps/{i}",
                     "img": f"/trackmaps/{i}.svg?h={m.get('hash', '')}"})
    with _lock:
        _maps = maps
        _svgs.clear()
        _svgs.update(svgs)


def _loop() -> None:
    while True:
        try:
            sync()
        except Exception as e:                            # racedat nicht erreichbar: alte Liste behalten
            sys.stderr.write(f"[racedatmaps] {e!r}\n")
        time.sleep(EVERY_S)


threading.Thread(target=_loop, name="racedatmaps", daemon=True).start()


@app.get("/api/trackmaps")
def trackmaps_list():
    with _lock:
        return JSONResponse({"maps": [{k: v for k, v in m.items() if k != "hash"} for m in _maps]},
                            headers={"Cache-Control": "max-age=300"})


@app.get("/trackmaps/{map_id}.svg")
def trackmap_svg(map_id: int):
    with _lock:
        svg = _svgs.get(map_id)
    if svg is None:
        raise err(404, "err.not_found")
    return Response(svg, media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=86400"})
