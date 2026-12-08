# Modern General-Purpose VFI Architectures (2024 – Oct 2026): Occlusion Handling and Blending Mechanisms

> Scope note: research conducted 11 Oct 2026. Primary-source verification was done where the number mattered (paper tables, and in several cases the authors' released code, which is the ground truth for the synthesis equation). Where a figure could only be found in a survey or secondary table, that is stated explicitly.

---

## Q1. What are the strongest VFI architectures as of late 2026? (transformer, flow, diffusion/flow-matching, 2026 entrants) with benchmark numbers and parameter counts

### Takeaway
Nothing has "superseded" RIFE/IFNet architecturally — the entire high-PSNR branch of the field in late 2026 is still **RIFE's IFNet pipeline with a stronger feature encoder bolted on top** (EMA-VFI = transformer encoder + RIFE-style flow/mask head; VFIMamba, LC-Mamba, MGMVFI = Mamba/SSM encoder + the *same* head). The genuine architectural change since 2024 is on the **perceptual/generative** branch (PerVFI, EDEN, TLB-VFI, SPEED), which trades ~1–3 dB PSNR for much better LPIPS/DISTS, and on **multi-hypothesis flow** (2026). PSNR on Vimeo90K has been saturated at ~36.6 dB since EMA-VFI (CVPR 2023); VFIMamba matched it exactly at the same 36.64 dB in 2024, and 2026 Mamba work gains only hundredths of a dB.

### Cited Findings

**Primary-source benchmark table (VFIMamba, NeurIPS 2024 — PSNR/SSIM, Vimeo90K-triplet trained):** — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)

