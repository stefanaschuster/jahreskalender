"""News von racedat: Weiterleitung und Zähler.

  GET /news       zu den News auf racedat; wer hier angemeldet ist, hat sie damit gelesen (gilt in allen Apps)
  GET /api/news   {"posts": [Kennungen], "read": [gelesene] oder null ohne Anmeldung} für den Zähler (static/family.js)

Der Lesestand liegt bei racedat (news.py, /news/api/stand). Gefragt wird mit der racedat-Kennung des Kontos, signiert
mit SSO_SECRET. Ist racedat nicht erreichbar, gibt es keinen Zähler. Geladen von seiten.py.
"""
import hashlib
import hmac
import json
import os
import sys
import time

from fastapi import Request
from fastapi.responses import JSONResponse, RedirectResponse

import db
import racedatmaps
from app import _user_from_request, app

BASE = os.environ.get("RACEDAT_URL", "").strip().rstrip("/")
SECRET = os.environ.get("SSO_SECRET", "").strip()


def stand(uid, seen: int = 0) -> dict:
    path = "/news/api/list"
    if uid and SECRET:
        ts = int(time.time())
        sig = hmac.new(SECRET.encode(), f"rt-news1.{uid}.{ts}.{seen}".encode(), hashlib.sha256).hexdigest()
        path = f"/news/api/stand?uid={uid}&ts={ts}&sig={sig}&seen={seen}"
    try:
        d = json.loads(racedatmaps._fetch(BASE, path, 100_000))
        return {"posts": d["posts"], "read": d.get("read")}
    except Exception as e:                                # racedat nicht erreichbar oder noch ohne Lesestand
        sys.stderr.write(f"[newsstand] {type(e).__name__}\n")
        return {"posts": [], "read": None}


def racedat_id(request: Request):
    u = _user_from_request(request)
    if not u or not u.racedat:
        return None
    with db.connect() as con:
        r = con.execute("SELECT racedat_id FROM users WHERE id = ?", (u.id,)).fetchone()
    return r["racedat_id"] if r else None


@app.get("/api/news")
def news_stand(request: Request):
    return JSONResponse(stand(racedat_id(request)) if BASE else {"posts": [], "read": None},
                        headers={"Cache-Control": "no-store"})


@app.get("/news")
def news(request: Request):
    uid = racedat_id(request)
    if BASE and uid:
        stand(uid, seen=1)
    return RedirectResponse(f"{BASE}/news" if BASE else "/", status_code=302, headers={"Cache-Control": "no-store"})
