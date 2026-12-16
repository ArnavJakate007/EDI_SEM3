from sattsr.config import load_config


def test_1min_config_cadence():
    cfg = load_config("configs/paper_classical_1min.yaml")
    assert cfg.data.cadence_minutes == 1.0
    assert cfg.data.tolerance_minutes == 0.5
    assert cfg.train.split_block == "week"
    assert cfg.model.flow_source == "classical"
