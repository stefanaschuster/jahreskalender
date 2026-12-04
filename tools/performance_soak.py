#!/usr/bin/env python3
"""Read-only sustained load test. Run only on an authorized test instance."""
import argparse
import concurrent.futures
import json
import math
import os
import statistics
import threading
import time
import urllib.request
from urllib.parse import urlsplit

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("--url", required=True)
p.add_argument("--allow-target", action="store_true", help="Confirm explicit permission to load test this target")
p.add_argument("--users", type=int, default=20)
p.add_argument("--duration", type=int, default=3600, help="seconds")
p.add_argument("--interval", type=float, default=2)
p.add_argument("--timeout", type=float, default=10)
p.add_argument("--max-error-rate", type=float, default=.01)
p.add_argument("--max-p95-ms", type=float, default=1000)
p.add_argument("--cookie", default=os.environ.get("LOADTEST_COOKIE", ""))
p.add_argument("--output", default="performance-results.jsonl")
p.add_argument("--paths", nargs="+", default=["/api/version","/api/events","/api/groups"])
a = p.parse_args()
if not a.allow_target or urlsplit(a.url).scheme not in ("http", "https"):
    p.error("Explicit target authorization and HTTP(S) URL required")
if a.users < 1 or a.duration < 1 or a.interval <= 0 or a.timeout <= 0:
    p.error("Invalid load parameters")
if any(not path.startswith("/") or path.startswith("//") for path in a.paths):
    p.error("Paths must be relative to the authorized host")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

lock = threading.Lock()
stop = threading.Event()
stats = {}
deadline = time.monotonic() + a.duration
def worker(i):
    opener = urllib.request.build_opener(NoRedirect())
    index = i
    while not stop.is_set() and time.monotonic() < deadline:
        path = a.paths[index % len(a.paths)]
        index += 1
        start = time.monotonic()
        ok = False
        size = 0
        try:
            headers = {"User-Agent": "authorized-performance-test/1"}
            if a.cookie:
                headers["Cookie"] = a.cookie
            with opener.open(urllib.request.Request(a.url.rstrip("/") + path, headers=headers), timeout=a.timeout) as response:
                while True:
                    data = response.read(65536)
                    if not data:
                        break
                    size += len(data)
                ok = 200 <= response.status < 300
        except Exception:
            pass
        ms = (time.monotonic() - start) * 1000
        with lock:
            row = stats.setdefault(path, {"count": 0, "errors": 0, "bytes": 0, "sum_ms": 0, "hist": [0]*1002})
            row["count"] += 1
            row["errors"] += not ok
            row["bytes"] += size
            row["sum_ms"] += ms
            row["hist"][min(1001, math.ceil(ms / 10))] += 1
        stop.wait(max(0, a.interval - (time.monotonic() - start)))
def snapshot():
    with lock:
        result = {}
        for path, row in stats.items():
            n = row["count"]
            seen = 0
            for i, count in enumerate(row["hist"]):
                seen += count
                if seen >= .95*n:
                    break
            result[path] = {"count":n,"errors":row["errors"],"bytes":row["bytes"],
                            "mean_ms":round(row["sum_ms"]/n,1),"p95_ms_upper_bound":i*10 if i<1001 else None}
        return result
with concurrent.futures.ThreadPoolExecutor(max_workers=a.users) as pool, open(a.output,"w") as out:
    jobs = [pool.submit(worker,i) for i in range(a.users)]
    try:
        while time.monotonic() < deadline:
            stop.wait(min(30, max(0, deadline-time.monotonic())))
            print(json.dumps({"time":time.time(),"paths":snapshot()}),file=out,flush=True)
    except KeyboardInterrupt:
        stop.set()
    finally:
        stop.set()
    for job in jobs:
        job.result()
result = snapshot()
print(json.dumps(result,indent=2))
raise SystemExit(1 if not result or any(r["errors"]/r["count"]>a.max_error_rate or r["p95_ms_upper_bound"] is None or r["p95_ms_upper_bound"]>a.max_p95_ms for r in result.values()) else 0)
