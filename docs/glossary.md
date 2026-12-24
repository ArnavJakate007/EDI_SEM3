# Glossary

| Term | Meaning |
|---|---|
| **Brightness temperature** | The temperature, in kelvin, that would produce the measured infrared radiance. Cold values usually mean high cloud tops |
| **Triplet** | Two input frames and the observed frame between them, used as the truth |
| **H1** | A model trained on 10-minute data beats Farneback on the 10-minute test split. Rejected (1 of 3 seeds). A post-hoc diagnostic traced the failing seeds to a missing-data fill deviation ([test result](test-result.md)) |
| **H1′** | Replication of H1 on a mesoscale hold-out at 10-minute spacing. Accepted, 3 of 3 seeds |
| **H1-1min** | A model trained and tested at 1-minute spacing beats Farneback. Accepted; the seed-1337 checkpoint was later overwritten |
| **H2-1min** | That model beats linear blending on PSNR. Accepted |
| **G2** | Convective predictability study (amended) |
| **G3** | Whether a CNN can predict convective growth from interpolation error (undecided) |
| **G4** | Whether multi-spectral input improves G3 (incomplete) |
| **IFNet** | Coarse-to-fine interpolation network from RIFE, adapted to single-channel thermal imagery |
| **Farneback** | A classical dense optical-flow method, implemented in OpenCV |
| **z-spread** | Standard deviation of error divided by predicted σ. A calibrated model gives about 1.0; the accepted range is 0.90 to 1.10 |
| **Sdot** | Rate of change of convective area in a mesoscale sector |
| **rho ≥ 1** | Triplets in which the convective growth rate exceeds 1; the hardest subset |
| **synthetic=1** | Provenance flag written into every output NetCDF, marking the frame as model-generated |
