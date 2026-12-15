# State of the Art: Temporal Interpolation / Temporal Super-Resolution of Geostationary Weather Satellite Imagery (as of October 2026)

**Scope note on verification.** Several of the most-cited numbers in this area sit in tables inside PDFs that could not be text-extracted in this session (the IEEE TNNLS version of Vandal & Nemani; the AMS JTECH Apke 2022 proof PDF). Where that happened I say so explicitly in the Gaps subsection rather than reconstructing values. Two items below rest on web-search snippets whose underlying documents failed to fetch (DNS/403) — these are flagged inline as snippet-sourced and should be re-verified before being asserted in a report.

---

## Q1. What published deep-learning methods interpolate geostationary infrared imagery (GOES ABI, Himawari AHI, Meteosat SEVIRI/FCI, INSAT-3D/3DR)?

### Takeaway

The published, peer-reviewed deep-learning literature on geostationary (GEO) frame interpolation is remarkably thin — essentially two lineages: Vandal & Nemani's Super SloMo adaptation on GOES-16 ABI (2019 arXiv → IEEE TNNLS), and Seo et al.'s WR-Net on GK2A (AAAI 2023), which is the only work reporting a head-to-head quantitative table against the former. No peer-reviewed GEO *interpolation* paper was found for Himawari AHI, Meteosat SEVIRI/FCI, or INSAT-3D/3DR; the INSAT work that exists is unrefereed GitHub/hackathon projects, and the 2024–2026 published activity on these platforms is *nowcasting* (future-frame extrapolation), not interpolation.

### Cited Findings

**Lineage 1 — Vandal & Nemani (Super SloMo on GOES-R ABI)**

