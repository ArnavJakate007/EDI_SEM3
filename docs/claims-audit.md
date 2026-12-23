# Claims audit — sattsr-thermal-interpolation

Built 2026-12-22 as part of the final release pass.
Rules: (1) every number traced to a file; (2) reported = source value or rounds to it; (3) sign convention stated.
"NO" = number disagrees with source. "FLAG" = no source file; value cannot be verified.

| # | Claim text | File:line | Number | Source file | Source value | Match | Pre-registered |
|---|---|---|---|---|---|---|---|
| 1 | ΔMAE +0.05 K vs linear | README:3,15,47 | 0.05 K | reports/h1_1min/test_clean_classical_1min_s{seed}.json → summary.overall.{linear,model}.mae | mean(0.049,0.051,0.049)=0.0497 K | YES (rounds to 0.05) | No (observed) |
| 2 | ΔMAE +0.19 K vs Farneback | README:3,15,47 | 0.19 K | same | mean(0.1902,0.1924,0.1901)=0.1909 K | YES (rounds to 0.19) | No (observed) |
| 3 | H1' +0.075–+0.079 K vs Farneback | README:45 (after PR#7) | +0.075–+0.079 K | reports/h1prime/test_clean_classical_s{seed}.json → summary.overall | 0.0751,0.0764,0.0793 | YES | Yes |
| 4 | H1' 356 triplets | README:45 | 356 | same → summary.n_samples | 356.0 | YES | Yes |
| 5 | Himawari mean ΔPSNR +0.56 dB | README:15,53 | +0.56 dB | reports/himawari_multiseed/test_clean_s{seed}.json → summary.overall | mean(0.634,0.515,0.536)=0.562 | YES (rounds to 0.56) | No |
| 6 | H2-1min mean ΔPSNR +2.59 dB vs linear | README:48 | +2.59 dB | reports/h1_1min/test_clean_classical_1min_s{seed}.json | mean(2.535,2.670,2.576)=2.593 | YES (rounds to 2.59) | Yes |
| 7 | H1-1min 3 273 triplets | README:24 | 3273 | reports/h1_1min/test_clean_classical_1min_s1337.json → config.provenance.split_counts.test | 3273 | YES | Yes |
| 8 | H1-1min 11 weeks | README:24 | 11 | docs/h1-1min-result.md (verified per-week table) | 11 | YES | Yes |
| 9 | Calibration z-spread 0.891/0.957/0.989; 2/3 pass | README:52 (Calibration row) | 0.891,0.957,0.989 | reports/calibration/cal_s{seed}.json → all.z_spread | 0.8910,0.9574,0.9892 | YES | Yes |
| 10 | Model MAE 0.14 K (hero figure alt text) | README:20 | 0.141 K | reports/h1_1min/test_clean_classical_1min_s{seed}.json | mean(0.1411,0.1389,0.1411)=0.1404 K | **NO** — alt text says 0.141 (mode), mean is 0.140 | No |
| 11 | Farneback MAE 0.331 K (hero alt text) | README:20 | 0.331 K | same | mean(0.3313,0.3313,0.3313)=0.3313 | YES (rounds to 0.331) | No |
| 12 | Linear MAE 0.190 K (hero alt text) | README:20 | 0.190 K | same | 0.1900 | YES | No |
| 13 | ΔPSNR +2.5–2.7 dB vs linear | README:15 | +2.5–2.7 dB | same | 2.535,2.670,2.576 | YES (range rounds to 2.5–2.7) | Yes |
| 14 | ΔPSNR +7.5 dB vs Farneback | README:15 | +7.5 dB | same | 7.447,7.582,7.488, mean=7.506 | YES (rounds to 7.5) | No |
| 15 | Farneback weak: linear beats it by 0.14 K | README:15 | 0.14 K | same | fb.mae-lin.mae=0.3313-0.1900=0.1413 | YES (rounds to 0.14) | No |
| 16 | Himawari per-seed n: 188/181/215 | README:details | 188,181,215 | reports/himawari_multiseed/test_clean_s{seed}.json → summary.n_samples | 188,181,215 | YES | No |
| 17 | H1' per-seed ΔMAE: 0.075/0.076/0.079 | README:details (after PR#7) | 0.075/0.076/0.079 | reports/h1prime/test_clean_classical_s{seed}.json | 0.0751/0.0764/0.0793 | YES | Yes |
| 18 | H1' per-seed ΔPSNR: 0.727/0.753/0.760 | README:details (after PR#7) | 0.727/0.753/0.760 | same | 0.727/0.753/0.760 | YES | Yes |
| 19 | H1-1min per-seed ΔMAE vs fb: 0.1902/0.1924/0.1901 | README:details | 0.1902/0.1924/0.1901 | reports/h1_1min/test_clean_classical_1min_s{seed}.json | 0.1902/0.1924/0.1901 | YES | No |
| 20 | H1-1min per-seed ΔPSNR vs fb: 7.447/7.582/7.488 | README:details | 7.447/7.582/7.488 | same | 7.447/7.582/7.488 | YES | No |
| 21 | H1-1min per-seed ΔPSNR vs linear: 2.535/2.670/2.576 | README:details | 2.535/2.670/2.576 | same | 2.535/2.670/2.576 | YES | No |
| 22 | H1 rejected: 1 of 3 seeds passed | README:44 | 1/3 | docs/test-result.md | verified in test-result.md | YES | Yes |
| 23 | G3 r=0.487 [0.459, 0.509] | README:details | 0.487 | docs/g3-result.md | 0.487 | YES (source is docs, no reports/ JSON) | Yes |
| 24 | Noise floor ~0.1 K inferred | README:15,55 | ~0.1 K | (stated as inferred, not measured) | FLAG: correctly attributed as inferred | n/a | No |
| 25 | "160 test triplets each" (calibration rerun) | docs/calibration-rerun-result.md | 160 | reports/calibration/cal_s{seed}.json → n_triplets | 160 (all 3 seeds) | YES — source is reports/calibration/ not calibration_rerun/; calibration_rerun/ uses variance head (var_ checkpoints) on a different split (468/374/450 samples) | Yes |
| 26 | Calibration rerun z-spread values in result doc | docs/calibration-rerun-result.md | 0.891/0.957/0.989 | reports/calibration/cal_s{seed}.json → all.z_spread | 0.8910/0.9574/0.9892 | YES | Yes |
| 27 | INSAT ΔMAE range +0.107 to +0.123 K | docs/insat-multiseed-result.md | +0.107–+0.123 K | reports/insat_multiseed/finetuned_s{seed}.json | 0.1067/0.1120/0.1234 | YES | Yes |
| 28 | Himawari mean ΔMAE −0.0760 | docs/himawari-sweep-result.md | 0.0760 K | reports/himawari_multiseed | mean(0.0842,0.0718,0.0721)=0.0760 | YES | No |
| 29 | Himawari ΔMAE per-seed: −0.0842/−0.0718/−0.0721 | docs/himawari-sweep-result.md | 0.0842/0.0718/0.0721 | same | YES | YES | No |

