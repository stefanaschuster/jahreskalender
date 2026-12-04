import ast
import pathlib
import sqlite3
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1] / "code"

class PerformanceTests(unittest.TestCase):
    def test_connections_close_even_on_exception(self):
        tree = ast.parse((ROOT / "db.py").read_text())
        cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "ClosingConnection")
        scope = {"sqlite3": sqlite3}
        exec(compile(ast.Module(body=[cls], type_ignores=[]), "<test>", "exec"), scope)
        for fail in (False, True):
            con = sqlite3.connect(":memory:", factory=scope["ClosingConnection"])
            try:
                with con:
                    con.execute("SELECT 1")
                    if fail:
                        raise ValueError("rollback")
            except ValueError:
                pass
            with self.assertRaises(sqlite3.ProgrammingError):
                con.execute("SELECT 1")

if __name__ == "__main__":
    unittest.main()
