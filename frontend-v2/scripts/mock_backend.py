"""A deliberately slow, breakable stand-in for the backend's HTTP contract, served through Playwright routing.

Used by console_checks.py and console_redesign_shots.py to exercise loading, failure and recovery behaviour that the
instant demo source cannot. Every pixel and number here is invented: it tests the Console's plumbing and says nothing
about SatTSR.

Each frame is a flat grey whose level encodes its index (so a test can read which frame is actually on screen) with
a small white block that moves with the index (so a person can see it too).
"""
import asyncio
import json
import struct
import time
import zlib

W, H = 64, 48
RUN_ID = "mock-run"


def grey_of(index: int) -> int:
    return 20 + 4 * index


def _png(index: int) -> bytes:
    v = grey_of(index)
    bx, by = 4 + (index % 10) * 6, 4 + (index // 10) * 6
    rows = []
    for y in range(H):
        row = bytearray([v, v, v]) * W
        if by <= y < by + 4:
            row[bx * 3:(bx + 4) * 3] = b"\xff" * 12
        rows.append(b"\x00" + bytes(row))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(rows))) + chunk(b"IEND", b""))


def timestamp(i: int) -> str:
    return f"2025-01-01T{(i * 15) // 60:02d}:{(i * 15) % 60:02d}:00Z"


class Mock:
    """Mutable behaviour: change the attributes while a page is open to slow down, break or restore the "backend"."""

    def __init__(self, frames: int = 9, png_delay: float = 0.0, field_delay: float = 0.0, meta_delay: float = 0.0, holdout: bool = True):
        self.frames, self.png_delay, self.field_delay, self.meta_delay, self.holdout = frames, png_delay, field_delay, meta_delay, holdout
        self.down = False                      # True: every request fails at the network level
        self.drop_at: str | None = None        # go down the moment this path is requested
        self.second_run = False                # also list a second run, "mock-run-b", that always loads
        self.manifest_status = 200
        self.fail_frames: set[int] = set()     # these frames' PNGs answer 500
        self.fail_meta: set[int] = set()
        self.fail_paths: set[str] = set()      # requests whose path ends with one of these answer 500
        self.hang_paths: set[str] = set()      # ... or are not answered at all, until `release` is set
        self.release = asyncio.Event()
        self.health_fail = 0                   # this many of the next health checks answer 500
        self.inflight: dict[str, int] = {"png": 0, "meta": 0}
        self.peak: dict[str, int] = {"png": 0, "meta": 0}
        self.log: list[tuple[float, str]] = []

    @property
    def run(self) -> dict:
        n_obs = (self.frames + 1) // 2
        return dict(run_id=RUN_ID, sensor="MOCK", created_at=timestamp(0), factor=2, n_original=n_obs, n_synthetic=self.frames - n_obs,
                    input_cadence_minutes=30, output_cadence_minutes=15, has_report=False, has_validation=self.holdout, has_variance=False)

    async def install(self, page, base: str) -> None:
        await page.route(base + "api/**", self._handle)

    async def _tracked(self, kind: str, delay: float) -> None:
        self.inflight[kind] += 1
        self.peak[kind] = max(self.peak[kind], self.inflight[kind])
        try:
            await asyncio.sleep(delay)
        finally:
            self.inflight[kind] -= 1

    async def _handle(self, route) -> None:
        try:
            await self._answer(route)
        except Exception:  # the page closed while a delayed answer was pending
            pass

    async def _answer(self, route) -> None:
        path = route.request.url.split("/api/", 1)[1].split("?")[0]
        self.log.append((time.monotonic(), path))
        if path == self.drop_at:
            self.down = True
        if self.down:
            return await route.abort("connectionrefused")

        def js(body, status=200):
            return route.fulfill(status=status, content_type="application/json", body=json.dumps(body))

        if any(path.endswith(s) for s in self.hang_paths):
            await self.release.wait()
        if path == "health":
            if self.health_fail > 0:
                self.health_fail -= 1
                return await js({"detail": "mock failure"}, 500)
            return await js({"status": "ok", "version": "mock"})
        if any(path.endswith(s) for s in self.fail_paths):
            return await js({"detail": "mock failure"}, 500)
        if path == "runs":
            return await js([self.run, {**self.run, "run_id": RUN_ID + "-b"}] if self.second_run else [self.run])
        if path in (f"runs/{RUN_ID}", f"runs/{RUN_ID}-b"):
            if self.manifest_status != 200 and path == f"runs/{RUN_ID}":
                return await js({"detail": "mock failure"}, self.manifest_status)
            return await js({**self.run, "run_id": path.split("/")[1], "checkpoint": "mock", "model_version": "mock", "holdout": self.holdout,
                             "has_variance": False, "frames": [{"index": i, "timestamp": timestamp(i), "synthetic": bool(i % 2)} for i in range(self.frames)]})
        if path in (f"runs/{RUN_ID}/validation", f"runs/{RUN_ID}-b/validation"):
            m = dict(mse=4.0, mae=1.5, rmse=2.0, psnr=30.0, ssim=0.9, fsim=None)
            return await js({"factor": 2, "native_cadence_minutes": 30,
                             "frames": [{"index": i, "t": 0.5, "truth_timestamp": timestamp(i), "bracket": [i - 1, i + 1], "model": m, "farneback": m}
                                        for i in range(1, self.frames, 2)]})
        parts = path.split("/")
        if parts[-1] == "metadata":
            i = int(parts[-2])
            await self._tracked("meta", self.meta_delay)
            if i in self.fail_meta:
                return await js({"detail": "mock failure"}, 500)
            return await js(dict(run_id=RUN_ID, sensor="MOCK", index=i, timestamp=timestamp(i), synthetic=bool(i % 2), bbox=[60, 5, 84, 24],
                                 coverage_pct=10 + i, nan_count=i, pixel_count=W * H, cloud_class="clear",
                                 cloud_class_basis="bracketing_observations" if i % 2 else "observed", cloud_class_frames=[i], subsatellite_lon=None))
        if len(parts) >= 2 and parts[-2] == "field":
            i = int(parts[-3])
            await asyncio.sleep(self.field_delay)
            if parts[-1] == "variance":
                return await js({"detail": "none"}, 404)
            offset = {"model": 0.0, "truth": 1.0, "farneback": 3.0}[parts[-1]]
            body = struct.pack("<f", 220.0 + i + offset) * (W * H)
            return await route.fulfill(status=200, content_type="application/octet-stream", body=body, headers={"X-Field-Shape": f"{H},{W}"})
        if parts[-1].endswith(".png"):
            name = parts[-1][:-4]
            i = int(name) if name.isdigit() else int(parts[-2])
            await self._tracked("png", self.png_delay)
            if i in self.fail_frames:
                return await route.fulfill(status=500, body="")
            return await route.fulfill(status=200, content_type="image/png", body=_png(i))
        return await route.fulfill(status=404, body="")
