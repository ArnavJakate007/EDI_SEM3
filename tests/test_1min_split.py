import pandas as pd
import pytest


def test_split_has_enough_test_blocks():
    df = pd.read_csv("experiments/manifests/split_1min_v1.csv")
    test_blocks = df[df["split"] == "test"]["block"].nunique()
    assert test_blocks >= 8, (
        f"only {test_blocks} test blocks — bootstrap will be degenerate"
    )


def test_split_has_all_three_partitions():
    df = pd.read_csv("experiments/manifests/split_1min_v1.csv")
    assert set(df["split"].unique()) >= {"train", "val", "test"}


def test_split_test_rows_exist():
    df = pd.read_csv("experiments/manifests/split_1min_v1.csv")
    assert len(df[df["split"] == "test"]) >= 100, "fewer than 100 test triplets"
