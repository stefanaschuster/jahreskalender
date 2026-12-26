"""Admin-Zugang über instant-run: Header nur mit Schlüssel, eigene Anmeldung bleibt, festes Konto, Abmelden.
Aufruf: python3 tests/test_iradmin.py"""
import os
import sys
import tempfile
from pathlib import Path

KEY = "k" * 43
os.environ.update(APP_DATA=tempfile.mkdtemp(), INSTANTRUN_ADMIN_KEY=KEY)
CODE = Path(__file__).resolve().parent.parent / "code"
sys.path.insert(0, str(CODE))
os.chdir(CODE)

from fastapi.testclient import TestClient  # noqa: E402

import app as a  # noqa: E402

H = {"x-instantrun-admin": KEY}
with TestClient(a.app, follow_redirects=False) as c:
    assert c.get("/api/me").json()["guest"]
    for bad in ("", "x", "{http.reverse_proxy.header.X-Instantrun-Admin}"):
        assert c.get("/api/me", headers={"x-instantrun-admin": bad}).json()["guest"], bad
        assert c.get("/api/admin/users", headers={"x-instantrun-admin": bad}).status_code == 401, bad
    me = c.get("/api/me", headers=H).json()
    assert (me["username"], me["is_admin"], me["guest"]) == (a.IR_NAME, True, False), me
    assert c.get("/api/admin/users", headers=H).status_code == 200
    with a.db.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM users WHERE username = ?", (a.IR_NAME,)).fetchone()[0] == 1
        uid = con.execute("INSERT INTO users (username, pw_hash, is_admin, racedat_id) VALUES ('fahrer', '', 0, 7)").lastrowid
        con.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES ('tok', ?, datetime('now', '+1 day'))", (uid,))
    ck = {"cookie": f"{a.COOKIE}=tok"}
    me = c.get("/api/me", headers=ck).json()
    assert (me["username"], me["is_admin"]) == ("fahrer", False)
    assert c.get("/api/admin/users", headers=ck).status_code == 403
    me = c.get("/api/me", headers=ck | H).json()
    assert (me["username"], me["is_admin"]) == ("fahrer", True), me
    assert c.get("/api/admin/users", headers=ck | H).status_code == 200
    assert not c.get("/api/me", headers=ck).json()["is_admin"]          # nicht gespeichert
    assert c.post("/api/logout", headers=ck).json() == {"ok": True}
    assert c.get("/api/me", headers=ck).json()["guest"]
    r = c.post("/api/logout", headers=H)
    assert (r.status_code, r.headers["location"]) == (307, "/_admin/logout")
    os.environ["INSTANTRUN_ADMIN_KEY"] = ""
    assert c.get("/api/me", headers={"x-instantrun-admin": ""}).json()["guest"]
print("ok")