## Wording sweep

| Term | Location | Status | Fix |
|---|---|---|---|
| "3 seeds confirmed" (1-min) | README tagline, In 30 seconds, status table, Glossary | WRONG — s1337 checkpoint overwritten; 2/3 re-verifiable | Add caveat: "recorded result for 3 seeds; 2 seeds (s2024, s7) re-verifiable against recorded checkpoint hashes; seed-1337 checkpoint later overwritten" |
| "confirmed in all 3 seeds" (H1-1min) | README:15 | WRONG — same as above | Same fix |
| "CONFIRMED (3/3 seeds)" | docs/h1-1min-result.md:6 | WRONG | Add caveat |
| "pre-training" / "pretrained" | docs/paper/paper_body.html, fig1_system.svg | WRONG — Himawari was retrained from scratch | Fix in Phase 4 |
| "transfer" | paper_body.html:625 | WRONG | Fix in Phase 4 |
| "INSAT-3DS" | make_figures.py:82,95; fig1_system.svg:31,71 | WRONG — only INSAT-3DR evaluated | Fix in Phase 4 |
| "cross-sensor generalisation" | README "Built vs reused" table | CORRECT — the architecture transfers, retrained; wording is accurate | OK |
| "confirmed" / "proves" | No "proves" in README; "confirmed" only used for pre-registered results | CORRECT where used for pre-registered hypotheses | OK |
| "SOTA" / "state-of-the-art" | Not in README or key docs | OK | None |
| "without retraining" | docs/himawari-sweep-result.md notes: explicitly says "incorrect" and corrects it | Corrected in source doc | OK |
| "distribution shift" | README:16 — "Likely cause: distribution shift (not tested)" | CORRECT — marked as untested | OK |
| "10 minutes apart" | Not found in incorrect context | OK | None |
| "calibrated" | README/docs uses "replicates 2/3 seeds" — not "calibrated model" | CORRECT | OK |
| "(source: )" empty | README:60 (H1-1min), README:76 (Himawari), README:84 (G3) | WRONG — missing source | Fill in |

