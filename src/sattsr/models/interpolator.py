"""The end-to-end frame interpolator: flow initialisation, fusion, refinement."""

from __future__ import annotations

import torch
import torch.nn.functional as F
from torch import Tensor, nn

from sattsr.config import ModelConfig
from sattsr.models.blocks import ResBlock, conv_block
from sattsr.models.flow import RaftLiteFlow
from sattsr.models.ifnet import IFNet

_RESIDUAL_LIMIT = 0.5

#: Bounds on predicted log-variance (normalised units), stopping NLL from running away
#: to +/-inf early in training when the cheapest way to cut the loss is to claim
#: infinite uncertainty. These are NORMALISED, so the sigma they permit scales with the
#: brightness range: sigma = exp(bound / 2) * (bt_max - bt_min).
#:
#: The floor was -9.0, which over a 150 K range is a sigma of 1.67 K -- above the 1.03 K
#: error the model actually makes on easy pixels. 82% of pixels pinned to the bound and
#: the model scored timid (z-spread 0.65) for a reason that was arithmetic, not
#: learning. At -14.0 the floor is 0.14 K, below anything the sensor can resolve.
_LOG_VAR_MIN = -14.0
_LOG_VAR_MAX = 1.0


class VarianceHead(nn.Module):
    """Per-pixel log-variance of the prediction, from the refinement's inputs.

    Deliberately tiny: it estimates how wrong the frame is, it does not help make
    the frame. Sharing the refinement's inputs keeps it ~10k parameters.
    """

    def __init__(self, in_ch: int, channels: int = 16) -> None:
        super().__init__()
        self.body = nn.Sequential(
            conv_block(in_ch, channels, 3, 2, 1),
            ResBlock(channels),
            nn.Conv2d(channels, channels, 3, 1, 1),
            nn.PReLU(channels),
        )
        self.out = nn.Conv2d(channels, 1, 3, 1, 1)

    def forward(self, x: Tensor) -> Tensor:
        h = self.body(x)
        h = F.interpolate(h, size=x.shape[-2:], mode="bilinear", align_corners=False)
        return torch.clamp(self.out(h), _LOG_VAR_MIN, _LOG_VAR_MAX)


class RefineNet(nn.Module):
    """U-Net predicting a bounded correction to the fused frame.

    Depth and width are configurable because this is the measured lever in this
    field: WR-Net reports +2.31 dB on IR from its refine stage over warp-only, the
    largest single measured gain in the geostationary interpolation literature, and
    the default here carries one ResBlock against IFNet's twelve. The defaults
    reproduce the original shallow refiner exactly so existing runs are unchanged.
    """

    def __init__(self, in_ch: int, channels: int = 32, blocks: int = 1, levels: int = 2) -> None:
        super().__init__()
        if levels < 1 or blocks < 1:
            raise ValueError("levels and blocks must both be >= 1")
        self.blocks = int(blocks)
        self.levels = int(levels)

        enc = [channels * 2**i for i in range(levels)]
        downs, prev = [], in_ch
        for width in enc:
            downs.append(conv_block(prev, width, 3, 2, 1))
            prev = width
        self.downs = nn.ModuleList(downs)
        self.mid = nn.Sequential(*[ResBlock(enc[-1]) for _ in range(blocks)])

        ups, acts, cur = [], [], enc[-1]
        for j in range(levels):
            skip_at = levels - 2 - j
            out_ch = enc[skip_at] if skip_at >= 0 else channels
            ups.append(nn.ConvTranspose2d(cur, out_ch, 4, 2, 1))
            acts.append(nn.PReLU(out_ch))
            cur = out_ch + (enc[skip_at] if skip_at >= 0 else 0)
        self.ups = nn.ModuleList(ups)
        self.acts = nn.ModuleList(acts)
        self.out = nn.Conv2d(cur, 1, 3, 1, 1)

    def forward(self, x: Tensor) -> Tensor:
        skips: list[Tensor] = []
        for down in self.downs:
            x = down(x)
            skips.append(x)
        x = self.mid(x)
        for j, (up, act) in enumerate(zip(self.ups, self.acts, strict=True)):
            x = act(up(x))
            skip_at = self.levels - 2 - j
            if skip_at >= 0:
                x = torch.cat([x, skips[skip_at]], dim=1)
        return torch.tanh(self.out(x)) * _RESIDUAL_LIMIT


