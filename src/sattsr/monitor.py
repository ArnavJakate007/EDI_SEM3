"""Operational status: what has been ingested, and how the service is behaving.

Everything here is measured. Nothing is estimated, and where a number cannot be
obtained the field is null with a stated reason, so an empty dashboard reads as
"not available" rather than as zero.

The ingest picture is read from the `.npy` cache index that preprocessing writes,
which is the only durable record of what the pipeline has actually produced: the
backfill script logs to stdout and keeps nothing.
"""

from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from typing import Any

#: Request latencies kept for the percentiles; ~10 minutes of dashboard polling.
LATENCY_WINDOW = 512


@dataclass
class RequestStats:
    """Rolling API statistics, updated by the middleware on every request."""

    started_at: float = field(default_factory=time.monotonic)
    total: int = 0
    errors: int = 0
    _latencies: deque[float] = field(default_factory=lambda: deque(maxlen=LATENCY_WINDOW))
    _lock: Lock = field(default_factory=Lock)

    def record(self, seconds: float, *, failed: bool) -> None:
        with self._lock:
            self.total += 1
            if failed:
                self.errors += 1
            self._latencies.append(seconds * 1000.0)

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            latencies = sorted(self._latencies)
            total, errors = self.total, self.errors
        return {
            "uptime_seconds": round(time.monotonic() - self.started_at, 1),
            "requests": total,
            "errors": errors,
            "error_rate": round(errors / total, 4) if total else 0.0,
            "latency_ms": {
                "p50": _percentile(latencies, 50),
                "p95": _percentile(latencies, 95),
                "max": round(latencies[-1], 1) if latencies else None,
                "samples": len(latencies),
            },
        }


def _percentile(sorted_values: list[float], pct: float) -> float | None:
    if not sorted_values:
        return None
    k = min(len(sorted_values) - 1, int(round((pct / 100) * (len(sorted_values) - 1))))
    return round(sorted_values[k], 1)


def gpu_status() -> dict[str, Any]:
    """GPU memory as the driver reports it, or why it cannot be read."""
    try:
        import torch
    except ImportError:  # pragma: no cover
        return {"available": False, "reason": "torch is not installed"}
    if not torch.cuda.is_available():
        return {"available": False, "reason": "no CUDA device"}
    free, total = torch.cuda.mem_get_info()
    return {
        "available": True,
        "name": torch.cuda.get_device_name(0),
        "used_mb": round((total - free) / 1e6, 1),
        "total_mb": round(total / 1e6, 1),
        "used_pct": round(100 * (total - free) / total, 1),
    }


def host_status(path: str | Path = ".") -> dict[str, Any]:
    """CPU, memory and free disk. Disk matters: this project has a 180 GB budget."""
    import psutil

    disk = psutil.disk_usage(str(Path(path).resolve().anchor or path))
    return {
        "cpu_percent": psutil.cpu_percent(interval=None),
        "ram_used_pct": psutil.virtual_memory().percent,
        "rss_mb": round(psutil.Process().memory_info().rss / 1e6, 1),
        "disk_free_gb": round(disk.free / 1e9, 1),
        "disk_used_pct": disk.percent,
    }


def _dir_bytes(path: Path) -> int:
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file())


# Walking a sensor's cache stats every file: seconds on a 40 GB folder, and the
# Monitor tab polls every few seconds. The count is kept per folder and redone
# when preprocessing rewrites the index (it does whenever it caches more), or
# after _BYTES_TTL_S, so files that arrive any other way still show up.
_BYTES_TTL_S = 300.0
_BYTES_CACHE: dict[
    Path, tuple[int, float, int]
] = {}  # folder -> (index mtime_ns, counted at, bytes)
_BYTES_LOCK = Lock()


def _cached_dir_bytes(path: Path, index_mtime_ns: int) -> int:
    now = time.monotonic()
    with _BYTES_LOCK:
        hit = _BYTES_CACHE.get(path)
    if hit is not None and hit[0] == index_mtime_ns and now - hit[1] < _BYTES_TTL_S:
        return hit[2]
    total = _dir_bytes(path)
    with _BYTES_LOCK:
        _BYTES_CACHE[path] = (index_mtime_ns, now, total)
    return total


def ingest_status(cache_dir: str | Path) -> list[dict[str, Any]]:
    """What is cached per sensor, read from the index preprocessing writes."""
    from sattsr.data.index import load_index

    root = Path(cache_dir)
    if not root.is_dir():
        return []

    out: list[dict[str, Any]] = []
    for entry in sorted(root.iterdir()):
        index_path = entry / "index.json"
        if not entry.is_dir() or not index_path.is_file():
            continue
        try:
            refs = load_index(index_path)
        except (OSError, ValueError) as exc:
            out.append({"sensor": entry.name, "error": f"unreadable index: {exc}"})
            continue
        stamps = sorted(r.timestamp for r in refs)
        days = sorted({s.date().isoformat() for s in stamps})
        out.append(
            {
                "sensor": entry.name,
                "frames": len(refs),
                "first": stamps[0].isoformat() if stamps else None,
                "last": stamps[-1].isoformat() if stamps else None,
                "days": len(days),
                "recent_days": days[-10:],
                "bytes": _cached_dir_bytes(entry, index_path.stat().st_mtime_ns),
                "index_updated": index_path.stat().st_mtime,
            }
        )
    return out


def recent_scans(cache_dir: str | Path, limit: int = 10) -> list[dict[str, Any]]:
    """The most recently cached frames across sensors, newest first."""
    from sattsr.data.index import load_index

    root = Path(cache_dir)
    rows: list[dict[str, Any]] = []
    if not root.is_dir():
        return rows
    for entry in sorted(root.iterdir()):
        index_path = entry / "index.json"
        if not entry.is_dir() or not index_path.is_file():
            continue
        try:
            refs = load_index(index_path)
        except (OSError, ValueError):
            continue
        for ref in sorted(refs, key=lambda r: r.timestamp)[-limit:]:
            exists = ref.path.is_file()
            rows.append(
                {
                    "sensor": entry.name,
                    "timestamp": ref.timestamp.isoformat(),
                    "path": ref.path.name,
                    "bytes": ref.path.stat().st_size if exists else 0,
                    "state": "cached" if exists else "missing",
                }
            )
    rows.sort(key=lambda r: r["timestamp"], reverse=True)
    return rows[:limit]