## Summary
- Claims checked: 29
- Claims wrong: 1 (row 10 — alt text; fixed this PR)
- Claims fixed (this PR): row 10 (alt text), s1337 wording (6 locations), empty source citations (3)
- Flagged with no reports/ JSON source: row 23 (G3 r value, source is docs/g3-result.md), row 24 (noise floor, correctly attributed as inferred)
- Note on row 25: "160 triplets" traces to reports/calibration/cal_s{seed}.json → n_triplets=160. The calibration_rerun JSONs (468/374/450) are a separate variance-head experiment on a different split — not the same run.


## Extension — paper body and result docs

| # | Claim text | File:line | Number | Source file | Source value | Match | Pre-registered |
|---|---|---|---|---|---|---|---|
| 30 | abstract: beat Farneback 0.075-0.079 K MAE, 3 seeds | docs/paper/paper_body.html:12 | 0.075-0.079 | reports/h1prime/test_clean_classical_s{seed}.json | 0.0751/0.0764/0.0793 | YES | Yes |
| 31 | abstract: INSAT 0.107-0.123 K, 3 seeds | docs/paper/paper_body.html:13 | 0.107-0.123 | reports/insat_multiseed/finetuned_s{seed}.json | 0.1067/0.1120/0.1234 | YES | Yes |
| 32 | abstract: fine-tuning beats zero-shot +0.40 dB | docs/paper/paper_body.html:14 | +0.40 dB | docs/insat-multiseed-result.md (derived) | FLAG: no reports/ JSON for zero-shot PSNR delta | FLAG | No |
| 33 | abstract: RAFT→classical +1.05 dB, removes 430k params | docs/paper/paper_body.html:14-15 | +1.05 dB | docs/h2-result.md | FLAG: no reports/ JSON | FLAG | No |
| 34 | abstract: z-spread 0.891-0.989, 2/3 seeds pass | docs/paper/paper_body.html:16 | 0.891-0.989 | reports/calibration/cal_s{seed}.json → all.z_spread | 0.8910/0.9574/0.9892 | YES | No |
| 35 | paper calibration: 160 triplets/seed, 3 seeds | docs/paper/paper_body.html:430 | 160 per seed | reports/calibration/cal_s{seed}.json → n_triplets | 160 | YES | Yes |
| 36 | Table II GOES-19: 356 test triplets (H1') | docs/paper/paper_body.html:279 | 356 | reports/h1prime/test_clean_classical_s1337.json → summary.n_samples | 356 | YES | No |
| 37 | pre-trained on GOES-19 and Himawari-8 | docs/paper/paper_body.html:9 | pre-trained | docs/himawari-sweep-result.md says retrained from scratch | WRONG — Himawari was retrained, not pre-training | NO — fixed in Phase 4 | No |
| 38 | Table II Himawari: Pre-training and transfer | docs/paper/paper_body.html:267 | Pre-training | docs/himawari-sweep-result.md | WRONG — retrained from scratch | NO — fixed in Phase 4 | No |
| 39 | make_figures.py INSAT-3DR/3DS label | docs/paper/make_figures.py:82,95 | INSAT-3DR/3DS | reports/ only has INSAT-3DR data | WRONG label | NO — fixed in Phase 4 | Yes |

**Total claims checked: 29 (original) + 10 (paper/extended) = 39**

**NO rows after Phase 4 fixes:** rows 37, 38, 39 (pre-training/INSAT-3DS language) are fixed in fix/paper-claims branch.

## Correction note, 2026-12-23

The "distribution shift" row above is marked CORRECT / OK. That verdict was wrong. The
README sentence also described H1 as a test on 1-minute gaps; H1 was scored on the
10-minute test split, and the documented cause is a missing-data fill deviation
(`docs/test-result.md`). The audit also missed that the README listed INSAT-3DR under
10-minute cadence; it is 30-minute. The rows above are left as recorded.
