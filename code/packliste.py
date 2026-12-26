"""Packliste: Jede Gruppe (Crew) pflegt gemeinsam eine Liste; pro Termin hakt jedes Mitglied ab, was es mitbringt.
Geladen von db.init_db() beim Start der App. Seite /packliste: seiten.py; Oberfläche: static/packliste.js.

Eine Liste je Gruppe, sie gilt für alle Termine, an denen die Gruppe teilnehmen kann (öffentliche und eigene
Gruppen-Termine). Häkchen (pack_brings) gelten je Termin und Benutzer; mehrere dürfen dasselbe mitbringen.
Sichtbar nur für Mitglieder der Gruppe.
"""
import sqlite3

from fastapi import Depends, Request
from pydantic import BaseModel, Field, field_validator

import db
from app import (User, _group, _public_name, _require_json, _visible_event, app, current_user, err, log)

MAX_ITEMS = 100                          # Punkte je Gruppe

SCHEMA = """
CREATE TABLE IF NOT EXISTS pack_items (
    id         INTEGER PRIMARY KEY,
    group_id   INTEGER NOT NULL REFERENCES groups_(id) ON DELETE CASCADE,
    name       TEXT NOT NULL COLLATE NOCASE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (group_id, name)
);
CREATE TABLE IF NOT EXISTS pack_brings (
    item_id  INTEGER NOT NULL REFERENCES pack_items(id) ON DELETE CASCADE,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (item_id, event_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_pack_brings_event ON pack_brings(event_id);
CREATE INDEX IF NOT EXISTS idx_pack_brings_user ON pack_brings(user_id);
-- Wer die Gruppe verlässt, nimmt seine Häkchen mit
CREATE TRIGGER IF NOT EXISTS pack_member_left AFTER DELETE ON group_members BEGIN
    DELETE FROM pack_brings WHERE user_id = OLD.user_id
        AND item_id IN (SELECT id FROM pack_items WHERE group_id = OLD.group_id);
END;
-- Termin wird privat oder gehört nur noch einer anderen Gruppe: Häkchen der übrigen Gruppen verfallen
CREATE TRIGGER IF NOT EXISTS pack_event_hidden AFTER UPDATE OF visibility, group_id ON events
WHEN NEW.visibility <> 'public' BEGIN
    DELETE FROM pack_brings WHERE event_id = NEW.id
        AND item_id IN (SELECT id FROM pack_items WHERE group_id IS NOT NEW.group_id);
END;
"""


def _init() -> None:
    with db.connect() as con:
        con.executescript(SCHEMA)
        for t in ("pack_items", "pack_brings"):        # Änderungszähler für die Live-Aktualisierung
            for op in ("INSERT", "UPDATE", "DELETE"):
                con.execute(f"CREATE TRIGGER IF NOT EXISTS ver_{t}_{op.lower()} AFTER {op} ON {t} "
                            f"BEGIN UPDATE meta SET v = v + 1 WHERE k = 'version'; END")


_init()


class ItemIn(BaseModel):
    name: str = Field(max_length=80)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("err.name_missing")
        return v


class BringIn(BaseModel):
    bring: bool


def _item(con, item_id: int, user: User):
    """Punkt einer Liste, nur für Mitglieder der Gruppe."""
    row = con.execute("SELECT i.* FROM pack_items i JOIN group_members m ON m.group_id = i.group_id AND m.user_id = ? "
                      "WHERE i.id = ?", (user.id, item_id)).fetchone()
    if not row:
        raise err(404, "err.pack_not_found")
    return row


@app.get("/api/packing")
def pack_lists(user: User = Depends(current_user)):
    """Listen aller eigenen Gruppen; claims: an wie vielen kommenden Terminen jemand den Punkt mitbringt."""
    with db.connect() as con:
        out: dict[str, list] = {}
        for r in con.execute(
                "SELECT i.id, i.group_id, i.name, (SELECT COUNT(DISTINCT b.event_id) FROM pack_brings b JOIN events e "
                "ON e.id = b.event_id WHERE b.item_id = i.id AND e.end_date >= date('now')) AS claims "
                "FROM pack_items i JOIN group_members m ON m.group_id = i.group_id AND m.user_id = ? ORDER BY i.id",
                (user.id,)):
            out.setdefault(str(r["group_id"]), []).append({"id": r["id"], "name": r["name"], "claims": r["claims"]})
        return out


