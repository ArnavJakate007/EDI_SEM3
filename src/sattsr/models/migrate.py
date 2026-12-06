"""Rename refiner weights saved before the refinement-depth refactor.

`RefineNet` was made configurable in 92e7ca1, which turned its fixed attributes into
`nn.ModuleList`s and wrapped its single `ResBlock` in an `nn.Sequential`. That renamed
every refiner tensor, so nine checkpoints trained before the refactor -- including the
three-seed `paper_classical_*` and `paper_raft_*` runs behind the +0.837 dB result --
stopped loading on current code.

The rename is safe to undo automatically because the two modules compute the same
function at the default depth, not merely a similar one. At `channels=32, blocks=1,
levels=2` the configurable builder lays out `enc = [32, 64]`, two strided encoders, one
`ResBlock(64)`, a `ConvTranspose2d(64, 32)` whose output is concatenated with the first
encoder's skip, a second `ConvTranspose2d(64, 32)` with no skip, and a `Conv2d(32, 1)`
-- tensor for tensor what the fixed version built. `tests/test_checkpoint_migration.py`
holds a frozen copy of the old module and asserts bit-identical outputs through a
migrated checkpoint, so this claim is measured on every run rather than argued.

A checkpoint whose depth was never expressible in the old layout cannot have come from
it, so anything already using the new names is returned untouched.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

#: Old attribute prefix -> new one. Order matters only in that each is tried as a
#: prefix match, and no key carries two of these.
_RENAMES: tuple[tuple[str, str], ...] = (
    ("refine.down1.", "refine.downs.0."),
    ("refine.down2.", "refine.downs.1."),
    ("refine.up1.", "refine.ups.0."),
    ("refine.up2.", "refine.ups.1."),
    ("refine.act1.", "refine.acts.0."),
    ("refine.act2.", "refine.acts.1."),
    # The single ResBlock became a one-element Sequential, so its tensors gained a
    # level. Checked after the others because "refine.mid." prefixes them all.
    ("refine.mid.", "refine.mid.0."),
)

#: A checkpoint carrying any of these was written after the refactor.
_ALREADY_MIGRATED = ("refine.downs.", "refine.ups.", "refine.acts.")


def needs_refiner_migration(state: Mapping[str, Any]) -> bool:
    """Whether `state` uses the pre-refactor refiner names."""
    if any(str(k).startswith(_ALREADY_MIGRATED) for k in state):
        return False
    return any(str(k).startswith(("refine.down1.", "refine.up1.")) for k in state)


#: The refiner's input width before 0aabb0a, which appended |warped0 - warped2| to the
#: shared tensor. Unlike the rename this is a real change of function: the old weights
#: were fitted without that channel and there is no value to give it that reproduces
#: what they computed. Nothing can migrate it.
_LEGACY_REFINE_IN_CH = 6
_REFINE_FIRST_CONV = "refine.downs.0.0.weight"


def refiner_input_channels(state: Mapping[str, Any]) -> int | None:
    """Width of the refiner's input in `state`, or None if there is no refiner."""
    migrated = migrate_refiner_keys(state)
    weight = migrated.get(_REFINE_FIRST_CONV)
    return None if weight is None else int(weight.shape[1])


def incompatibility(state: Mapping[str, Any], *, expected_in_ch: int = 7) -> str | None:
    """Why `state` cannot be loaded, as a sentence naming the remedy, or None.

    The bare `load_state_dict` failure for this case is a size mismatch on a tensor
    whose name the reader has to decode, which is how a stranded run gets quietly
    reused with `strict=False` and scored as if it were the same experiment.
    """
    found = refiner_input_channels(state)
    if found is None or found == expected_in_ch:
        return None
    if found == _LEGACY_REFINE_IN_CH and expected_in_ch == 7:
        return (
            "this checkpoint predates 0aabb0a: its refiner takes 6 input channels, "
            "the current one takes 7 (|warped0 - warped2| was appended to the shared "
            "tensor). That is a different function, not a renamed one, so the weights "
            "cannot be migrated -- the run has to be retrained on current code before "
            "its number can be compared with anything measured since."
        )
    return (
        f"this checkpoint's refiner takes {found} input channels and the current model "
        f"builds {expected_in_ch}; the architectures differ and the run must be retrained."
    )


def migrate_refiner_keys(state: Mapping[str, Any]) -> dict[str, Any]:
    """Return `state` with pre-refactor refiner names rewritten.

    A state dict that is already current is copied through unchanged, so this is safe
    to call unconditionally on load.
    """
    if not needs_refiner_migration(state):
        return dict(state)
    out: dict[str, Any] = {}
    for key, value in state.items():
        name = str(key)
        for old, new in _RENAMES:
            if name.startswith(old):
                name = new + name[len(old) :]
                break
        out[name] = value
    return out