class FrameInterpolator(nn.Module):
    """RAFT-lite flow initialisation -> RIFE-style fusion -> residual refinement."""

    def __init__(self, cfg: ModelConfig) -> None:
        super().__init__()
        self.cfg = cfg
        #: Inference reads this to know whether it must supply a flow itself.
        self.flow_source = cfg.flow_source
        learned = cfg.flow_source == "raft" and cfg.use_raft_init
        self.flow_net = RaftLiteFlow.from_config(cfg) if learned else None
        self.ifnet = IFNet(cfg)
        # i0, i2, warped0, warped2, merged, mask, |warped0 - warped2|. The last is the
        # same conditioning argument as the variance head: where the two warped views
        # disagree is where the fusion needs correcting, and a small net should be
        # handed that rather than made to subtract two near-identical fields.
        self.refine = RefineNet(
            in_ch=7,
            channels=cfg.refine_channels,
            blocks=cfg.refine_blocks,
            levels=cfg.refine_levels,
        )
        # 7 inputs: the refinement's six, plus the warped pair's disagreement. Where
        # the two warped neighbours disagree the interpolation is uncertain, and the
        # head should be given that rather than made to subtract two near-identical
        # fields -- a conditioning lesson this project measured on its own data.
        self.variance = VarianceHead(in_ch=7) if cfg.variance_head else None

    @property
    def size_multiple(self) -> int:
        """Input height and width must both be divisible by this."""
        return max(self.ifnet.size_multiple, 8)

    @staticmethod
    def flow_init_from_pair(pair: Tensor, t: Tensor) -> Tensor:
        """Scale a full-resolution (N, 4, H, W) flow pair to the target instant.

        `pair` holds [flow_02, flow_20] in pixels. The linear-motion identity is the
        same whoever estimated the flow, so this is shared by both sources.
        """
        tt = t.reshape(-1, 1, 1, 1).to(pair.dtype)
        return torch.cat([-tt * pair[:, :2], -(1.0 - tt) * pair[:, 2:4]], dim=1)

    def _flow_init(self, i0: Tensor, i2: Tensor, t: Tensor) -> Tensor | None:
        if self.flow_net is None:
            return None
        flow_02, flow_20 = self.flow_net(i0, i2)
        tt = t.reshape(-1, 1, 1, 1).to(i0.dtype)
        # linear-motion identity, then lift from 1/8 resolution back to full pixels
        f_t0 = -tt * flow_02
        f_t2 = -(1.0 - tt) * flow_20
        coarse = torch.cat([f_t0, f_t2], dim=1)
        return F.interpolate(coarse, size=i0.shape[-2:], mode="bilinear", align_corners=False) * 8.0

    def forward(
        self,
        i0: Tensor,
        i2: Tensor,
        t: Tensor | float = 0.5,
        flow_pair: Tensor | None = None,
    ) -> dict[str, Tensor]:
        """Synthesize the frame at normalised time `t` between `i0` and `i2`.

        `flow_pair` is an externally estimated (N, 4, H, W) [flow_02, flow_20] in
        pixels; when given it replaces the learned estimate entirely.
        """
        if not torch.is_tensor(t):
            t = torch.full((i0.shape[0],), float(t), device=i0.device, dtype=i0.dtype)
        t = t.to(device=i0.device, dtype=i0.dtype).reshape(-1)

        init = (
            self.flow_init_from_pair(flow_pair.to(i0.dtype), t)
            if flow_pair is not None
            else self._flow_init(i0, i2, t)
        )
        out = self.ifnet(i0, i2, t, flow_init=init)
        shared = torch.cat(
            [
                i0,
                i2,
                out["warped0"],
                out["warped2"],
                out["merged"],
                out["mask"],
                (out["warped0"] - out["warped2"]).abs(),
            ],
            dim=1,
        )
        residual = self.refine(shared)
        out["residual"] = residual
        out["pred"] = torch.clamp(out["merged"] + residual, 0.0, 1.0)
        if self.variance is not None:
            out["log_var"] = self.variance(shared)
        return out

    @torch.no_grad()
    def interpolate(self, i0: Tensor, i2: Tensor, t: Tensor | float = 0.5) -> Tensor:
        """Inference shortcut returning just the predicted frame."""
        return self.forward(i0, i2, t)["pred"]


def build_model(cfg: ModelConfig) -> FrameInterpolator:
    """Construct the interpolator described by `cfg`."""
    return FrameInterpolator(cfg)