@app.post("/api/groups/{group_id}/packing", dependencies=[Depends(_require_json)])
def pack_add(group_id: int, data: ItemIn, request: Request, user: User = Depends(current_user)):
    with db.connect() as con:
        _group(con, group_id, user)
        if con.execute("SELECT COUNT(*) FROM pack_items WHERE group_id = ?", (group_id,)).fetchone()[0] >= MAX_ITEMS:
            raise err(400, "err.pack_max", n=MAX_ITEMS)
        try:
            cur = con.execute("INSERT INTO pack_items (group_id, name, created_by) VALUES (?, ?, ?)",
                              (group_id, data.name, user.id))
        except sqlite3.IntegrityError:
            raise err(409, "err.pack_exists", name=data.name)
    log(request, user, "packliste", f"#{group_id}: Punkt ergänzt")
    return {"id": cur.lastrowid}


@app.put("/api/packing/{item_id}", dependencies=[Depends(_require_json)])
def pack_rename(item_id: int, data: ItemIn, request: Request, user: User = Depends(current_user)):
    with db.connect() as con:
        row = _item(con, item_id, user)
        try:
            con.execute("UPDATE pack_items SET name = ? WHERE id = ?", (data.name, item_id))
        except sqlite3.IntegrityError:
            raise err(409, "err.pack_exists", name=data.name)
    log(request, user, "packliste", f"#{row['group_id']}: Punkt geändert")
    return {"ok": True}


@app.delete("/api/packing/{item_id}", dependencies=[Depends(_require_json)])
def pack_delete(item_id: int, request: Request, user: User = Depends(current_user)):
    with db.connect() as con:
        row = _item(con, item_id, user)
        con.execute("DELETE FROM pack_items WHERE id = ?", (item_id,))
    log(request, user, "packliste", f"#{row['group_id']}: Punkt gelöscht")
    return {"ok": True}


def _event_lists(con, ev, user: User) -> dict:
    """{Gruppe: [{id, name, mine, people}]} – nur Gruppen des Benutzers, die am Termin teilnehmen können."""
    if ev["visibility"] == "private":
        return {}
    out: dict[str, list] = {}
    items: dict[int, dict] = {}
    for r in con.execute("SELECT i.id, i.group_id, i.name FROM pack_items i JOIN group_members m "
                         "ON m.group_id = i.group_id AND m.user_id = ? WHERE ? IS NULL OR i.group_id = ? ORDER BY i.id",
                         (user.id, ev["group_id"], ev["group_id"])):
        items[r["id"]] = {"id": r["id"], "name": r["name"], "mine": False, "people": []}
        out.setdefault(str(r["group_id"]), []).append(items[r["id"]])
    for b in con.execute("SELECT b.item_id, u.id AS uid, u.username FROM pack_brings b JOIN users u ON u.id = b.user_id "
                         "WHERE b.event_id = ? ORDER BY u.username COLLATE NOCASE", (ev["id"],)):
        if b["item_id"] in items:
            items[b["item_id"]]["people"].append(_public_name(b["username"]))
            if b["uid"] == user.id:
                items[b["item_id"]]["mine"] = True
    return out


@app.get("/api/events/{event_id}/packing")
def pack_event(event_id: int, user: User = Depends(current_user)):
    with db.connect() as con:
        return _event_lists(con, _visible_event(con, event_id, user), user)


@app.put("/api/events/{event_id}/packing/{item_id}", dependencies=[Depends(_require_json)])
def pack_bring(event_id: int, item_id: int, data: BringIn, request: Request, user: User = Depends(current_user)):
    with db.connect() as con:
        ev = _visible_event(con, event_id, user)
        item = _item(con, item_id, user)
        if ev["visibility"] == "private" or (ev["visibility"] == "group" and ev["group_id"] != item["group_id"]):
            raise err(400, "err.participation_rule")
        if data.bring:
            con.execute("INSERT OR IGNORE INTO pack_brings (item_id, event_id, user_id) VALUES (?, ?, ?)",
                        (item_id, event_id, user.id))
        else:
            con.execute("DELETE FROM pack_brings WHERE item_id = ? AND event_id = ? AND user_id = ?",
                        (item_id, event_id, user.id))
        out = _event_lists(con, ev, user)
    log(request, user, "packliste", f"#{item['group_id']}: {'bringt etwas mit' if data.bring else 'Häkchen entfernt'}")
    return out
