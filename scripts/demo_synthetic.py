"""
Synthetic demo: linear interpolation between two randomly generated frames.

It does NOT load or run IFNet or any other part of the SatTSR model, so it does not
verify model inference or the forward pass. The frames are random noise, not satellite
data, and the printed MAE and PSNR say nothing about SatTSR's accuracy.
"""

import numpy as np

SENSOR_RANGE_K = 150.0  # brightness-temperature dynamic range used for PSNR


def _synthetic_bt_frame(seed: int, height: int = 128, width: int = 128) -> np.ndarray:
    rng = np.random.default_rng(seed)
    base = rng.uniform(220.0, 290.0, (height, width)).astype(np.float32)
    noise = rng.normal(0.0, 2.0, (height, width)).astype(np.float32)
    return base + noise


def linear_interpolate(frame_a: np.ndarray, frame_b: np.ndarray) -> np.ndarray:
    return 0.5 * (frame_a + frame_b)


def psnr(pred: np.ndarray, target: np.ndarray, data_range: float) -> float:
    mse = float(np.mean((pred - target) ** 2))
    if mse == 0.0:
        return float("inf")
    return 10.0 * np.log10(data_range**2 / mse)


def mae(pred: np.ndarray, target: np.ndarray) -> float:
    return float(np.mean(np.abs(pred - target)))


def main() -> None:
    print("SatTSR synthetic demo")
    print("=" * 40)
    print("Note: model weights are NOT released.")
    print("This demo uses a linear interpolation stand-in.")
    print("Metrics reflect the linear baseline, not a trained model.")
    print()

    frame_a = _synthetic_bt_frame(seed=0)
    frame_b = _synthetic_bt_frame(seed=2)
    target = _synthetic_bt_frame(seed=1)  # plausible midpoint (synthetic)

    linear_pred = linear_interpolate(frame_a, frame_b)

    linear_mae = mae(linear_pred, target)
    linear_psnr = psnr(linear_pred, target, SENSOR_RANGE_K)

    print(f"Input frame A:  shape={frame_a.shape}, mean={frame_a.mean():.1f} K")
    print(f"Input frame B:  shape={frame_b.shape}, mean={frame_b.mean():.1f} K")
    print(f"Target frame:   shape={target.shape},  mean={target.mean():.1f} K")
    print()
    print(f"linear MAE  {linear_mae:.3f} K")
    print(f"linear PSNR {linear_psnr:.2f} dB")
    print()
    print("model MAE   N/A (weights not released)")
    print("model PSNR  N/A (weights not released)")
    print()
    print("To run on real data, see the Usage section in README.md.")


if __name__ == "__main__":
    main()