| Method | Vimeo90K | UCF101 | SNU-FILM hard | SNU-FILM extreme | FLOPs (T) |
|---|---|---|---|---|---|
| RIFE (ECCV'22) | 35.61 / 0.9779 | 35.28 | 30.36 | 25.27 | 0.20 |
| IFRNet-L (CVPR'22) | 36.20 / 0.9810 | 35.42 | 30.63 | 25.26 | 0.79 |
| EMA-VFI-S (CVPR'23) | 36.07 / 0.9797 | 35.34 | 30.69 | 25.47 | 0.20 |
| **EMA-VFI (CVPR'23)** | **36.64 / 0.9819** | 35.48 | 30.94 | 25.69 | 0.91 |
| AMT-G (CVPR'23) | 36.53 / 0.9817 | 35.41 | 30.78 | 25.43 | 2.07 |
| SGM-VFI (CVPR'24) | 35.81 / 0.9793 | 35.34 | 30.81 | 25.59 | 1.78 |
| VFIMamba-S (NeurIPS'24) | 36.12 / 0.9802 | 35.36 | 30.80 | 25.59 | 0.24 |
| **VFIMamba (NeurIPS'24)** | **36.64 / 0.9819** | 35.45 | 30.99 | 25.79 | 0.94 |

- **X-TEST (4K large motion), primary source, VFIMamba ablation table:** VFIMamba-S reaches 32.84 dB (X-TEST-2K) / 31.73 dB (X-TEST-4K) with curriculum learning, vs 30.82 / 29.87 without it; RIFE 31.10 / 30.13 and EMA-VFI-S 30.91 / 29.91. Full Attention goes **OOM** on X-TEST at both 2K and 4K in the same ablation. — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)
- **Curriculum learning is a large, cheap OOD win:** the same table shows the gain is almost entirely on X-TEST (+2.0 / +1.9 dB for VFIMamba-S) with *zero* change on Vimeo90K (36.13 → 36.12). This is the single clearest evidence in the literature that Vimeo90K PSNR is uninformative about high-resolution / large-motion generalization. — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)
- **AceVFI survey's own comparison table (Table III in the paper; PSNR / LPIPS):** — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

| Method | Vimeo-90K | Xiph-4K | Xiph-2K | SNU-FILM (Extreme) |
|---|---|---|---|---|
| SepConv (ICCV'17) | 33.790 / 0.027 | 32.060 / 0.169 | 34.770 / 0.067 | 24.653 / 0.183 |
| SoftSplat (CVPR'20) | 36.100 / 0.021 | 33.600 / 0.234 | 36.620 / 0.107 | 25.436 / 0.119 |
| XVFI (ICCV'21) | 35.070 / 0.023 | 32.450 / 0.184 | 35.170 / 0.084 | 24.677 / 0.139 |
| RIFE (ECCV'22) | **34.160** / 0.020 | 33.760 / 0.207 | 36.190 / 0.092 | 24.840 / 0.139 |
| IFRNet (CVPR'22) | 36.200 / 0.019 | 33.970 / 0.136 | 36.570 / 0.068 | 25.270 / 0.116 |
| FILM (ECCV'22) | 35.710 / **0.013** | 33.830 / 0.184 | 36.530 / 0.091 | 25.170 / 0.106 |
| AMT (CVPR'23) | 35.790 / 0.021 | **34.653** / 0.199 | 36.415 / 0.089 | 25.430 / 0.112 |
| UPR-Net (CVPR'23) | **36.420** / 0.020 | 33.647 / 0.230 | **36.749** / 0.103 | 25.630 / 0.112 |
| SGM-VFI (CVPR'24) | 35.810 / 0.023 | 33.260 / 0.221 | 36.060 / 0.101 | 25.380 / 0.118 |
| VFIFormer (CVPR'22) | 36.380 / 0.021 | 33.370 / 0.227 | 36.550 / 0.107 | 25.430 / 0.119 |
| EMA-VFI (CVPR'23) | **36.340** / 0.026 | 33.260 / 0.219 | 36.540 / 0.097 | **25.690** / 0.114 |
| VFIMamba (NeurIPS'24) | 36.090 / 0.021 | 34.260 / 0.218 | 36.710 / 0.101 | 25.590 / **0.059** |
| LC-Mamba (CVPR'25) | 36.190 / 0.022 | 34.260 / 0.214 | 36.670 / 0.100 | 25.330 / 0.060 |

- **CONFLICT — do not trust the survey's Vimeo90K column:** the survey lists RIFE at **34.160 dB** and EMA-VFI at **36.340 dB** on Vimeo90K, whereas RIFE's own paper and VFIMamba's independent reproduction both give RIFE **35.61 dB** and EMA-VFI **36.64 dB**. The survey table is internally inconsistent with the primary papers by 1.45 dB for RIFE and 0.3 dB for EMA-VFI. — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3) vs [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)
- **Diffusion-branch PSNR/LPIPS on DAVIS (survey Table IV):** MCVD 18.946/0.247; LDMVFI (AAAI'24) 19.98/0.276; **PerVFI (CVPR'24) 25.073/0.091**; **LBBDM (ACMMM'24) 26.391/0.092**; TRF (ECCV'24) 14.132/0.484; VIDIM (CVPR'24) 19.62/0.258; **TLB-VFI (ICCV'25) 26.27/0.086**; GI (ICLR'25) 14.850/0.246; ViBiDSampler (ICLR'25) 14.811/0.448; FCVG (CVPR'25) 16.162/0.247. The survey characterises this as "sharper, more perceptually plausible in-between frames at the cost of slightly reduced pixel-wise fidelity." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **2026 entrant 1 — MGMVFI (Motion-Guided Mamba, SNU, arXiv 2608.22861, Aug 2026).** Replaces Mamba's fixed raster scan with **Motion-Guided Serialization**: optical flow defines a motion-adaptive 1D token order so SSM state updates follow trajectories. On Xiph 2K / 4K (PSNR): SGM-VFI 36.57 / 34.23 (20.8 M params, 1168.9 ms); EDEN 33.36 / 26.84 (157.8 M, 1304.4 ms); VFIMamba 37.13 / 34.62 (66.1 M, 414.7 ms); LC-Mamba(B) 36.90 / 34.26 (16.2 M, 785.6 ms); **MGMVFI 37.15 / 34.65 (78.4 M, 427.5 ms)** — runtimes at 2048×1024 on an RTX A6000. Its ablation reports 36.67 dB on Vimeo-90K and 31.04 dB on SNU-FILM Hard for the final MGS config. The paper's own claim on SNU-FILM Extreme is beating VFIMamba "by 0.07 dB". — [MGMVFI, arXiv 2608.22861](https://arxiv.org/html/2608.22861v1)
- **2026 entrant 2 — Multiple Hypothesis Flow Estimation (arXiv 2608.07120, Aug 2026).** Keeps **top-K candidate correspondences** per location and selects one via a "reliability-guided router"; each hypothesis is initialised from a coarse matching anchor and refined by anchor-centred local attention. Reports best LPIPS/DISTS on SNU-FILM, Xiph and its own MA-HD benchmark. Ablation shows K=3 is the sweet spot (Xiph LPIPS 11.70 at K=1 → 7.72 at K=3 → 8.26 at K=5). — [arXiv 2608.07120](https://arxiv.org/abs/2608.07120)
- **2026 entrant 3 — SPEED (one-step pixel diffusion, arXiv 2607.15585).** One-step, *pixel-space* (not latent) diffusion; "Noise-Update-Only Attention" cuts compute ~50%. Claims SOTA: "On SNU-FILM, SPEED reduces LPIPS by 8.8% while delivering 63.3% faster inference and 10.6% lower memory usage. On challenging 4K benchmarks, it further surpasses prior methods by up to 51.5% in LPIPS." — [SPEED, arXiv 2607.15585](https://arxiv.org/abs/2607.15585)
- **2026 entrant 4 — FC-VFI (arXiv 2603.04899).** Pre-trained video-diffusion-based, 4× and 8× interpolation at 2560×1440, with "semantic matching lines" for structure-aware motion guidance and a temporal difference loss. — [FC-VFI, arXiv 2603.04899](https://arxiv.org/abs/2603.04899)
- **2025 entrants worth noting:** **BiM-VFI (CVPR 2025)** introduces a Bidirectional Motion field to fix "time-to-location ambiguity" under non-uniform (accelerating/decelerating/direction-changing) motion, claiming 26% and 45% improvements over prior SOTA on its reported metrics — [BiM-VFI, arXiv 2412.11365](https://arxiv.org/abs/2412.11365). **EDEN (CVPR 2025)** is a diffusion-transformer with a learned tokenizer for the *intermediate* frame latent plus start-end frame difference embedding — [EDEN, arXiv 2503.15831](https://arxiv.org/abs/2503.15831).
- **Survey scale/venue:** AceVFI covers >250 papers, accepted to IEEE TCSVT (2026), from Kye, Roh, Ko, Eom, Oh (Chung-Ang Univ.); taxonomy splits Center-Time (CTFI) vs Arbitrary-Time (ATFI) and families: kernel, flow, hybrid, phase, GAN, Transformer, Mamba, diffusion. Companion list: [CMLab-Korea/Awesome-Video-Frame-Interpolation](https://github.com/CMLab-Korea/Awesome-Video-Frame-Interpolation). — [AceVFI, arXiv 2506.01061](https://arxiv.org/abs/2506.01061)

### Inferences
- The PSNR ceiling on Vimeo90K (~36.6 dB) has not moved in ~3.5 years across transformer, Mamba and 2026 motion-guided-Mamba work. For a scientific-imaging application, choosing among EMA-VFI / VFIMamba / LC-Mamba / MGMVFI on Vimeo90K PSNR is choosing noise. The discriminating benchmarks are X-TEST (large motion, 4K) and SNU-FILM Extreme.
- "Superseded RIFE" is the wrong frame. RIFE's IFNet (coarse-to-fine flow + fusion mask + RefineNet residual) is the *shared backend* of every high-PSNR method through 2026. What changed is the encoder (CNN → transformer → SSM) and the training curriculum.
- Xiph-4K is where the architectures separate most: AMT 34.65, VFIMamba/LC-Mamba 34.26, EMA-VFI only 33.26 (survey numbers), and MGMVFI's own measurement puts VFIMamba 34.62 / MGMVFI 34.65. High-resolution behaviour is not predicted by Vimeo90K rank.

### Gaps
- MGMVFI's full Table 1 (Vimeo90K/UCF101/SNU-FILM main comparison) could not be extracted cleanly from the arXiv HTML; only Table 2 (Xiph + efficiency) and the scan-method ablation were recovered. The 36.67 dB Vimeo90K figure comes from its ablation table, not from a verified main-results row.
- MGMVFI, 2608.07120, SPEED and FC-VFI are arXiv preprints from 2026 with no confirmed peer-reviewed venue as of this writing; their SOTA claims are self-reported and not independently reproduced.
- No X-TEST numbers were verified for any 2026 method.
- LC-Mamba's parameter count is inconsistent across sources: the MGMVFI table lists "LCMamba(B) 16.2 M" while the AceVFI survey does not list LC-Mamba in its efficiency table at all. Unresolved.

---

## Q2. For each major method, what EXACTLY is the synthesis mechanism? Convex blend, residual-corrected blend, or free synthesis?

### Takeaway
**This is the cleanest finding of the research.** The entire RIFE lineage — RIFE, IFRNet, EMA-VFI, VFIMamba (and MGMVFI, which inherits it) — uses an **identical** mechanism: a per-pixel convex blend of the two *backward-warped* frames, **plus an unconstrained additive residual in [-1,1]**, then a hard clamp to [0,1]. It is a residual-corrected blend, not a convex blend. By contrast FILM, SoftSplat and CtxSyn are **free synthesis** (a U-Net/GridNet decoder emits the RGB frame directly, with no blend term at all), and all diffusion methods (LDMVFI, EDEN, TLB-VFI, SPEED) are free synthesis by construction. PerVFI is a third category: a learned *asymmetric* feature-space blend decoded by a conditional normalizing flow.

### Cited Findings

**RIFE / IFNet — residual-corrected blend. Paper text:**
> "We estimate the intermediate flows $F_{t\rightarrow 0}$, $F_{t\rightarrow 1}$ and fusion map $M$ by feeding input frames and $t$ as an additional channel into the IFNet… where $\overleftarrow{\mathcal{W}}$ is the image backward warping, $\odot$ is an element-wise multiplier, and $M$ is the fusion map $(0\leq M\leq 1)$. We use another encoder-decoder CNNs named RefineNet … to refine the high-frequency area of $\widehat{I}_t$ and reduce artifacts of the student model. **The RefineNet finally produce a reconstruction residual $\Delta~(-1\leq\Delta\leq 1)$. And we will get a refined reconstructed image $\widehat{I}_t+\Delta$.**"
— [RIFE, arXiv 2011.06294 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2011.06294)

**RIFE — verified in the released code** (`model/IFNet.py`, official ECCV2022-RIFE repo):
```python
mask_list.append(torch.sigmoid(mask))
warped_img0 = warp(img0, flow[:, :2])
warped_img1 = warp(img1, flow[:, 2:4])
merged[i] = merged[i][0] * mask_list[i] + merged[i][1] * (1 - mask_list[i])
...
res = tmp[:, :3] * 2 - 1
merged[2] = torch.clamp(merged[2] + res, 0, 1)
```
— [hzwer/ECCV2022-RIFE, model/IFNet.py](https://raw.githubusercontent.com/hzwer/ECCV2022-RIFE/main/model/IFNet.py)

**IFRNet — residual-corrected blend, verified in code** (`models/IFRNet.py`):
```python
up_mask_1 = torch.sigmoid(out1[:, 4:5])
img0_warp = warp(img0, up_flow0_1)
img1_warp = warp(img1, up_flow1_1)
imgt_pred = imgt_merge + up_res_1
imgt_pred = torch.clamp(imgt_pred, 0, 1)
```
— [ltkong218/IFRNet, models/IFRNet.py](https://raw.githubusercontent.com/ltkong218/IFRNet/main/models/IFRNet.py)

**EMA-VFI — residual-corrected blend. Paper text:** "where BW is the backward warp operation and $\odot$ represents the Hadamard product. Finally, we further exploit the low-level features and inter-frame appearance features to refine the appearance of the fused frame $\tilde{I_t}$ by the RefineNet". The flow head is explicitly "a similar design schema in RIFE … which directly utilizing simple convolutional layers to iteratively updates the optical flow $F$ for backward warp and the fusion map $O$." Two losses: a **warp loss** on the blend-only output $\tilde{I}_t$ and a **reconstruction loss** on the final refined frame. — [EMA-VFI, arXiv 2303.00440 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2303.00440)

**EMA-VFI — verified in code** (`model/flow_estimation.py`):
```python
res = tmp[:, :3] * 2 - 1
mask_ = torch.sigmoid(mask)
pred = torch.clamp(merged + res, 0, 1)
```
— [MCG-NJU/EMA-VFI, model/flow_estimation.py](https://raw.githubusercontent.com/MCG-NJU/EMA-VFI/main/model/flow_estimation.py)

**VFIMamba — identical mechanism, verified in code and in text.** Code (`model/flow_estimation.py`) is byte-for-byte the same pattern: `res = tmp[:, :3] * 2 - 1`; `pred = torch.clamp(merged + res, 0, 1)` — [MCG-NJU/VFIMamba, model/flow_estimation.py](https://raw.githubusercontent.com/MCG-NJU/VFIMamba/main/model/flow_estimation.py). Paper text confirms the lineage: "we follow the design of EMA-VFI, first utilizing features $F_{ssm}^i$… for predicting the flow $f$ and occlusion mask $M$… Then, we iteratively estimate the flow residual $\Delta f$ and mask residual $\Delta M$… we also introduce the IFBlock (Huang et al., 2022) to further enhance flow accuracy in local details. We then use the predicted motion to backward warp… [and] appearance refinement using RefinNet." — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)

**FILM — free synthesis, no blend term:**
> "**Fusion.** The final stage of FILM concatenates, at each $l$-th pyramid, the scale-agnostic feature maps at $t$ and the bi-directional motions to $t$, which are then fed to a **UNet-like decoder to synthesize the final mid-frame** $\hat{I}_t$."
FILM uses "only image synthesis losses to supervise the final output … we do not use auxiliary losses tapped into any intermediate stages" — i.e. there is no intermediate blended frame to supervise. Loss = L1 + VGG + Gram matrix. — [FILM, arXiv 2202.04901 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2202.04901)

**GIMM-VFI (NeurIPS 2024) — mask-blend + refinement, frame synthesis module adapted from AMT:** "The predicted bilateral flows $F_{t\rightarrow i}$, context features $A_i$, and correlation features $C_i$ are then passed into a frame synthesis module $\mathcal{S}$ (adapted from the AMT), which refines the input flows and **generates warping masks $M_t\in[0,1]^{H\times W}$**. Following previous flow-based VFI studies, we obtain warped images $I_{t\rightarrow i}$ via backward warping." It also frames the generic flow-based pipeline as two phases: "1) transforming the input frames based on estimated optical flows, and 2) **merging and enhancing** the warped frames." — [GIMM-VFI, arXiv 2407.08680](https://arxiv.org/html/2407.08680v2)

**PerVFI (CVPR 2024) — learned asymmetric feature blend + conditional normalizing-flow decoder:** Asymmetric Synergistic Blending (ASB) blends intermediate *features* from both reference frames, with one frame supplying main content and the other complementary detail, constrained by a "sparse quasi-binary mask" that is self-learned to suppress ghosting/blur; the output is produced by a **normalizing flow-based generator trained with negative log-likelihood** on the conditional output distribution. — [PerVFI, arXiv 2404.06692](https://arxiv.org/abs/2404.06692)

**LDMVFI (AAAI 2024) — free synthesis in latent space:** "we propose a latent diffusion model for video frame interpolation (LDMVFI), **where VFI is formulated as a conditional image generation problem**… an autoencoding model that projects images into a latent space, and a denoising U-Net which performs reverse diffusion process in that latent space", with a VFI-specific VQ autoencoder (VQ-FIGAN). "this work is the first to address VFI as a conditional generation problem using latent diffusion models." — [LDMVFI, arXiv 2303.09508](https://arxiv.org/html/2303.09508v3)

**Occlusion handling, survey's cross-method synthesis** (this is the mechanism-by-mechanism summary the survey gives):
> "Naively blending warped inputs often results in severe artifacts, most notably ghosting artifacts … **A common approach involves estimating soft occlusion masks that weight the pixel contributions from each frame.** SuperSloMo jointly predicts bidirectional flow and occlusion masks to exclude unreliable pixels during frame blending. **SoftSplat improves upon this by introducing a differentiable softmax visibility map that enables confidence-weighted forward warping.** OCAI further incorporates forward-backward consistency checks to identify unreliable flow regions and applies targeted masking and flow inpainting… CtxSyn integrates warped context features alongside frames to guide synthesis with spatial awareness. DAIN estimates occlusion areas using depth information."
Also, on disocclusion: "**the absence of visual evidence introduces ambiguity, making it unclear what content should be synthesized**" — and on observed failure modes: "the flow-based GIMM-VFI produces noticeable ghosting artifacts around disocclusion boundaries, while the kernel-based FLAVR yields smoother although slightly blurred transitions inside the occluded region. The DM-based FCVG is able to **hallucinate a plausible object shape** behind the occluder, improving perceptual completeness but deviating mildly from the GT geometry." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

**2026 multi-hypothesis paper's own framing of the standard pipeline:** "Many flow-based video frame interpolation (VFI) methods synthesize an intermediate frame by **estimating optical flow fields, warping the two input frames, and blending the warped observations.** These latent flow fields are typically learned through image-level reconstruction supervision without direct flow annotations." — [arXiv 2608.07120](https://arxiv.org/abs/2608.07120)

### Inferences
- Classification by mechanism as of late 2026:
  - **Residual-corrected blend** (blend + unconstrained additive residual, clamped): RIFE, IFRNet, EMA-VFI, VFIMamba, LC-Mamba, MGMVFI, AMT, GIMM-VFI, UPR-Net (GIMM/AMT verified for mask+refine; residual confirmed for RIFE/IFRNet/EMA-VFI/VFIMamba in code).
  - **Free synthesis** (decoder emits the frame; no explicit blend): FILM, SoftSplat, CtxSyn, FLAVR/CAIN (kernel/channel-attention), LDMVFI, EDEN, TLB-VFI, SPEED, VIDIM, FCVG, ViBiDSampler, Framer, GI, TRF.
  - **Learned feature-space blend + generative decoder**: PerVFI.
- There is **no mainstream method in 2026 whose output is a pure convex blend of the two warped inputs.** Every high-accuracy method deliberately breaks the convexity, because the blend alone cannot fill disoccluded pixels (no visual evidence exists in either input) — the survey's occlusion section states this explicitly as the motivating problem.
- Practically relevant for the target application: RIFE/IFRNet/EMA-VFI/VFIMamba all expose an *intermediate* blend-only tensor (`merged` / `imgt_merge`) that **is** a true convex combination, and EMA-VFI even supervises it separately with a dedicated "warp loss". If strict boundedness is required, that tensor is directly usable as a conservative output, at a quality cost.

### Gaps
- The exact LaTeX of the RIFE/EMA-VFI blend equation could not be captured from the HTML (the equation bodies are images/MathML the extractor skipped); the code excerpts above are a stronger substitute, and the surrounding paper prose defining $M$, $\odot$ and $\Delta$ was captured verbatim.
- IFRNet's paper has no arXiv/ar5iv HTML rendering available, so its formulation is sourced from its official code only, not from the paper text.
- PerVFI's full-text mechanism (whether the normalizing flow operates on pixels or features, and whether a temperature/quantile knob is exposed at inference) could not be verified — the arXiv HTML fetch returned the page but keyword extraction found no matching paragraphs, and the abstract page does not mention a quantile parameter.
- MGMVFI's synthesis head was not verified at primary source beyond the inherited-from-EMA-VFI/VFIMamba claim and its "contextual synthesis" module description.

---

## Q3. Which methods can produce output values OUTSIDE the range spanned by the two input frames at a given pixel, and by what mechanism?

### Takeaway
Yes, and this is explicit in the code, not an accident. **Every method in the RIFE lineage can overshoot**, via the additive RefineNet residual $\Delta \in [-1,1]$ which is added *after* the convex blend and bounded only by the final global clamp to [0,1] — not by the two warped endpoint values. All free-synthesis and all diffusion methods are unbounded by construction. The *only* bounded component anywhere in the modern literature is the intermediate blend-only tensor.

### Cited Findings
- **Mechanism, stated by RIFE's authors:** the RefineNet "finally produce a reconstruction residual $\Delta~(-1\leq\Delta\leq 1)$. And we will get a refined reconstructed image $\widehat{I}_t+\Delta$." Since $\widehat{I}_t$ is already the convex blend and $\Delta$ spans the **full dynamic range** in both directions, the final value is constrained only by [0,1]. — [RIFE, arXiv 2011.06294 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2011.06294)
- **Code confirms the residual is full-range and the only bound is the global clamp**, identically in three independent repos: `res = tmp[:, :3] * 2 - 1` followed by `torch.clamp(merged + res, 0, 1)` — [RIFE](https://raw.githubusercontent.com/hzwer/ECCV2022-RIFE/main/model/IFNet.py), [EMA-VFI](https://raw.githubusercontent.com/MCG-NJU/EMA-VFI/main/model/flow_estimation.py), [VFIMamba](https://raw.githubusercontent.com/MCG-NJU/VFIMamba/main/model/flow_estimation.py); IFRNet does the same with `imgt_pred = imgt_merge + up_res_1; torch.clamp(imgt_pred, 0, 1)` — [IFRNet](https://raw.githubusercontent.com/ltkong218/IFRNet/main/models/IFRNet.py).
- **Hallucination outside the evidence is a documented, intended behaviour of the generative branch:** the survey's failure-case analysis states that the diffusion method FCVG "is able to **hallucinate a plausible object shape** behind the occluder, improving perceptual completeness but **deviating mildly from the GT geometry**", and that GAN-based formulations "are particularly effective in **hallucinating plausible textures in disoccluded or low-texture regions**." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **Medical-imaging VFI is called out in the survey as requiring the opposite property:** "deployment requires **strict control over hallucination risk**, compatibility with existing reconstruction pipelines, and predictable latency… These requirements drive interest in **uncertainty-aware VFI, physics- or deformation-constrained motion models**, and memory-efficient architectures." Also: "Remaining challenges include ensuring clinical validity, **preventing hallucinations**, and developing domain-specific evaluation metrics." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

### Inferences
- Precise statement of what is and is not bounded in the RIFE lineage:
  1. `warp()` is bilinear backward sampling, itself a convex combination of 4 source pixels ⇒ each warped frame's values lie within the **global** range of its source frame, but **not** within the range of the two co-located input pixels (the samples come from wherever the flow points).
  2. `merged = M⊙W(I0) + (1-M)⊙W(I1)` with $M\in[0,1]$ ⇒ bounded per-pixel by $[\min(W_0,W_1), \max(W_0,W_1)]$. **This branch cannot overshoot and cannot invent a value.**
  3. `pred = clamp(merged + res, 0, 1)` with `res ∈ [-1,1]` ⇒ **unbounded relative to the endpoints**; the network can drive any pixel anywhere in [0,1] regardless of what the two warped observations said. A pixel where both warped frames read 0.2 can legally come out at 1.0.
- Therefore: for 16-bit scientific imagery where "no value may be invented outside the bracket of the two observations" is a hard requirement, **no off-the-shelf 2024–2026 method satisfies it**, but the RIFE/IFRNet/EMA-VFI/VFIMamba family can be *made* to satisfy it by taking the `merged` tensor and discarding RefineNet — which is a trivial code change (one line) and loses only the refinement head's contribution.
- A cheaper middle path is also available and appears unexplored in the literature: clamp the residual-corrected output to $[\min(W_0,W_1), \max(W_0,W_1)]$ per pixel instead of to [0,1]. This preserves the refinement in interior regions while making overshoot structurally impossible. No published VFI paper was found doing this.
- The clamp to [0,1] is also an obstacle in itself for 16-bit single-channel data: all these implementations assume inputs pre-normalised to [0,1] and will hard-clip anything outside, silently destroying out-of-range intensities.

### Gaps
- No paper was found that *quantifies* how often, or by how much, the RefineNet residual pushes outputs outside the endpoint bracket. This is apparently unmeasured in the literature.
- Whether the `res` branch is similarly unconstrained in AMT, UPR-Net, LC-Mamba and MGMVFI was not verified at code level (only inferred from their stated inheritance of the RIFE/EMA-VFI head).

---

## Q4. Compute cost of the leading methods — parameters, FLOPs, memory, and 8 GB feasibility at ~1000×1000 single-channel

### Takeaway
**EMA-VFI and LC-Mamba are infeasible or marginal at 1 Mpx on 8 GB; VFIMamba is borderline; SGM-VFI, AMT-G, BiM-VFI, EDEN, SPEED and the 2026 multi-hypothesis model fit comfortably; all large-diffusion models (TRF, GI, Framer, ViBiDSampler at 1.7–2.4 B params) are infeasible.** The decisive evidence is the 2026 multi-hypothesis paper, which measured peak memory per method at both 720p and 2K: at 2K (2.2 Mpx), EMA-VFI needs **41.86 GB** and LC-Mamba **64.09 GB**. Memory, not parameters or FLOPs, is the binding constraint, and it scales **superlinearly** with pixel count for attention-based models.

### Cited Findings

**AceVFI survey Table V — parameters / GFLOPs / runtime (`*` = measured by the survey authors):** — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

| Method | Parameters | GFLOPs | Runtime (resolution) | GPU |
|---|---|---|---|---|
| SepConv (ICCV'17) | 21.7 M | 360 | 0.41 s (1920×1080) | RTX 3090 |
| DAIN (CVPR'19) | 24.0 M | 5510 | 0.896 s (640×480) | RTX 3090 |
| SoftSplat (CVPR'20) | 12.2 M | 940 | 0.266 s (1024×1024) | RTX 2080Ti |
| ABME (ICCV'21) | 18.1 M | 1300 | 1.16 s (1920×1080) | RTX 3090 |
| XVFI (ICCV'21) | 5.6 M | 370 | 0.36 s (1920×1080) | RTX 3090 |
| **RIFE (ECCV'22)** | **9.8 M** | **200** | **0.035 s (1024×1024)** | 2080 Ti |
| **IFRNet (CVPR'22)** | **5 M** | **210** | 0.10 s (480×720) | RTX A5000 |
| AMT (CVPR'23) | 30.6 M | 580 | 0.11 s (480×720) | RTX A5000 |
| CAIN (AAAI'20) | 42.8 M | 1290 | 0.14 s (1920×1080) | RTX 3090 |
| VFIFormer (CVPR'22) | 24.1 M | **47710** | 4.34 s (480×720) | RTX A5000 |
| EMA-VFI (CVPR'23) | 65.6 M | 910 | 0.70 s (480×720) | RTX A5000 |
| VFIMamba (NeurIPS'24) | 66.1 M | 940 | 0.23 s (480×850) | V100 |
| MCVD (NeurIPS'22) | 33.2 M* | 349.6 G* | 0.07 s (256×256)* | RTX 5090 |
| LDMVFI (AAAI'24) | 461.6 M* | 44.58 G* | 1.34 s (480×720)* | RTX 5090 |
| LBBDM (ACMMM'24) | 146.4 M* | 1505 G* | 3.21 s (256×256)* | RTX 5090 |
| TRF (ECCV'24) | **2254 M*** | 106.6 G* | 2.8 s (1024×576)* | RTX 5090 |
| Framer (ICLR'25) | **1766 M*** | 365.9 G* | 4.05 s (512×320)* | RTX 5090 |
| GI (ICLR'25) | **2254 M*** | 47.8 G* | 2.69 s (1024×576)* | RTX 5090 |
| ViBiDSampler (ICLR'25) | **2389 M*** | **OOM** | 7.89 s (1024×576)* | A100 |

- **Survey's own verdict:** "methods like LDMVFI, TRF, and Framer exhibit significantly higher GFLOPs and slower inference speeds… TRF and GI require massive computational resources, with GFLOPs reaching into the thousands and runtime extending to several seconds per frame on high-end GPUs. This highlights the current bottleneck in adopting diffusion-based VFI for real-time applications." And: "models that operate in or near real time at moderate resolutions on high-end GPUs **may become impractical for 4K content or resource-constrained devices**, whereas lightweight architectures tend to maintain more stable throughput." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **Survey claim on Mamba efficiency:** "EMA-VFI is built on heavy transformer backbones such as VFIFormer, whose complexity reaches approximately 47,710 GFLOPs, whereas Mamba-based models like VFIMamba achieve competitive reconstruction performance with only about 940 GFLOPs." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **MEASURED PEAK MEMORY (the critical table) — arXiv 2608.07120, Aug 2026.** Memory in GB and FPS, measured per method:

| Method | SNU-FILM Mem (GB) | SNU-FILM FPS | Xiph (2K) Mem (GB) | Xiph FPS | MA-HD Mem (GB) | MA-HD FPS |
|---|---|---|---|---|---|---|
| EMA-VFI | 7.76 | 1.52 | **41.86** | 0.22 | 17.40 | 0.62 |
| SGM-VFI | 3.87 | 1.63 | 23.44 | 0.57 | 9.47 | 0.71 |
| PerVFI | 7.04 | 1.38 | 17.24 | 0.41 | 12.10 | 0.49 |
| AMT-G | 4.93 | 2.85 | 27.09 | 0.66 | 11.76 | 1.48 |
| LC-Mamba | **25.91** | 1.29 | **64.09** | 0.63 | **39.24** | 0.74 |
| 2608.07120 (Ours, K=3) | **3.43** | 1.66 | 18.66 | 0.43 | **6.91** | 0.78 |

— [arXiv 2608.07120](https://arxiv.org/html/2608.07120v1)

- **Independently measured memory (SPEED, arXiv 2607.15585) on DAVIS and SNU-FILM**, Mem in GB and runtime in ms: SGM-VFI 3.100 / 106.3 ms (DAVIS) and 3.970 / 197.4 ms (SNU-FILM); VFIMamba **3.456** / 53.2 ms and **5.122** / 115.0 ms; LC-Mamba 4.428 / 78.9 ms and **7.872** / 131.1 ms; BiM-VFI 2.594 / 139.9 ms and 4.412 / 213.1 ms; LDMVFI 5.018 / **3551.9 ms** and 7.346 / 3678.7 ms; CBBD 7.014 / 1643.6 ms and **19.060** / 1935.5 ms; EDEN 2.666 / 87.7 ms and **2.860** / 189.5 ms; TLB-VFI 4.218 / 293.1 ms and **11.164** / 577.8 ms; **SPEED 2.268 / 36.6 ms and 2.556 / 69.5 ms**. — [SPEED, arXiv 2607.15585](https://arxiv.org/html/2607.15585v1)
- **CONFLICT in memory measurements:** for LC-Mamba on SNU-FILM, 2608.07120 reports **25.91 GB** while SPEED reports **7.872 GB** — a 3.3× discrepancy for the same model and benchmark. The two papers almost certainly measure different quantities (e.g. peak reserved vs peak allocated, or different tiling/padding settings). Neither states its protocol in the extracted tables. — [arXiv 2608.07120](https://arxiv.org/html/2608.07120v1) vs [SPEED, arXiv 2607.15585](https://arxiv.org/html/2607.15585v1)
- **MGMVFI efficiency at 2048×1024 on RTX A6000:** SGM-VFI 20.8 M / 1168.9 ms; EDEN 157.8 M / 1304.4 ms; VFIMamba 66.1 M / 414.7 ms; LC-Mamba(B) 16.2 M / 785.6 ms; MGMVFI 78.4 M / 427.5 ms. The paper also claims "the MGMVFI block exhibits a clear advantage at high resolutions, where its **linear scaling** results in substantially lower resource consumption than other architectures." — [MGMVFI, arXiv 2608.22861](https://arxiv.org/html/2608.22861v1)
- **Attention does not survive high resolution at all:** VFIMamba's architecture ablation on X-TEST (2K and 4K) reports **OOM for "Full Attention"** at both resolutions, while S6 completes (32.84 / 31.73 dB). Local Attention completes but loses 2.3 dB at 2K relative to S6. — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)

### Inferences
- **Resolution bookkeeping for the 1000×1000 target.** SNU-FILM is 1280×720 ≈ 0.92 Mpx; 1000×1000 = 1.00 Mpx ≈ **1.09× SNU-FILM**. Xiph-2K is 2048×1080 ≈ 2.21 Mpx ≈ 2.4× SNU-FILM. Using 2608.07120's measurements, EMA-VFI goes 7.76 → 41.86 GB for a 2.4× pixel increase, i.e. a **5.4× memory increase** — strongly superlinear. Extrapolating conservatively to 1.09×: EMA-VFI lands at roughly **8–9 GB**, i.e. **at or over the 8 GB budget with no headroom**.
- **8 GB feasibility verdict at ~1 Mpx, single frame pair, inference only** (derived from the measured 720p columns, scaled by 1.09× and treating the superlinearity as a risk margin):
  - **Comfortable fit:** RIFE (9.8 M / 200 GFLOPs), IFRNet (5 M / 210 GFLOPs), XVFI (5.6 M), SGM-VFI (~3.9–4.2 GB), AMT-G (~5.4 GB), BiM-VFI (~4.8 GB), EDEN (~3.1 GB), SPEED (~2.8 GB), the 2026 multi-hypothesis model (~3.7 GB).
  - **Borderline:** VFIMamba (3.5–5.1 GB measured at 720p by SPEED; survey lists 66.1 M params / 940 GFLOPs). Likely fits at 1 Mpx but not at 2 Mpx.
  - **Marginal to infeasible:** EMA-VFI (7.76 GB at 720p → ~8–9 GB at 1 Mpx), PerVFI (7.04 GB at 720p → ~7.7 GB), TLB-VFI (11.16 GB at 720p), LDMVFI (7.35 GB at 720p, plus 1.3–3.7 s/frame), CBBD (19.1 GB).
  - **Infeasible, not close:** LC-Mamba (7.9–25.9 GB at 720p depending on whose measurement; 64 GB at 2K), VFIFormer (47,710 GFLOPs), and all video-diffusion-backbone methods — TRF (2.25 B params), Framer (1.77 B), GI (2.25 B), ViBiDSampler (2.39 B, **OOM even for the survey's FLOP measurement**).
- **Single-channel does not help.** All of these networks are RGB-native; peak memory is dominated by internal feature maps and (for EMA-VFI/VFIMamba) correlation/attention tensors, not by the 3-vs-1 input channels. Expect <2% saving from 1-channel input. The practical change is the opposite direction: 16-bit input must be normalised into [0,1] float32 (and 2–3 copies of a 1 Mpx float32 plane are negligible against multi-GB feature maps).
- **The real fix for the 8 GB budget is tiling, not model choice.** Every method here is fully convolutional / local-attention or SSM except EMA-VFI's global attention and the diffusion models, so overlapped tiling with halo is viable for RIFE/IFRNet/AMT/SGM-VFI/VFIMamba; it is *not* viable without seam artifacts for globally-attending or globally-denoising models.
- **FLOPs are a poor proxy here.** VFIFormer at 47,710 GFLOPs has 24.1 M params; EMA-VFI at 910 GFLOPs has 65.6 M. Memory and the *measured* GB tables are the only numbers that bear on the 8 GB question.

### Gaps
- **No source measures memory at exactly 1000×1000 or for single-channel input.** All 8 GB verdicts above are extrapolated from 720p/2K measurements; the superlinear scaling for attention models makes the EMA-VFI and PerVFI verdicts genuinely uncertain (could be either side of 8 GB).
- The LC-Mamba 25.91 GB vs 7.87 GB conflict is unresolved; neither paper documents its measurement protocol in the tables recovered.
- The survey's efficiency table lists runtimes at five different resolutions on four different GPUs; cross-method runtime comparison from it is not meaningful, and the survey does not normalise.
- No memory figure was found for MGMVFI, GIMM-VFI, FILM or IFRNet at any resolution.
- Training memory (as opposed to inference) is not reported by any source consulted; fine-tuning any of these on 8 GB at 1 Mpx is unquantified.

---

## Q5. State of probabilistic / multi-hypothesis / uncertainty-aware VFI by 2026. Does any method output calibrated per-pixel uncertainty?

### Takeaway
**No method found outputs calibrated per-pixel uncertainty.** The field has three partial answers by 2026: (i) implicit distributional modelling via normalizing flows (PerVFI) or diffusion (sample spread as an uncertainty proxy), (ii) *learned error maps* (uncalibrated, trained as a regression target — Plack et al., CVPR 2023), and (iii) a genuine 2026 multi-hypothesis formulation (arXiv 2608.07120) that keeps top-K flow candidates but then **collapses them with a router**, so no distribution is exposed at the output. The survey itself lists uncertainty-aware VFI as a *desideratum*, not an accomplished capability.

### Cited Findings
- **The survey frames uncertainty-aware VFI as future work, not existing capability** — in the medical-imaging section: "These requirements drive interest in **uncertainty-aware VFI**, physics- or deformation-constrained motion models, and memory-efficient architectures that can run within the hardware constraints of clinical scanners or PACS servers." It appears nowhere in the survey as a solved method family. — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **Multi-hypothesis, 2026 — the strongest entrant, but it collapses the hypotheses:** "In ambiguous regions containing repetitive or stochastic textures, rotating symmetric structures, or fast motion with blur, the matching evidence for a single query may contain **multiple comparable and spatially separated peaks**… a single-flow estimator can retain only one displacement and discard the remaining candidates. If the selected match is incorrect or inconsistent with those of neighboring pixels, warping samples content from mismatched locations, producing ghosting, structural distortion… we propose a multiple hypothesis flow estimation framework that preserves **top-K candidate correspondences and selects one per location through a reliability-guided router**." — [arXiv 2608.07120](https://arxiv.org/abs/2608.07120)
- **Its hypothesis-count ablation shows the hypotheses genuinely carry information**, not just capacity: on Xiph, LPIPS 11.70 (K=1) → 9.16 (K=2) → **7.72 (K=3)** → 8.15 (K=4) → 8.26 (K=5); PSNR 30.96 → 32.80 → 34.10 → 34.39 → 34.27; FPS falls 0.50 → 0.21. On MA-HD: LPIPS 12.33 → 11.25 → 11.14 → 10.75 → 11.41. — [arXiv 2608.07120](https://arxiv.org/html/2608.07120v1)
- **Implicit distributional modelling — PerVFI (CVPR 2024):** a "normalizing flow-based generator trained with a negative log-likelihood loss to learn the **conditional distribution of the output**", rather than a single deterministic prediction. — [PerVFI, arXiv 2404.06692](https://arxiv.org/abs/2404.06692)
- **Per-pixel uncertainty from diffusion sample spread (2025):** a time-adaptive residual-diffusion method for animation interpolation draws multiple samples and reports "a pixel-wise estimate of the uncertainty on the interpolated frame", finding higher uncertainty on Disney-style than anime sequences. — [arXiv 2504.05402](https://arxiv.org/pdf/2504.05402)
- **Learned error maps (CVPR 2023):** "Frame Interpolation Transformer and Uncertainty Guidance" estimates the **expected error** alongside the interpolated frame; the error maps can flag problematic frames in long sequences, and a partial rendering pass guided by those maps improves rendered content. — [Plack et al., CVPR 2023](https://openaccess.thecvf.com/content/CVPR2023/html/Plack_Frame_Interpolation_Transformer_and_Uncertainty_Guidance_CVPR_2023_paper.html)
- **Classical precedent:** multi-hypothesis MCFI goes back at least to a 2012 IEEE TCSVT method that forms several motion hypotheses and fuses their interpolations according to each hypothesis's reliability; a related Korean MCFI line picks a best motion hypothesis per pixel. — surfaced via search of [the uncertainty/multi-hypothesis literature](https://arxiv.org/pdf/2504.05402) (secondary; primary citations not individually verified)
- **The soft fusion mask is sometimes misread as uncertainty but is not:** RIFE's $M\in[0,1]$ and GIMM-VFI's $M_t\in[0,1]^{H\times W}$ are *visibility/occlusion* weights selecting between two observations, trained only through reconstruction loss with no calibration objective. — [RIFE (ar5iv)](https://ar5iv.labs.arxiv.org/html/2011.06294); [GIMM-VFI](https://arxiv.org/html/2407.08680v2)

### Inferences
- The only **free** uncertainty signal available from a standard 2026 model is the disagreement $|W(I_0) - W(I_1)|$ between the two warped frames, combined with the fusion mask's distance from 0.5 and the magnitude of the RefineNet residual. None of these is calibrated, but the first is a well-motivated, zero-cost per-pixel ambiguity proxy and is already computed internally by every method in the RIFE lineage.
- Ensemble/sample-spread uncertainty (the 2504.05402 approach) is the only route in the literature to anything resembling a per-pixel posterior, and it costs N forward passes of a diffusion model — infeasible on 8 GB at 1 Mpx for any of the large-backbone diffusion models.
- A multi-hypothesis flow estimator that *exposes* its K hypotheses rather than routing them (a one-line change to 2608.07120's design) would be the most direct path to per-pixel ambiguity reporting for scientific use. Nobody appears to have published this.

### Gaps
- **No calibration evaluation was found anywhere in the VFI literature** — no reliability diagrams, no expected calibration error, no NLL on held-out data presented as a calibration claim. If per-pixel calibrated uncertainty is a requirement, it must be built, not adopted.
- The 2012 TCSVT multi-hypothesis MCFI paper and the Korean MCFI line were surfaced only in search snippets; I did not reach their primary texts and cannot give titles or exact claims.
- A USPTO patent on "uncertainty-guided frame interpolation for video rendering" (US 12,506,842) appeared in search but only figure captions were retrievable; its claims are unverified.

---

## Q6. Has anyone applied diffusion or flow-matching to frame INTERPOLATION (not generation/extrapolation) in a way that is practical at scientific-image resolution?

### Takeaway
Diffusion has been applied to interpolation extensively since LDMVFI (AAAI 2024) and the field is large by 2026, but **almost none of it is practical at ~1 Mpx on 8 GB** — the strong performers are 1.7–2.4 B-parameter video-diffusion backbones. The two exceptions that *are* plausibly practical are **EDEN (CVPR 2025)** and **SPEED (arXiv 2026, one-step pixel diffusion)**, both measured at ~2.6–2.9 GB at 720p. **I found no paper applying flow matching (conditional flow matching / rectified flow) to VFI**, in two separate searches.

### Cited Findings
- **Diffusion-for-interpolation is a mature family in the survey's taxonomy:** the survey devotes section II-C to it and cites ~18 distinct DM-based VFI works; "Fig. 7: General structure of DM-based VFI. The model receives input keyframes ($I_0$, $I_1$) and generates intermediate frames ($I_t$) through a denoising process. In addition to input keyframes, the model can accept various auxiliary conditioning signals such as images, text, audio, optical flow, or semantic maps via adapter modules or attention mechanisms." Stable Video Diffusion is named as the dominant backbone. — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **LDMVFI (AAAI 2024) is the origin point for the formulation:** "this work is the first to address VFI as a conditional generation problem using latent diffusion models", with a VFI-specific VQ autoencoder (VQ-FIGAN). Cost: **461.6 M params, 1.34 s/frame at 480×720**, 7.35 GB. — [LDMVFI, arXiv 2303.09508](https://arxiv.org/html/2303.09508v3); cost from [AceVFI Table V](https://arxiv.org/html/2506.01061v3) and [SPEED](https://arxiv.org/html/2607.15585v1)
- **SPEED (arXiv 2607.15585) is the practicality breakthrough, and names the two blockers explicitly:** "First, **latent diffusion inevitably loses fine-grained details** when reconstructing images from latent representations back to the pixel space. Second, **multi-step sampling incurs prohibitive memory consumption and inference latency**." SPEED is one-step and operates in pixel space, with "Noise-Update-Only Attention… reducing the computational overhead by nearly 50%" and "Drift-aware Timestep Sampling… enabling one-step inference". Measured: **2.556 GB and 69.5 ms at SNU-FILM (720p)**, vs LDMVFI 7.346 GB / 3678.7 ms and TLB-VFI 11.164 GB / 577.8 ms. Claims "On challenging 4K benchmarks, it further surpasses prior methods by up to 51.5% in LPIPS." — [SPEED, arXiv 2607.15585](https://arxiv.org/abs/2607.15585) and [its results table](https://arxiv.org/html/2607.15585v1)
- **EDEN (CVPR 2025)** uses "a transformer-based tokenizer to produce refined latent representations of the intermediate frames", temporal attention throughout, and a start-end frame difference embedding. Measured at **2.860 GB / 189.5 ms on SNU-FILM** by SPEED, and 2.666 GB / 87.7 ms on DAVIS — i.e. genuinely 8 GB-compatible at 720p. But MGMVFI measures EDEN at only **33.36 dB (Xiph 2K) / 26.84 dB (Xiph 4K), 157.8 M params, 1304.4 ms at 2048×1024** — the worst PSNR and slowest in that table, i.e. its fidelity at high resolution is poor. — [EDEN, arXiv 2503.15831](https://arxiv.org/abs/2503.15831); [SPEED](https://arxiv.org/html/2607.15585v1); [MGMVFI](https://arxiv.org/html/2608.22861v1)
- **The large-backbone diffusion methods are hard-infeasible:** TRF 2254 M params, GI 2254 M, Framer 1766 M, **ViBiDSampler 2389 M with OOM reported even on an A100 for the FLOP measurement**, at 2.7–7.9 s per frame. — [AceVFI Table V](https://arxiv.org/html/2506.01061v3)
- **FC-VFI (arXiv 2603.04899)** runs a pre-trained video diffusion model at 2560×1440 for 4× and 8× interpolation (30→120/240 FPS), explicitly to fix that such models "**struggle to generate high fidelity frames due to reliance on intrinsic generative priors, limiting detail preservation from start and end frames**" — an honest statement of the fidelity problem for scientific use. No parameter count or memory figure found. — [FC-VFI, arXiv 2603.04899](https://arxiv.org/abs/2603.04899)
- **Fidelity cost is systematic, not incidental:** on DAVIS, the best diffusion methods reach LPIPS 0.086–0.092 but PSNR only 25.07–26.39 (PerVFI, LBBDM, TLB-VFI), while the whole SVD-backbone group sits at 14.1–19.6 dB PSNR. — [AceVFI Table IV](https://arxiv.org/html/2506.01061v3)
- **Medical/scientific precedent exists but is small:** the survey's medical VFI section cites CPT-Interp (continuous motion fields) and DU4D (unsupervised interpolation without GT labels), noting "Modalities like CT and MRI face acquisition constraints due to radiation exposure and long scanning times, leading to coarse temporal sampling." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

### Inferences
- The diffusion branch optimises LPIPS/DISTS, which is the **wrong objective** for quantitative scientific imagery: a 10 dB PSNR deficit (ViBiDSampler 14.8 dB vs VFIMamba ~36 dB on their respective benchmarks) in exchange for perceptual sharpness is an unambiguous loss when the pixel values *are* the measurement.
- SPEED is the only 2026 diffusion method whose reported cost profile (2.6 GB, 70 ms at 720p, one-step, pixel-space) makes it a serious candidate at 1 Mpx on 8 GB. It is also unreviewed, and its PSNR is not reported in the table I recovered — only LPIPS/FloLPIPS — which is itself a warning sign for fidelity-critical use.
- One-step pixel-space diffusion removes the *latent-reconstruction* fidelity loss that LDMVFI/EDEN incur, which is the single most relevant property for 16-bit scientific data: a VQ/VAE latent bottleneck quantises intensity in a way that is unacceptable for radiometric measurement.

### Gaps
- **Flow matching applied to VFI: no paper found.** Two searches (one extended) returned only optical-flow and diffusion methods. Either it does not exist as a published VFI method by Oct 2026, or it is not indexed under terms I used. I note this as unverified-absent rather than confirmed-absent.
- SPEED's PSNR on any benchmark could not be verified — its recovered comparison table reports only LPIPS, FloLPIPS, runtime and memory. Its "state-of-the-art performance" claim is therefore unverifiable on fidelity grounds.
- No diffusion-based VFI paper was found that reports results on scientific, 16-bit, or single-channel imagery. All evaluation is on natural RGB video (Vimeo90K, DAVIS, SNU-FILM, Xiph) or animation.
- TLB-VFI (ICCV 2025) looked competitive (DAVIS 26.27 dB / 0.086 LPIPS, the best fidelity-perception balance in the diffusion table) but I did not reach its primary text; its 11.16 GB at 720p is from SPEED's table only.

---

## Q7. Is there any published work on test-time adaptation for VFI, and does it help on out-of-distribution scientific imagery?

### Takeaway
Yes — there is a small, consistent line of work (CVPR 2020 → TPAMI 2022 → arXiv 2023 → CVPR 2024) showing that **a single gradient step at test time measurably helps**, and the meta-learned version (MetaVFI) is architecture-agnostic and adds zero parameters. But **none of it has been evaluated on scientific imagery**, and the search turned up **no 2025 or 2026 TTA-for-VFI papers at all** — the line appears dormant. Separately, VFIMamba's curriculum-learning result is the strongest *indirect* evidence that train-time distribution shift (not test-time adaptation) is where the large OOD gains sit.

### Cited Findings
- **Scene-Adaptive VFI via Meta-Learning (CVPR 2020)** established that test-time fine-tuning on the target scene helps. — [KNU publication record](https://research.knu.ac.kr/en/publications/scene-adaptive-video-frame-interpolation-via-meta-learning/)
- **MetaVFI (IEEE TPAMI 2022)** — "uses meta-learning so that a **single gradient update at test time** yields gains. It works with **any existing interpolation network and adds no parameters**", reporting improvements for baseline networks across multiple benchmark datasets. — [KNU publication record](https://research.knu.ac.kr/en/publications/test-time-adaptation-for-video-frame-interpolation-via-meta-learn/)
- **Cycle-consistency test-time adaptation (arXiv 2306.13933)** optimises interpolation at inference via motion adaptation with a cycle-consistency objective, motivated by the difficulty of "generalizing to real videos with complex, large motions". — [arXiv 2306.13933](https://arxiv.org/html/2306.13933v1)
- **TTA-EVF (CVPR 2024, KAIST)** is the most recent: online, sequential test-time adaptation for *event-based* VFI. It pseudo-labels using pixels the model is confident about ("reliable pixel estimation") and blends stored past samples with current scenes to avoid overfitting when a scene recurs ("reliable sample estimation"); the target domain supplies only low-frame-rate video. Code released. — [TTA-EVF, CVPR 2024](https://openaccess.thecvf.com/content/CVPR2024/papers/Cho_TTA-EVF_Test-Time_Adaptation_for_Event-based_Video_Frame_Interpolation_via_Reliable_CVPR_2024_paper.pdf); [CVPR virtual page](https://cvpr.thecvf.com/virtual/2024/poster/30574)
- **Train-time distribution shift is where the big OOD gain is, per primary source:** VFIMamba's curriculum learning (progressively harder motion during training) gives +2.02 dB on X-TEST-2K and +1.86 dB on X-TEST-4K for VFIMamba-S (30.82→32.84, 29.87→31.73) while Vimeo90K is unchanged (36.13→36.12). The same curriculum also transfers to other architectures: RIFE +0.30 dB and EMA-VFI-S +0.24 dB on X-TEST-2K. — [VFIMamba, arXiv 2407.02315](https://arxiv.org/html/2407.02315v1)
- **The survey treats generalisation as unsolved:** "Addressing these issues will require more accurate motion modeling, improved computational efficiency, and **stronger generalization across diverse scenarios**." The survey's own cross-domain discussion is about cartoon-vs-real domain adaptation, not scientific imagery. — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)
- **Domain mismatch is acknowledged for stylised content and the fix is domain-specific models or diverse training data:** "cartoon videos exhibit distinct characteristics… exaggerated motion, minimal texture, flat color regions, and sharp contours, which pose challenges to correspondence-based methods. To address this, domain-specific models have been proposed… Recent efforts aim to build models that generalize across both cartoon and real domains by **leveraging diverse training data or domain adaptation techniques**." — [AceVFI, arXiv 2506.01061v3](https://arxiv.org/html/2506.01061v3)

### Inferences
- The structural argument for TTA on scientific imagery is strong even without direct evidence: every method here is trained on Vimeo90K at **448×256 RGB natural video**, and the target is **1000×1000 single-channel 16-bit** — a shift in resolution (8.7× pixels), channel count, noise statistics, intensity distribution and motion statistics simultaneously. MetaVFI's architecture-agnostic one-step property makes it the cheapest thing to try; TTA-EVF's "reliable pixel" pseudo-labelling is the most directly transferable idea (it is exactly the self-supervision available when only sparse real frames exist).
- For a scientific pipeline, the *self-supervised* signal is free and strong: hold out a real frame, interpolate it from its neighbours, and adapt on the error. This is the cycle-consistency / pseudo-label setting that both arXiv 2306.13933 and TTA-EVF exploit, and it requires no ground-truth intermediate frames.
- Combining the two findings: **curriculum/fine-tuning on in-domain data (VFIMamba's result, ~+2 dB OOD) likely dominates test-time adaptation (MetaVFI, fractions of a dB)** if any in-domain training sequences exist at all. TTA is the fallback when they do not.

### Gaps
- **No TTA-for-VFI paper from 2025 or 2026 was found.** One targeted search returned only 2020–2024 work. This may reflect search limitations rather than a real absence.
- **No published evaluation of VFI test-time adaptation on scientific, medical, satellite or any non-natural-video imagery.** The question "does it help on OOD scientific imagery" is, as far as this research can establish, **unanswered in the literature**.
- MetaVFI's actual magnitude of improvement (dB) could not be verified — only the qualitative claim from the publication record; I did not reach the TPAMI text.
- TTA-EVF requires event-camera data, so its method transfers conceptually but not directly.
- arXiv 2306.13933's venue and peer-review status were not established.