- "Temporal Interpolation of Geostationary Satellite Imagery with Task Specific Optical Flow," Thomas Vandal and Ramakrishna Nemani (NASA Ames Research Center / Bay Area Environmental Research Institute), submitted 28 Jul 2019 — [arXiv:1907.12013](https://arxiv.org/abs/1907.12013)
- Stated objective: "we apply this technique to 16-bands of GOES-R/Advanced Baseline Imager mesoscale dataset to temporally enhance full disk hemispheric snapshots of different spatial resolutions from 15 minutes to 1 minute" — [arXiv-vanity full text](https://www.arxiv-vanity.com/papers/1907.12013/)
- Architecture: three Super SloMo (SSM) variants — SSM-G (one global model trained across all bands), SSM-T (task-specific, separate weights trained per band), SSM-TMS (task-specific plus multi-scale blocks; fewer parameters than SSM-T). Baseline is linear interpolation, `Î_t = (1−t)·I_0 + t·I_1` — [arXiv-vanity §5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Dataset / protocol: GOES-16 ABI Mesoscale 1-minute (M1) imagery; training = all samples from every 5th day of 2018; testing = randomly selected examples from 2019; 264×264 sub-images randomly cropped to 256×256; per-channel standardized normalization; inputs (I_0, I_1) 10 minutes apart with a random intermediate label I_t; random flips/rotations; 20% validation split; Adam. Band 13 (10.3 µm) used for ablations "as used in studies of convection and atmospheric motion vectors." Individual networks trained for each of the 16 channels on NASA's Pleiades supercomputer / NASA Earth Exchange — [arXiv-vanity §5.1](https://www.arxiv-vanity.com/papers/1907.12013/)
- Metrics used: RMSE, PSNR, SSIM — [arXiv-vanity §5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Qualitative result statements: "The gap between linear and SSM models is pronounced"; SSM-T and SSM-TMS have similar performance; "SSM-G which is a more generalized model does not perform quite as well as SSM-T and SSM-TMS, suggesting task specific models across bands perform better." Sensitivity test varied the I_0→I_1 gap from 5 to 45 minutes (a 45-minute gap "contains 9x more displacement than a 5-minute gap"); over the first 15 minutes all SSM variants performed similarly and better than linear, and as the gap widened SSM-TMS and SSM-G began outperforming SSM-T — [arXiv-vanity §5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Journal version: "Temporal Interpolation of Geostationary Satellite Imagery With Optical Flow," *IEEE Transactions on Neural Networks and Learning Systems*, DOI [10.1109/TNNLS.2021.3101742](https://doi.org/10.1109/tnnls.2021.3101742). NASA NTRS lists volume 34, issue 7 with a July 2023 issue date — [NTRS 20210020625](https://ntrs.nasa.gov/citations/20210020625); ResearchGate dates the online-first version to August 2021 — [ResearchGate](https://www.researchgate.net/publication/353809234_Temporal_Interpolation_of_Geostationary_Satellite_Imagery_With_Optical_Flow). Citing papers are inconsistent: WR-Net cites it as 2021 — [arXiv:2303.04405](https://arxiv.org/html/2303.04405); a NOAA report cites it as 2022 — [NOAA repository](https://repository.library.noaa.gov/view/noaa/52488/noaa_52488_DS1.pdf). **Cite the DOI, not a year, to avoid the conflict.**
- Earlier conference/abstract version: "Optical Flow for Intermediate Frame Interpolation of Multispectral Geostationary Satellite Data," which "extends Super SloMo (SSM) from single optical flow estimates to multichannel where flows are computed per wavelength band," applied to "up to 8 multispectral bands of GOES-R/Advanced Baseline Imager mesoscale dataset," 15-minute full-disk → 1-minute, reported to "vastly outperform the linear interpolation baseline" — [NTRS 20190033878](https://ntrs.nasa.gov/citations/20190033878)
- Reference implementation released: [github.com/tjvandal/geostationary-superslomo](https://github.com/tjvandal/geostationary-superslomo)

**Lineage 2 — WR-Net (GK2A / GEO-KOMPSAT-2A AMI)**

- "Intermediate and Future Frame Prediction of Geostationary Satellite Imagery With Warp and Refine Network," Minseok Seo, Yeji Choi, Hyungon Ry, Heesun Park, Hyeongjun Bae, Hyesook Lee, Wanseok Seo — [arXiv:2303.04405](https://arxiv.org/abs/2303.04405); arXiv comments field states the paper was accepted at an AAAI 2023 venue
- Architecture: three components — (1) TV-L1 (classical variational) optical flow warp, deliberately chosen over learned flow; (2) a non-local-attention "multi-temporal fusion layer"; (3) a VGG16-backboned U-Net refine network. Stated rationale: "The deep-learning-based model is trained on the human-centric view of the RGB channel and does not work on geostationary satellites, which is gray-scale one-channel imagery" — [arXiv:2303.04405 abstract](https://arxiv.org/abs/2303.04405)
- Hyperparameters: TV-L1 time step τ=0.25, attachment weight λ=0.15, tightness θ=0.3; random crop 975×775 plus random 90° rotation; each fusion-network input channel embedded to 512 channels; 8× NVIDIA A100, batch 64, Adam, lr 1e-4. The authors warn "the hyperparameters of the TV-L1 algorithm has a significantly effect on the performance, so it must be adjusted according to the dataset" — [arXiv:2303.04405 §Experiments/Training](https://arxiv.org/html/2303.04405)
- Cadence targeted: "interpolation of temporal resolution at 4 min intervals to 2 min intervals in large-scale GK2A geostationary meteorological satellite imagery" — [arXiv:2303.04405 abstract](https://arxiv.org/abs/2303.04405)
- **Full quantitative table (GK2A, PSNR ↑ / SSIM ↑)** — [arXiv:2303.04405 Table 1](https://arxiv.org/html/2303.04405):

| Method | Channel | PSNR | SSIM |
|---|---|---|---|
| Linear | IR 10.5 µm | 38.667 | 0.745 |
| SSM-T (Vandal & Nemani) | IR 10.5 µm | 43.285 | 0.831 |
| WR-Net (warp only) | IR 10.5 µm | 44.213 | 0.904 |
| WR-Net (full) | IR 10.5 µm | **46.527** | **0.934** |
| Linear | SW 0.38 µm | 38.381 | 0.719 |
| SSM-T | SW 0.38 µm | 45.935 | 0.827 |
| WR-Net (warp only) | SW 0.38 µm | 48.237 | 0.922 |
| WR-Net (full) | SW 0.38 µm | **50.538** | **0.936** |
| Linear | WV 0.69 µm | 43.526 | 0.766 |
| SSM-T | WV 0.69 µm | 51.842 | 0.895 |
| WR-Net (warp only) | WV 0.69 µm | 56.191 | 0.929 |
| WR-Net (full) | WV 0.69 µm | **58.350** | **0.973** |

  (Note: the channel labels "SW 0.38 µm" and "WV 0.69 µm" are as printed in the paper; 0.38 µm and 0.69 µm are visible/near-UV wavelengths, not shortwave-IR or water-vapour bands, so the paper's channel labelling appears internally inconsistent. Treat the labels with caution; the IR 10.5 µm row is the one relevant to IR interpolation.)
- Key headline deltas on the IR band: WR-Net full gains **+7.86 dB PSNR / +0.189 SSIM over linear**, and **+3.24 dB PSNR / +0.103 SSIM over SSM-T**. Even the warp-only (no learned refinement) variant beat SSM-T: "the performance of video frame interpolation by extracting the optical flow through the TV-L1 algorithm and simply warping the optical flow was higher than that of SSM-T" — [arXiv:2303.04405 §Video frame interpolation results](https://arxiv.org/html/2303.04405)
- Scope limitation acknowledged by the authors: experiments used single channels only; multichannel treatment left as future work — [arXiv:2303.04405](https://arxiv.org/abs/2303.04405)

**Related but withdrawn**

- "A Multi-In-Single-Out Network for Video Frame Interpolation without Optical Flow" (MISO-VFI), Jaemin Lee et al., submitted 20 Nov 2023, evaluated on GK2A — **withdrawn by the authors** (v3, 5 Dec 2023: "This paper has been withdrawn by Jaemin Lee"; "No license for this version due to withdrawn") — [arXiv:2311.11602](https://arxiv.org/abs/2311.11602). Should not be cited as a result.

**Classical/variational, 2026, directly on Himawari-8 + INSAT-3D**

- "Reliable cloud motion estimation and interpolation of cyclones through fractional order variational technique," Nikita Yadav and Pushpendra Kumar, *Physica Scripta*, 2026, DOI [10.1088/1402-4896/ae721f](https://doi.org/10.1088/1402-4896/ae721f). Method: variational optical flow with Grünwald–Letnikov fractional derivatives, Euler–Lagrange minimisation, plus a fractional anisotropic-diffusion denoising component. Datasets: "various types of cyclone datasets from Himawari-8 and INSAT-3D geostationary satellites, covering both the Western North Pacific and North Indian Ocean basins." Notably the authors state "velocity components alone are insufficient for analyzing cloud motion under intermediate weather conditions," and therefore "a sigmoid-based interpolation technique is further employed" — abstract retrieved via [Semantic Scholar Graph API, CorpusId 289299391](https://api.semanticscholar.org/graph/v1/paper/DOI:10.1088/1402-4896/ae721f?fields=title,abstract,year,venue)

**Frequently mis-cited as GEO but is NOT**

- Shi, Liu, Zhang, Tang, Zhang, "Enhancing Satellite Image Sequences through Multi-Scale Optical Flow-Intermediate Feature Joint Network," *Remote Sensing* 16(2):426, 2024, DOI [10.3390/rs16020426](https://doi.org/10.3390/rs16020426). Combines multi-scale optical flow with jointly refined intermediate features and a spectral loss; reports "a 7.54% lower Root Mean Square Error than other approaches." **Dataset is Landsat-8 and Sentinel-2, i.e. polar-orbiting optical time series with multi-day revisit, not geostationary.** Motivation is gap-filling for sensor malfunction/cloud, not sub-scan-interval synthesis — abstract via [Semantic Scholar Graph API, CorpusId 267124260](https://api.semanticscholar.org/graph/v1/paper/DOI:10.3390/rs16020426?fields=title,abstract,year,venue,authors)

**Unrefereed INSAT-3D/3DR activity (do not treat as published results)**

- `SomyadipJana/seamless-sat-frames` — deep optical-flow interpolation targeting INSAT-3DS/3DR, GOES-19, Himawari-8; trains on GOES-19 because it has real middle frames for ground truth; validates with SSIM, PSNR, MSE, FSIM. The README states classical flow struggles because "cloud motion is non-rigid — clouds swirl, merge, split, and dissipate rather than moving like solid objects" — [GitHub](https://github.com/SomyadipJana/seamless-sat-frames)
- `Abhishekanand19/ISRO-hackathon-satellite-frame-interpolation` (ISRO problem statement PS-12) — optical-flow interpolation "designed for future deployment on INSAT satellite datasets," i.e. apparently not yet run on INSAT data — [GitHub](https://github.com/Abhishekanand19/ISRO-hackathon-satellite-frame-interpolation)
- `HimanshuSolo/Antara` — same ISRO problem statement, uses FILM (multiple evenly-spaced intermediate frames); lists INSAT-3D/3DR validation via MOSDAC as a stretch goal — [GitHub](https://github.com/HimanshuSolo/Antara)
- `Sur3377/Enhancing-Satellite-Temporal-Resolution` — UPR-Net applied to GOES-19 — [GitHub](https://github.com/Sur3377/Enhancing-Satellite-Temporal-Resolution)
- Official ISRO context: INSAT-3D and INSAT-3DR together "provide the multi-spectral images of the earth and the atmosphere at every 15-minute interval from Imager" — [ISRO](https://www.isro.gov.in/insat-3dr-augments-insat-3d-improved-weather-monitoring-and-prediction)

### Inferences

- The field has only one published cross-method benchmark (WR-Net Table 1), and it is on GK2A, single-channel, 4→2 min. There is no published benchmark for GOES ABI, SEVIRI/FCI, AHI, or INSAT-3D/3DR with a comparable multi-method table. A new GEO IR interpolator therefore has essentially no established public leaderboard to beat, and must build its own baselines.
- WR-Net's warp-only variant beating a fully-learned SSM-T suggests that, at least at short 4-minute gaps on GK2A, the learned flow estimator was the weak link rather than the intensity model — which cuts against the assumption that "more learned flow" is the way forward.
- The ISRO problem statement (PS-12) appears to have generated a cluster of 2025–2026 student projects on exactly the INSAT-3D/3DR interpolation problem, with no peer-reviewed output. That is both a literature gap and a signal that the problem is considered live by ISRO.

### Gaps

- **I could not retrieve the actual RMSE/PSNR/SSIM table values from either version of Vandal & Nemani.** The arXiv-vanity rendering omits Tables 2–3, and the NTRS PDF ([link](https://ntrs.nasa.gov/api/citations/20210020625/downloads/Temporal_Interpolation_of_Geostationary_Satellite_Imagery_With_Optical_Flow.pdf)) returned only PDF structure/metadata on extraction. The only numbers I can attach to SSM-T are WR-Net's reproduction on GK2A, which is a different satellite and cadence. Anyone citing "SSM-T achieves X dB on ABI" needs to open that PDF manually.
- No peer-reviewed interpolation paper found for Meteosat SEVIRI or MTG/FCI. The SEVIRI deep-learning work found is nowcasting (see Q3/Q6).
- No peer-reviewed interpolation paper found for Himawari AHI alone (the Physica Scripta 2026 paper uses AHI but is a cyclone-motion/variational study with a sigmoid interpolation add-on, not a dedicated interpolator).
- No peer-reviewed FY-4A/FY-4B AGRI temporal interpolation paper found. (FY-4A context retrieved: full-disk cadence improved from 30 to 15 min, China/East Asia regional every 5 min; AGRI spatial resolution 4 km — but the retrieved FY-4 deep-learning papers are aerosol retrieval, COT retrieval, radar-reflectivity reconstruction, and *spatial* super-resolution benchmarking, e.g. [FY4ASR datasets, Remote Sensing 14(21):5594](https://doi.org/10.3390/rs14215594), not temporal interpolation.)
- I did not retrieve numeric results from the Physica Scripta 2026 paper (paywalled; only the abstract was available via the Semantic Scholar API).

---

## Q2. What classical / operational approaches exist, and what accuracy do they claim?

### Takeaway

The operational-adjacent state of the art is Jason Apke's dense variational optical flow line at CIRA (OCTANE software, OVERCAST project), where temporal interpolation is used as a *means* — to co-register multi-sensor cloud composites to a common valid time, and as the tuning target for flow retrieval — rather than as a delivered imagery product. Its headline accuracy claim is a **4.6–13.5% reduction in cloud-top-height RMSE** between GEO and LEO imagers across six case studies. I found **no** EUMETSAT or NOAA documentation describing an operational temporal-interpolation product for imagery itself.

### Cited Findings

**Apke et al., "Temporal Correction" (the key operational-adjacent paper)**

- Jason Apke, Jackson Tobin, Yoo-Jeong Noh, Charles White, John Haynes, "Using Optical Flow Temporal Interpolation of Satellite Imagery to Assist Multi-Sensor Global Cloud Product Composites." Web search identifies this as a December 2025 *Journal of Atmospheric and Oceanic Technology* article; its companion dataset was published on Dryad 5 Dec 2025, DOI [10.5061/dryad.fbg79cp80](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80). An AMS conference version is indexed at [ADS 2025AMS...10553784A](https://ui.adsabs.harvard.edu/abs/2025AMS...10553784A/abstract)
- Problem framing: "Common cloud-product composites simply use a pixel within the nearest scan time (with similar sensor zenith angles) to select as the valid cloud state for any given image. Such an assumption leaves clouds out of valid time position, especially when large temporal differences exist between the composite valid time and imagery scan time over fast-moving clouds (i.e. cirrus)" — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)
- Method: "The method uses an advanced dense (every image pixel) optical flow retrieval technique coupled with a simple, occlusion reasoning warping method commonly used for temporal resolution enhancement" — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)
- **Tuning protocol (directly relevant to interpolation accuracy):** "The optical flow retrieval was tuned using a large comparison between temporally interpolated full-disk geostationary satellite imagery to corresponding fine-temporal resolution 1-min scans" — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)
- **Accuracy claim:** "It is demonstrated through six separate case studies that the temporal correction methodology improves the correspondence between retrieved cloud-top heights from various geostationary and low-earth orbiting imagers by ~4.6-13.5% in reduction of root mean squared error after such products are parallax corrected and remapped to a common rectilinear grid. Similar improvements can be extended to products relevant to 3D cloud reconstruction, such as cloud-base height" — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80). **Conflict:** a web search reported that a conference-version abstract of the same work gives 7–16% RMSE reduction. I could not open the conference abstract to confirm; the Dryad figure (4.6–13.5%) is the one I verified directly. Flag this discrepancy rather than picking one.
- Data used: "imagery and cloud-products derived from the GOES-R Advanced Baseline Imager (ABI), the Meteosat-10 Spinning Enhanced Visible and Infrared Imager (SEVIRI), and the SNPP Visible Infrared Imaging Radiometer Suite (VIIRS) ascending orbits"; cloud products from CLAVR-x; the two reproducible case studies are 20 March 2024 (ABI + SEVIRI) and 14 February 2024 (VIIRS, which "must correct several ABI images") — [Dryad README](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)
- Code released as `OCTANE_Temporal_Correction.tar.gz` (Zenodo), with scripts `abi_seviri_temp_correct.py`, `read_viirs_remap.py`, `plot_viirs_tc.py` — [Dryad README](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)

**OCTANE software**

- OCTANE = Optical Flow Code for Tracking, Atmospheric motion vector, and Nowcasting Experiments; open source. Its first release "deals with deriving motions specifically within GOES-R imagery" and is "designed to ingest GOES-R imagery and output both pixel displacements and navigated speeds (in m/s)" — [GitHub JasonApke/OCTANE](https://github.com/JasonApke/OCTANE)

**CIRA OVERCAST project**

- OVERCAST = "Optical Variability Evaluation of Regional Cloud Asymmetries in Space and Time" — [overcast.cira.colostate.edu](https://overcast.cira.colostate.edu/overcast-project)
- Two stated uses of optical flow in OVERCAST: "In OVERCAST, optical flow retrieval is performed on geostationary imagers ... to A. adjust the locations of pixels between geostationary and low-earth-orbiting imagers to valid times of the global mosaic grid (so-called 'Temporal Correction'), and B. [extrapolate cloud products for nowcasts]" — [OVERCAST Optical Flow page](https://overcast.cira.colostate.edu/overcast-opticalflow)
- Framing of the retrieval: "Advanced schemes made possible by new computing hardware and decades of research by the computer vision community enable accurate 'dense' (every image pixel) retrievals of optical flow, which can be used for a myriad of novel downstream products. In satellite imagery, optical flow retrieval is used to quantify cloud and water-vapor drift motions that in turn can be either navigated to infer atmospheric winds (e.g. Atmospheric Motion Vectors) or be used to extrapolate pixel feature motions beyond when they are scanned" — [OVERCAST Optical Flow page](https://overcast.cira.colostate.edu/overcast-opticalflow)
- Web search reports the same page describes projecting cloud products forward "for simple nowcasts out to about three hours" — snippet-sourced; the fetched page text confirmed clause A verbatim but my retrieved excerpt truncated before the 3-hour figure.

**CIRA dense optical flow project (AMS 104th Annual Meeting, 2024)**

- "An Overview of the CIRA Dense Optical Flow Retrieval and Applications from Rapid Scan Geostationary Satellite Imagery Project" — [AMS 104th Annual, Paper 438507](https://ams.confex.com/ams/104ANNUAL/meetingapp.cgi/Paper/438507). Web search describes it as a NASA-funded three-year effort comparing variational and machine-learning optical flow methods using GOES-R ABI rapid-scan imagery, with applications including speed-and-direction composite products, cloud-top cooling and divergence products, and **"MesoAnywhere," which infers 30-second imagery from 5-minute data**. ⚠️ Snippet-sourced: the confex page returned only a JavaScript loading shell on fetch, so I could not verify the abstract body or the MesoAnywhere description against the primary source. The MesoAnywhere claim is the single most directly relevant operational item found and should be re-verified.

**Forecaster-facing demonstrations**

- OCTANE speed and direction products were demonstrated at the 2023 Hazardous Weather Testbed, where "intercomparisons with the GOES atmospheric motion vectors (AMVs) product were used to investigate the quality of OCTANE speed and direction data" — [AMS 104th, Paper 438519](https://ams.confex.com/ams/104ANNUAL/webprogram/Paper438519.html); re-demonstrated in the 2025 Satellite Proving Ground HWT — [HWT2025 GOES-R PG final report](https://www.goes-r.gov/users/docs/pg-activities/HWT2025_SE_GOESRPG_Final_RPT.pdf), and earlier in [HWT2023](https://www.goes-r.gov/users/docs/pg-activities/HWT2023_SE_GOESRPG_Final_RPT.pdf)
- A 2020 NOAA JPSS/GOES poster, "Dense Optical Flow Applications for Operational Users" (Apke), is reported to show CIRA using Farnebäck dense optical flow to produce interpolated GeoColor imagery approximating finer-time meso-sector scans, and to note that interpolation struggles in fast-moving deep convection — [poster URL](https://www.star.nesdis.noaa.gov/star/documents/meetings/2020JPSSGOES/Posters/B_23_Apke_GPGS_2020_Poster.pdf). ⚠️ Snippet-sourced: both this poster and the related 2020 NOAA STAR seminar PDF failed to fetch (DNS resolution failure for star.nesdis.noaa.gov from this host). Re-verify before citing the convection caveat to this source.

**Baseline formula used operationally and in papers**

- The simplest operational approach remains the time-weighted blend: "Temporally interpolating between frames of images can be computed with a weighted average of two frames, warped or not, to a defined intermediate time, t" — [Vandal & Nemani, NTRS PDF](https://ntrs.nasa.gov/api/citations/20210020625/downloads/Temporal_Interpolation_of_Geostationary_Satellite_Imagery_With_Optical_Flow.pdf)

### Inferences

- The 4.6–13.5% RMSE figure is **not** an interpolated-imagery accuracy number; it is a downstream product-agreement number for a motion-only correction applied to cloud-top height. It is the best available operational-grade quantitative claim in this space, but it should not be reported as "interpolation accuracy."
- Apke's tuning protocol (interpolated full-disk vs. real 1-min scans, over a "large comparison") implies CIRA holds the largest existing quantitative evaluation of GEO temporal interpolation quality — but the resulting error statistics appear to live inside the JTECH paper rather than in any publicly fetched abstract.
- The operational posture is telling: optical-flow temporal interpolation is used for *co-registration and nowcast extrapolation*, not shipped as interpolated imagery. That is consistent with practitioners not trusting synthesised frames enough to publish them as a product.

### Gaps

- **I found no EUMETSAT or NOAA/NESDIS documentation of an operational temporal-interpolation product.** Targeted searching for EUMETSAT rapid-scan temporal interpolation / gap filling returned only generic Landsat/MODIS gap-filling and GEE tutorials — nothing from EUMETSAT. I cannot confirm or deny that MTG/FCI or the Rapid Scan Service applies any interpolation. The EUMETSAT MTG/FCI user guides and Rapid Scan Service product documentation were not reached in this session.
- **Apke et al. 2022 JTECH numbers are unretrieved.** "Comparison of Optical Flow Derivation Techniques for Retrieving Tropospheric Winds from Satellite Image Sequences," Apke, Noh, Bedka, *J. Atmos. Oceanic Technol.* 39(12):2005–2021 — [AMS page](https://journals.ametsoc.org/view/journals/atot/39/12/JTECH-D-22-0057.1.xml) (403 on fetch); the NOAA repository proof PDF ([link](https://repository.library.noaa.gov/view/noaa/52488/noaa_52488_DS1.pdf)) extracted only as FlateDecode binary. I therefore cannot report which flow techniques were compared, the lidar collocation sample size, or any RMSE / vector-difference values. This is the paper that contains the independent-instrument validation numbers (see Q4) and must be opened manually.
- The MesoAnywhere 5-min → 30-s product: no primary-source confirmation obtained (see ⚠️ above). No accuracy claim found for it anywhere.
- No accuracy claim found for OVERCAST's nowcast extrapolation, nor for interpolated GeoColor.

---

## Q3. Does ANY published work model brightness-temperature *change* (cloud growth/decay) explicitly, as opposed to pure motion/advection, in a learned interpolator for geostationary IR?

### Takeaway

**No.** After exhaustive searching I found no published work that models brightness-temperature tendency — cloud growth or decay — as an explicit, separately-parameterised physical term inside a learned interpolator for geostationary IR. Two works come close and should be cited as the nearest prior art: Vandal & Nemani's *visibility maps*, which are a learned soft blending weight explicitly motivated by convective intensity change, and WR-Net's *multi-temporal fusion + refine* stage, which is explicitly described as correcting intensity values that linear/warp cannot express. Both are learned residual/blending corrections, not growth-decay models, and neither is evaluated on convective intensification specifically. Every work I found that genuinely models intensity evolution (diffusion, 3D U-Net, ConvLSTM, DaYu) is doing *future-frame extrapolation*, not interpolation between two bracketing observations.

### Cited Findings

**Closest prior art #1 — Vandal & Nemani's visibility maps (explicitly motivated by convective BT change)**

- The problem is stated precisely in the paper: "atmospheric dynamics cause physical characteristics to change over time. One example is convection such that warm/cold air vertically and rapidly mixes in the atmosphere causing severe weather events. In the context of interpolating, dynamics between I_0 and I_1 cause cloud temperature to rapidly decrease, leading to a drastic change brightness intensity and breaking assumptions of optical flow" — [arXiv-vanity §4.1](https://www.arxiv-vanity.com/papers/1907.12013/)
- The mechanism: "However, visibility maps, V_{0→t}, V_{1→t} ∈ (0,1)^{H×W}, weight brightness importance to account for both occlusion and intensity changes" — [arXiv-vanity §4.1](https://www.arxiv-vanity.com/papers/1907.12013/)
- Qualitative claim on a convective case: "we show that cloud top brightness can be interpolated from 10 to 1-minute during a convective event." Case = 1-minute mesoscale (M1) data, 23 May 2019, 02:00–03:00 UTC, −95° longitude / 37° latitude, "a convective storm is occuring and moving east," downsampled to 10 minutes and interpolated back to 1 minute; figures show predictions I_t, flows F_{0→t}, and visibility maps V_{0→t} — [arXiv-vanity §5.3](https://www.arxiv-vanity.com/papers/1907.12013/)
- Conclusion claim: "Interpolation well captured temporal variability of cloud top brightness during a severe convective event" — [arXiv-vanity §6](https://www.arxiv-vanity.com/papers/1907.12013/)
- Also stated in the journal/NTRS version: "Between frames, these processes, such as convection, break optical flow's consistency assumption making unsupervised learning a challenge" — [NTRS PDF](https://ntrs.nasa.gov/api/citations/20210020625/downloads/Temporal_Interpolation_of_Geostationary_Satellite_Imagery_With_Optical_Flow.pdf)

**Closest prior art #2 — WR-Net's intensity refinement (explicitly non-advective)**

- Stated motivation: "The warp based on optical flow is not an optimal value because I_i or I_f are generated by linear interpolation of I_t or I_{t+1}. Therefore, we need to refine the pixel intensity values that cannot be expressed by linear interpolation. Therefore, we refine the intensity value of I_i or I_f using the information of I_t and I_{t+1}" — [arXiv:2303.04405 §Multi Temporal Fusion Network](https://arxiv.org/html/2303.04405)
- Mechanism: a non-local-neural-network-based multi-temporal fusion layer where "the features with high correlation between I_t and I_{t+1} are weighted and multiplied by I_i. Through this process, I_i can be modeled for correlation between I_t and I_{t+1}"; the fused feature then enters a U-Net refine network "to refine the intensity value" — [arXiv:2303.04405 §Method](https://arxiv.org/html/2303.04405)
- Empirical value of the intensity-refinement stage, isolatable from Table 1: on IR 10.5 µm, going from WR-Net (warp only) to WR-Net (full) adds **+2.31 dB PSNR and +0.030 SSIM**; on the WV channel, +2.16 dB and +0.044 SSIM — computed from [arXiv:2303.04405 Table 1](https://arxiv.org/html/2303.04405)
- The authors also report that off-the-shelf learned flow fails here and that SuperSloMo-type methods are brightness-sensitive: "We solved the problem that PWC-Net or FlowNet did not work in weather observation satellites through TV-L1 algorithm," and the SuperSloMo-series method "is inefficient in the weather observation geostationary satellite" / can fail to extract optical flow properly on unseen samples and is sensitive to brightness changes — [arXiv:2303.04405](https://arxiv.org/pdf/2303.04405)

**Explicitly motion-only (no growth/decay) — the operational line**

- Apke et al.'s Temporal Correction is pure warp with occlusion reasoning: "an advanced dense (every image pixel) optical flow retrieval technique coupled with a simple, occlusion reasoning warping method." Nothing in the abstract or README describes a brightness-tendency term — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)

**Works that DO model BT evolution — but are extrapolation, not interpolation**

- "Deterministic nowcasting of geostationary satellite infrared brightness temperature using 3D U-Net diffusion model," *Scientific Reports*, 2025, DOI [10.1038/s41598-025-34207-9](https://www.nature.com/articles/s41598-025-34207-9). Denoising diffusion probabilistic model with a 3D U-Net backbone; ingests 6 h of SEVIRI 10.8 µm history and produces 6 h of nowcasts at 15-min resolution. This is future-frame prediction (lead times 15 min → 6 h), not intermediate-frame synthesis.
- The same paper names the gap directly: existing methods "struggle with complex cloud growth/decay and lead-time limitations" — [Scientific Reports, Introduction](https://www.nature.com/articles/s41598-025-34207-9)
- And articulates exactly why advection alone fails: its "Farneback configuration advects textures without applying temporal smooth[ing]," and RAPSD analysis shows the diffusion model avoids "the texture-only limitations of Optical Flow" — [Scientific Reports, Results / Abstract](https://www.nature.com/articles/s41598-025-34207-9)
- "DaYu: Data-Driven Model for Geostationary Satellite Observed Cloud Images Forecasting" — Himawari Level-1, "selecting data at 30-minute intervals to train the model," eight infrared brightness-temperature channels; forecasting, not interpolation — [arXiv:2411.10144](https://arxiv.org/pdf/2411.10144)
- Life-cycle evidence motivating the need: Esmaili et al. (2016, *JGR Atmospheres*) found that "the horizontal extent and brightness temperature of cloud clusters on average show growth, maturity, and decay life cycle stages" — [JGR](https://agupubs.onlinelibrary.wiley.com/doi/10.1002/2016JD025653)

### Inferences

- The visibility-map formulation is fundamentally a **convex blend of two warped observations** weighted by learned per-pixel visibilities in (0,1). Such a formulation cannot synthesise a brightness temperature colder than both bracketing frames. A convectively intensifying cloud top whose true minimum BT between two 15-min scans is colder than either endpoint is therefore **structurally unreachable** by Vandal-style interpolation — regardless of how well the network is trained. This is a structural, not a training, limitation, and I found no paper that states it. It is the clearest open research gap in this literature.
- WR-Net's refine network, by producing a residual on top of the warped frame rather than a blend weight, is *not* subject to that bound — making it the strongest existing architectural precedent for a growth/decay-capable interpolator. But the authors frame it only as "refining intensity values," never as modelling cloud growth, and report no convection-stratified evaluation. The +2.31 dB IR gain from the refine stage is the only quantitative evidence I found for the value of non-advective intensity modelling in GEO interpolation.
- An explicit BT-tendency term in a learned GEO IR interpolator appears genuinely novel as of October 2026. I would characterise the literature position as: the problem is repeatedly *named* (Vandal 2019/2021; Scientific Reports 2025; WR-Net 2023; even a GitHub README), but never *solved* or even directly *targeted*.

### Gaps

- I could not fully rule out an obscure paper doing this. Searches that returned nothing on-point included: satellite frame interpolation with cloud growth/decay; brightness temperature change not just advection; FY-4 temporal interpolation; Himawari temporal super-resolution; TGRS/Remote Sensing 2024 video frame interpolation for meteorological satellites. Forward-citation sweeps of Vandal & Nemani (TNNLS) via the Semantic Scholar API returned mostly nowcasting and generic VFI survey papers (e.g. Zhu, Jiang & Gao, "Enhancing video smoothness and clarity: A unified survey of frame interpolation, super-resolution, and space-time super-resolution," *Displays*, 2026, DOI [10.1016/j.displa.2026.103473](https://doi.org/10.1016/j.displa.2026.103473)), not a growth/decay interpolator. The S2 search endpoint rate-limited (HTTP 429) partway through, so the forward-citation sweep is partial — a full Google Scholar forward-citation pass on both Vandal and WR-Net is still worth doing.
- I could not verify whether the WR-Net refine network's gains come disproportionately from convective pixels, because the paper reports only domain-aggregate PSNR/SSIM with no stratification.

---

## Q4. What validation protocols are used? Does anyone validate interpolated frames against an independent instrument?

### Takeaway

Interpolation papers validate almost exclusively with pixel metrics (RMSE, PSNR, SSIM) against withheld high-cadence frames from the *same* instrument. The only independent-instrument validation in this space comes from the CIRA/Apke line, and it validates the *flow field* (against airborne wind-profiling lidar, and against operational GOES AMVs) or the *downstream product* (cloud-top height from a second, independently-scanning imager) — not the synthesised frames themselves. I found **no** study validating interpolated GEO IR frames against lightning (GLM), radar, or derived winds.

### Cited Findings

**Protocol A — self-supervised downsample/reconstruct against withheld rapid-scan frames (the field standard)**

- Vandal & Nemani: GOES-16 ABI M1 1-min imagery; training inputs 10 min apart with a random intermediate label frame; test on randomly selected 2019 examples; metrics RMSE, PSNR, SSIM; additional ablations on time position t ∈ [0,1] and on gap width 5→45 min — [arXiv-vanity §5.1–5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Convective case study protocol: real 1-min M1 data "down-sampled to 10-minutes interpolated back to a 1-minute time-series," with the withheld 1-min frames as truth — [arXiv-vanity §5.3](https://www.arxiv-vanity.com/papers/1907.12013/)
- WR-Net: GK2A 4-min sequences, interpolate the 2-min midpoint, evaluate PSNR and SSIM against the real 2-min frame, per channel, with linear and SSM-T as baselines — [arXiv:2303.04405 §Experiments](https://arxiv.org/html/2303.04405)
- Apke et al.'s flow tuning uses the same idea at scale: "a large comparison between temporally interpolated full-disk geostationary satellite imagery to corresponding fine-temporal resolution 1-min scans" — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80)
- Unrefereed projects add FSIM and MSE to the metric set and use the same held-out-middle-frame design (GOES-19 chosen specifically "since that source has real middle frames for checking results") — [seamless-sat-frames](https://github.com/SomyadipJana/seamless-sat-frames)

**Protocol B — independent instrument, validating the FLOW (not the frames)**

- Apke, Noh & Bedka, "Comparison of Optical Flow Derivation Techniques for Retrieving Tropospheric Winds from Satellite Image Sequences," *J. Atmos. Oceanic Technol.* 39(12):2005–2021, 2022: "proposes a way to quantitatively compare algorithms that derive atmospheric motion vectors (AMVs) from cloud and water-vapor drift" using "airborne wind-profiling lidar data collected in tandem with 1-min refresh-rate geostationary satellite imagery" — [AMS](https://journals.ametsoc.org/view/journals/atot/39/12/JTECH-D-22-0057.1.xml); supplementary data at [Dryad 10.5061/dryad.05qfttf67](https://datadryad.org/dataset/doi:10.5061/dryad.05qfttf67)
- Forecaster/operational intercomparison: at HWT 2023, "intercomparisons with the GOES atmospheric motion vectors (AMVs) product were used to investigate the quality of OCTANE speed and direction data" — [AMS 104th, Paper 438519](https://ams.confex.com/ams/104ANNUAL/webprogram/Paper438519.html)

**Protocol C — independent instrument, validating the DOWNSTREAM PRODUCT**

- Apke et al. (JTECH 2025): six case studies measuring whether cloud-top heights retrieved from *different* imagers (GOES-R ABI, Meteosat-10 SEVIRI, SNPP VIIRS) agree better after temporal correction, with parallax correction and remapping to a common rectilinear grid; result ~4.6–13.5% RMSE reduction — [Dryad abstract](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80). This is the closest thing in the literature to cross-instrument validation of a temporal-interpolation operation.
- CIRA OVERCAST maintains a dedicated validation workstream — [OVERCAST Validation page](https://overcast.cira.colostate.edu/overcast-validation) (page fetched; my retrieved excerpt captured only the site navigation, so I cannot report which reference datasets it uses).

**Protocol D — nowcasting-style meteorological metrics (used in extrapolation work, transferable to interpolation)**

- The Scientific Reports 2025 SEVIRI study uses a notably richer metric suite than any interpolation paper: centred RMSE (CRMSE) in kelvin; spatial correlation; SSIM; CRPS; **CSI thresholded on cold cloud (Tb < 275 K)**; and Radially Averaged Power Spectral Density (RAPSD) to check scale-dependent variance retention; with 95% confidence intervals from 1000 bootstrap samples. Splits are strictly time-ordered: train/validate 2017–2021 (80/20, time-ordered, "no sequence is permitted to cross between splits, ensuring that identical timestamps never appear in both training and validation sets"), independent test July–September 2022 — [Scientific Reports](https://www.nature.com/articles/s41598-025-34207-9)

**On GLM/radar validation — what exists, and what does not**

- I found no study validating interpolated imagery against GLM. The adjacent GLM-validation literature: GLM's own calibration is "determined (primarily) by comparisons to a variety of external (independent) data sources of comparable or higher accuracy in locations for which we have overlapping regions of coverage" — [GOES-R GLM, Goodman et al.](https://www.sciencedirect.com/science/article/abs/pii/S0169809513000434)
- A 2026 *Earth and Space Science* paper identifies the first GLM flash of a developing storm as a convective-initiation marker, reaching 30–45% probability of detection at 5–15% false alarm ratio against manually categorised candidates — [AGU ESS, DOI 10.1029/2026EA005195](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2026EA005195)
- LightningCast (deep learning, GOES ABI → GLM) uses GLM as its training target with held-out validation/test sets for independent assessment — ["A Deep-Learning Model for Satellite-Based Lightning..." *Weather and Forecasting*](https://journals.ametsoc.org/view/journals/wefo/37/7/WAF-D-22-0019.1.pdf)

### Inferences

- There is a clean, unclaimed methodological contribution available here: validating synthesised intermediate GEO IR frames against an instrument with genuinely independent sampling — GLM (continuous 500 fps staring, so it observes exactly the interval the interpolator is inventing), or NEXRAD/MRMS. GLM is especially well-suited because it is temporally dense where ABI is sparse, which means it can in principle discriminate a motion-only interpolator from one that captures intensification.
- The interpolation literature's reliance on PSNR/SSIM is a known weakness in a meteorological context: both metrics reward blur-minimisation and neither is sensitive to whether the coldest cloud-top pixels are right. The Scientific Reports 2025 metric suite (CSI on Tb<275 K, RAPSD) is the obvious transplant.
- Because the standard protocol downsamples real 1-min mesoscale data and reconstructs it, reported accuracies are measured on gaps (4–10 min) much shorter than the operational full-disk gap (15 min for GOES full disk, INSAT-3D/3DR) — and Vandal's own 5→45 min sensitivity curve shows degradation with gap width. Reported numbers are therefore optimistic relative to the operational use case.

### Gaps

- The actual lidar-validation numbers from Apke, Noh & Bedka (2022) are unretrieved (PDF extraction failure, see Q2 Gaps). I cannot state which flow technique won, by how much, or against how many lidar profiles.
- I could not determine what reference data CIRA OVERCAST's validation workstream uses.
- No published study found that validates interpolated frames against lightning, radar, or derived motion winds. I am reporting this as an absence of evidence after targeted searching, not as proven non-existence.

---

## Q5. What cadences are targeted, and what are the reported gains?

### Takeaway

Published targets cluster at 10→1 min and 15→1 min (GOES-16 ABI, Vandal & Nemani) and 4→2 min (GK2A, WR-Net), with an unverified CIRA claim of 5 min→30 s ("MesoAnywhere"). The only cadence with a published multi-method gain table is 4→2 min on GK2A. Nobody appears to have published on the cadences most relevant to current operational full-disk products (15→7.5 min, 30→15 min).

### Cited Findings

| Cadence | Platform | Source | Reported gain |
|---|---|---|---|
| 15 min → 1 min | GOES-16 ABI full disk (16 bands) | [arXiv:1907.12013](https://arxiv.org/abs/1907.12013) | Qualitative: "gap between linear and SSM models is pronounced"; no numeric table retrieved |
| 15 min → 1 min | GOES-16 ABI, up to 8 multispectral bands | [NTRS 20190033878](https://ntrs.nasa.gov/citations/20190033878) | Claimed to "vastly outperform the linear interpolation baseline" (no numbers in retrieved metadata) |
| 10 min → 1 min | GOES-16 ABI M1, inputs 10 min apart | [arXiv-vanity §5.1, §5.3](https://www.arxiv-vanity.com/papers/1907.12013/) | Convective case: "cloud top brightness can be interpolated from 10 to 1-minute during a convective event" |
| 4 min → 2 min | GK2A AMI, IR 10.5 / SW / WV | [arXiv:2303.04405 Table 1](https://arxiv.org/html/2303.04405) | IR: linear 38.667 dB / 0.745 → SSM-T 43.285 / 0.831 → WR-Net 46.527 / 0.934 (i.e. **+7.86 dB over linear, +3.24 dB over SSM-T**) |
| 5 min → 30 s ("MesoAnywhere") | GOES-R ABI | [AMS 104th, Paper 438507](https://ams.confex.com/ams/104ANNUAL/meetingapp.cgi/Paper/438507) | ⚠️ Snippet-sourced, abstract body not verified; no accuracy claim found |
| GEO/LEO scan-time offset → common composite valid time | ABI + SEVIRI + VIIRS | [Dryad 10.5061/dryad.fbg79cp80](https://datadryad.org/dataset/doi:10.5061/dryad.fbg79cp80) | ~4.6–13.5% reduction in cloud-top-height RMSE across 6 cases (conflicting 7–16% figure reported for a conference version) |
| 15 min lead (nowcast, for comparison) | SEVIRI 10.8 µm, 3 km | [Scientific Reports 2025](https://www.nature.com/articles/s41598-025-34207-9) | CRMSE at 15 min: diffusion ~2.5 K, 3D U-Net ~6 K, ConvLSTM ~5.5 K, optical flow ~8 K. At 1 h: ~8 / 9 / 11 / 15.5 K |

- Gap-width sensitivity (the key scaling result): tested from 5 to 45 minutes, where "A 45-minute gap contains 9x more displacement than a 5-minute gap making the optical flow problem more difficult." Over the first 15 minutes all SSM variants performed similarly and better than linear; beyond that, SSM-TMS and SSM-G overtook SSM-T — [arXiv-vanity §5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Error-vs-position behaviour: error is largest at the midpoint, "Generally interpolation will have the largest error where the distance to frames is maximum (ie. directly between the input frames)" — [arXiv-vanity §5.2](https://www.arxiv-vanity.com/papers/1907.12013/)
- Why the cadence problem exists at all, per WR-Net: "when we use multiple satellites, the temporal resolution needs to be set to the past geostationary (GEO) satellite resolution at intervals of 10-15 min, although we have a higher resolution dataset with 1-2 min intervals" — i.e. the published motivation is multi-decade climate-record harmonisation, not nowcasting — [arXiv:2303.04405](https://arxiv.org/html/2303.04405)
- Available native cadences for context: GOES-R ABI full disk every 15 min (at the time of the Vandal paper), CONUS every 5 min, mesoscale 1000 km × 1000 km sub-region "at an optimal 30 seconds" — [arXiv-vanity §2](https://www.arxiv-vanity.com/papers/1907.12013/). Himawari AHI: 16 bands, up to 2 km, 10-min full disk — per web search. FY-4A: full disk improved 30 → 15 min, China/East Asia every 5 min. INSAT-3D + INSAT-3DR combined: every 15 min — [ISRO](https://www.isro.gov.in/insat-3dr-augments-insat-3d-improved-weather-monitoring-and-prediction).

### Inferences

- **The 15→7.5 min and 30→15 min cadences named in the research question are unaddressed in the published literature.** All published GEO interpolation work either targets very fine output (1 min, 30 s) from short inputs, or operates on sub-5-minute gaps. The 2× upsampling of a 15-min full-disk product — the natural INSAT-3D/3DR and legacy-SEVIRI case — has no published baseline.
- WR-Net's PSNR values (38–58 dB) are much higher than typical natural-video VFI numbers, which reflects a 2-minute gap on single-channel, mostly-smooth GEO fields. These numbers are **not** comparable across cadences or platforms and should never be quoted as a target for a 15-min-gap system.
- Combining Vandal's midpoint-is-worst finding with the gap-width degradation curve: for a 15→7.5 min system, the single evaluated time position *is* the worst-case midpoint at the largest practical displacement. That is the hardest point on both curves simultaneously.

### Gaps

- No numeric gains retrieved for the 15→1 min and 10→1 min ABI cases (table extraction failure, see Q1 Gaps).
- No accuracy figure found for MesoAnywhere (5 min → 30 s).
- No published work found at 15→7.5 min or 30→15 min on any geostationary platform.

---

## Q6. Are there published negative results about the limits of frame interpolation on convective scenes?

### Takeaway

There is **no dedicated negative-results paper** on convective frame interpolation. What exists is a consistent pattern of in-paper caveats and one retracted result: (a) every author who touches the problem states that convective brightness change breaks the optical-flow brightness-constancy assumption; (b) WR-Net reports that off-the-shelf learned flow networks (PWC-Net, FlowNet) simply do not work on GEO imagery; (c) the GK2A no-flow alternative (MISO-VFI) was withdrawn by its own authors; (d) quantified nowcasting evidence shows pure advection is by far the worst performer precisely on cold-cloud skill.

### Cited Findings

**Stated limitation: convection breaks brightness constancy**

- "In the context of interpolating, dynamics between I_0 and I_1 cause cloud temperature to rapidly decrease, leading to a drastic change brightness intensity and breaking assumptions of optical flow" — [Vandal & Nemani, arXiv-vanity §4.1](https://www.arxiv-vanity.com/papers/1907.12013/)
- "Between frames, these processes, such as convection, break optical flow's consistency assumption making unsupervised learning a challenge" — [Vandal & Nemani, NTRS PDF](https://ntrs.nasa.gov/api/citations/20210020625/downloads/Temporal_Interpolation_of_Geostationary_Satellite_Imagery_With_Optical_Flow.pdf)
- "such methods struggle with complex cloud growth/decay and lead-time limitations. Convective evolution's inherently chaotic, multiscale nature makes accurate short-term prediction very challenging" — [Scientific Reports 2025, Introduction](https://www.nature.com/articles/s41598-025-34207-9)
- From an unrefereed but well-stated source: classical flow struggles because "cloud motion is non-rigid — clouds swirl, merge, split, and dissipate rather than moving like solid objects" — [seamless-sat-frames README](https://github.com/SomyadipJana/seamless-sat-frames)

**Negative result on transferring learned flow to GEO**

- "The deep-learning-based model is trained on the human-centric view of the RGB channel and does not work on geostationary satellites, which is gray-scale one-channel imagery" — [arXiv:2303.04405 abstract](https://arxiv.org/abs/2303.04405)
- "We solved the problem that PWC-Net or FlowNet did not work in weather observation satellites through TV-L1 algorithm"; the SuperSloMo-series method "is inefficient in the weather observation geostationary satellite," can fail to extract optical flow properly on unseen samples, and is sensitive to brightness changes — [arXiv:2303.04405](https://arxiv.org/pdf/2303.04405)
- Corroborating empirical point: WR-Net's *warp-only* classical TV-L1 variant beat the fully-learned SSM-T on all three GK2A channels (IR 44.213 vs 43.285 dB; SW 48.237 vs 45.935; WV 56.191 vs 51.842) — [arXiv:2303.04405 Table 1](https://arxiv.org/html/2303.04405)

**A withdrawn GK2A result**

- MISO-VFI (multi-in-single-out VFI without optical flow, evaluated on GK2A) was withdrawn by its author: "This paper has been withdrawn by Jaemin Lee," v3, 5 Dec 2023 — [arXiv:2311.11602](https://arxiv.org/abs/2311.11602). The reason is not stated on the abstract page.

**Quantified evidence that pure advection fails worst on cold cloud (extrapolation setting)**

- CSI for Tb < 275 K at the shortest (15-min) lead: diffusion ~0.88, ConvLSTM ~0.84, 3D U-Net ~0.78, **optical flow ~0.73**; optical flow "deteriorates most rapidly" thereafter — [Scientific Reports 2025, Results](https://www.nature.com/articles/s41598-025-34207-9)
- SSIM: optical flow "degrades the most, dropping below 0.58 within the first hour and remaining low thereafter," vs ~0.84 for diffusion at 15 min — [Scientific Reports 2025, Results](https://www.nature.com/articles/s41598-025-34207-9)
- Spatial correlation: optical flow "falls below 0.5 after ~180 min" and below 0.4 at 360 min, vs 0.75 for diffusion — [Scientific Reports 2025, Results](https://www.nature.com/articles/s41598-025-34207-9)
- Diagnosis given: the Farnebäck configuration "advects textures without applying temporal smooth[ing]," and the diffusion model's advantage is framed as "avoiding the texture-only limitations of Optical Flow" — [Scientific Reports 2025](https://www.nature.com/articles/s41598-025-34207-9)

**Operational caveat**

- A 2020 NOAA/CIRA poster reportedly notes that interpolation struggles in fast-moving deep convection — [poster URL](https://www.star.nesdis.noaa.gov/star/documents/meetings/2020JPSSGOES/Posters/B_23_Apke_GPGS_2020_Poster.pdf). ⚠️ Snippet-sourced; the PDF failed to fetch (DNS failure for star.nesdis.noaa.gov). Re-verify.

### Inferences

- The strongest *quantitative* negative evidence available is indirect: it comes from the extrapolation literature (optical flow worst on CSI for cold cloud) rather than from interpolation studies. An interpolation paper that stratified error by cloud-top cooling rate — e.g. reporting RMSE conditional on |dTb/dt| — would be the first direct negative/positive result of its kind, and no such stratification exists in any paper I found.
- WR-Net's caveats and MISO-VFI's withdrawal together suggest the GK2A interpolation line did not consolidate into a durable result after 2023. Combined with the absence of any 2024–2026 peer-reviewed GEO interpolation paper found in this sweep, the subfield appears to have stalled while attention moved to nowcasting (diffusion, DaYu, foundation-model-style forecasters).
- Nobody has published a failure characterisation, so the operational community's apparent reluctance to ship interpolated imagery (Q2) rests on undocumented experience rather than on a citable study. That is itself a finding worth stating in a report.

### Gaps

- No dedicated negative-results study found. Searches for explicit failure analyses on convective scenes returned only the in-paper caveats above.
- The reason for the MISO-VFI withdrawal is not stated on arXiv and I could not determine it.
- No paper found that reports interpolation error stratified by convective activity, cloud-top cooling rate, lightning rate, or any convective proxy. Every retrieved result is domain-aggregate.
- The 2020 NOAA/CIRA poster claim about deep-convection failure remains unverified at the primary source.
