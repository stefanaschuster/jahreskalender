#!/usr/bin/env python3
"""Linux process RSS/CPU/fd/thread measurements; run on the test host."""
import argparse, json, pathlib, time
p=argparse.ArgumentParser()
p.add_argument("pid",type=int)
p.add_argument("--interval",type=float,default=10)
p.add_argument("--duration",type=int,default=3600)
a=p.parse_args()
root=pathlib.Path("/proc")/str(a.pid)
end=time.monotonic()+a.duration
while time.monotonic()<end:
    try:
        fields=dict(line.split(":",1) for line in (root/"status").read_text().splitlines() if ":" in line)
        ticks=(root/"stat").read_text().rsplit(")",1)[1].split()
        print(json.dumps({"time":time.time(),"rss_kb":int(fields["VmRSS"].split()[0]),"threads":int(fields["Threads"]),"fds":len(list((root/"fd").iterdir())),"cpu_ticks":int(ticks[11])+int(ticks[12])}),flush=True)
    except FileNotFoundError:
        raise SystemExit("Monitored process stopped")
    time.sleep(min(a.interval,max(0,end-time.monotonic())))
