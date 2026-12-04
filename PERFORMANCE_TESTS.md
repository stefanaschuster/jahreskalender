# Performance / soak tests

Use a dedicated test instance with representative data, never production without explicit authorization.

```sh
python3 tools/performance_soak.py --url https://YOUR-TEST-HOST --allow-target --users 20 --duration 3600
python3 tools/performance_soak.py --url https://YOUR-TEST-HOST --allow-target --users 100 --duration 7200 --interval 2
python3 tools/performance_soak.py --url https://YOUR-TEST-HOST --allow-target --users 250 --duration 14400 --interval 2
# On the server, for each app worker:
python3 tools/performance_monitor.py PID --duration 14400 > process.jsonl
```

Set LOADTEST_COOKIE locally for authenticated read-only scenarios; do not commit cookies.
Each test reports cumulative per-path request count, errors, bytes and bounded-memory
latency histograms. Exit code 1 indicates an exceeded latency/error threshold.
Compare RSS, CPU ticks, descriptors and thread count after warmup and at the end.
Repeat a baseline and the performance branch with identical fixtures and concurrency.
The HTTP test does not measure browser heap or SSE connection stability; use browser
profiling and dedicated live-device simulation separately. No production writes or deployments.
