"""Reference database for the SatTSR IEEE paper.

Each entry: key -> (IEEE-formatted string, title used for automated verification).
Numbering is assigned at build time in order of first citation (IEEE rule).
Every entry was checked against Crossref / Semantic Scholar before use
(see verify_refs.py); entries that failed verification were removed.
"""

REFS = {
    # --- Geostationary sensors and data -------------------------------------------
    "schmit2017": (
        "T. J. Schmit, P. Griffith, M. M. Gunshor, J. M. Daniels, S. J. Goodman, and "
        'W. J. Lebair, "A closer look at the ABI on the GOES-R series," <i>Bull. Amer. '
        "Meteorol. Soc.</i>, vol. 98, no. 4, pp. 681&ndash;698, 2017.",
        "A closer look at the ABI on the GOES-R series",
    ),
    "bessho2016": (
        'K. Bessho <i>et al.</i>, "An introduction to Himawari-8/9&mdash;Japan&rsquo;s '
        'new-generation geostationary meteorological satellites," <i>J. Meteorol. Soc. '
        "Japan</i>, vol. 94, no. 2, pp. 151&ndash;183, 2016.",
        "An introduction to Himawari-8/9 Japan's new-generation geostationary meteorological satellites",
    ),
    "schmetz2002": (
        "J. Schmetz, P. Pili, S. Tjemkes, D. Just, J. Kerkmann, S. Rota, and A. Ratier, "
        '"An introduction to Meteosat Second Generation (MSG)," <i>Bull. Amer. Meteorol. '
        "Soc.</i>, vol. 83, no. 7, pp. 977&ndash;992, 2002.",
        "An introduction to Meteosat Second Generation (MSG)",
    ),
    "schmit2015": (
        'T. J. Schmit <i>et al.</i>, "Rapid refresh information of significant events: '
        'Preparing users for the next generation of geostationary operational satellites," '
        "<i>Bull. Amer. Meteorol. Soc.</i>, vol. 96, no. 4, pp. 561&ndash;576, 2015.",
        "Rapid Refresh Information of Significant Events: Preparing Users for the Next Generation of Geostationary Operational Satellites",
    ),
    "mosdac": (
        "MOSDAC (Meteorological and Oceanographic Satellite Data Archival Centre), Space "
        "Applications Centre, ISRO. [Online]. Available: https://mosdac.gov.in",
        None,
    ),
    "knapp2010": (
        'K. R. Knapp, M. C. Kruk, D. H. Levinson, H. J. Diamond, and C. J. Neumann, "The '
        'International Best Track Archive for Climate Stewardship (IBTrACS)," <i>Bull. '
        "Amer. Meteorol. Soc.</i>, vol. 91, no. 3, pp. 363&ndash;376, 2010.",
        "The International Best Track Archive for Climate Stewardship (IBTrACS)",
    ),
    "noaa_dmw": (
        'NOAA/NESDIS, "GOES-R Advanced Baseline Imager (ABI) Algorithm Theoretical Basis '
        'Document for Derived Motion Winds." [Online]. Available: '
        "https://www.star.nesdis.noaa.gov/goesr/",
        None,
    ),
    "un2015": (
        'United Nations General Assembly, "Transforming our world: The 2030 Agenda for '
        'Sustainable Development," A/RES/70/1, 2015.',
        None,
    ),
    # --- Tropical cyclones -----------------------------------------------------------
    "emanuel2005": (
        'K. Emanuel, "Increasing destructiveness of tropical cyclones over the past 30 '
        'years," <i>Nature</i>, vol. 436, no. 7051, pp. 686&ndash;688, 2005.',
        "Increasing destructiveness of tropical cyclones over the past 30 years",
    ),
    "bhatia2019": (
        "K. T. Bhatia, G. A. Vecchi, T. R. Knutson, H. Murakami, J. Kossin, K. W. Dixon, "
        'and C. E. Whitlock, "Recent increases in tropical cyclone intensification rates," '
        "<i>Nature Commun.</i>, vol. 10, Art. no. 635, 2019.",
        "Recent increases in tropical cyclone intensification rates",
    ),
    "dvorak1975": (
        'V. F. Dvorak, "Tropical cyclone intensity analysis and forecasting from satellite '
        'imagery," <i>Mon. Weather Rev.</i>, vol. 103, no. 5, pp. 420&ndash;430, 1975.',
        "Tropical cyclone intensity analysis and forecasting from satellite imagery",
    ),
    "velden2006": (
        'C. Velden <i>et al.</i>, "The Dvorak tropical cyclone intensity estimation '
        'technique: A satellite-based method that has endured for over 30 years," '
        "<i>Bull. Amer. Meteorol. Soc.</i>, vol. 87, no. 9, pp. 1195&ndash;1210, 2006.",
        "The Dvorak tropical cyclone intensity estimation technique: A satellite-based method that has endured for over 30 years",
    ),
    # --- Optical flow ---------------------------------------------------------------
    "horn1981": (
        'B. K. P. Horn and B. G. Schunck, "Determining optical flow," <i>Artif. '
        "Intell.</i>, vol. 17, no. 1&ndash;3, pp. 185&ndash;203, 1981.",
        "Determining optical flow",
    ),
    "lucas1981": (
        'B. D. Lucas and T. Kanade, "An iterative image registration technique with an '
        'application to stereo vision," in <i>Proc. 7th Int. Joint Conf. Artif. Intell. '
        "(IJCAI)</i>, 1981, pp. 674&ndash;679.",
        "An iterative image registration technique with an application to stereo vision",
    ),
    "farneback2003": (
        'G. Farneb&auml;ck, "Two-frame motion estimation based on polynomial expansion," '
        "in <i>Proc. 13th Scand. Conf. Image Anal. (SCIA)</i>, LNCS 2749, 2003, "
        "pp. 363&ndash;370.",
        "Two-frame motion estimation based on polynomial expansion",
    ),
    "zach2007": (
        'C. Zach, T. Pock, and H. Bischof, "A duality based approach for realtime TV-L1 '
        'optical flow," in <i>Pattern Recognition (DAGM)</i>, LNCS 4713, 2007, '
        "pp. 214&ndash;223.",
        "A duality based approach for realtime TV-L1 optical flow",
    ),
    "brox2004": (
        'T. Brox, A. Bruhn, N. Papenberg, and J. Weickert, "High accuracy optical flow '
        'estimation based on a theory for warping," in <i>Proc. Eur. Conf. Comput. Vis. '
        "(ECCV)</i>, 2004, pp. 25&ndash;36.",
        "High accuracy optical flow estimation based on a theory for warping",
    ),
    "sun2010": (
        'D. Sun, S. Roth, and M. J. Black, "Secrets of optical flow estimation and their '
        'principles," in <i>Proc. IEEE Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, '
        "2010, pp. 2432&ndash;2439.",
        "Secrets of optical flow estimation and their principles",
    ),
    "dosovitskiy2015": (
        'A. Dosovitskiy <i>et al.</i>, "FlowNet: Learning optical flow with convolutional '
        'networks," in <i>Proc. IEEE Int. Conf. Comput. Vis. (ICCV)</i>, 2015, '
        "pp. 2758&ndash;2766.",
        "FlowNet: Learning Optical Flow with Convolutional Networks",
    ),
    "ilg2017": (
        'E. Ilg, N. Mayer, T. Saikia, M. Keuper, A. Dosovitskiy, and T. Brox, "FlowNet '
        '2.0: Evolution of optical flow estimation with deep networks," in <i>Proc. IEEE '
        "Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, 2017, pp. 1647&ndash;1655.",
        "FlowNet 2.0: Evolution of Optical Flow Estimation with Deep Networks",
    ),
    "sun2018": (
        'D. Sun, X. Yang, M.-Y. Liu, and J. Kautz, "PWC-Net: CNNs for optical flow using '
        'pyramid, warping, and cost volume," in <i>Proc. IEEE/CVF Conf. Comput. Vis. '
        "Pattern Recognit. (CVPR)</i>, 2018, pp. 8934&ndash;8943.",
        "PWC-Net: CNNs for Optical Flow Using Pyramid, Warping, and Cost Volume",
    ),
    "teed2020": (
        'Z. Teed and J. Deng, "RAFT: Recurrent all-pairs field transforms for optical '
        'flow," in <i>Proc. Eur. Conf. Comput. Vis. (ECCV)</i>, 2020, pp. 402&ndash;419.',
        "RAFT: Recurrent All-Pairs Field Transforms for Optical Flow",
    ),
    "baker2011": (
        'S. Baker, D. Scharstein, J. P. Lewis, S. Roth, M. J. Black, and R. Szeliski, "A '
        'database and evaluation methodology for optical flow," <i>Int. J. Comput. '
        "Vis.</i>, vol. 92, no. 1, pp. 1&ndash;31, 2011.",
        "A Database and Evaluation Methodology for Optical Flow",
    ),
    # --- Atmospheric motion and nowcasting --------------------------------------------
    "schmetz1993": (
        "J. Schmetz, K. Holmlund, J. Hoffman, B. Strauss, B. Mason, V. Gaertner, A. Koch, "
        'and L. Van De Berg, "Operational cloud-motion winds from Meteosat infrared '
        'images," <i>J. Appl. Meteorol.</i>, vol. 32, no. 7, pp. 1206&ndash;1225, 1993.',
        "Operational cloud-motion winds from Meteosat infrared images",
    ),
    "velden1997": (
        "C. S. Velden, C. M. Hayden, S. J. Nieman, W. P. Menzel, S. Wanzong, and J. S. "
        'Goerss, "Upper-tropospheric winds derived from geostationary satellite water '
        'vapor observations," <i>Bull. Amer. Meteorol. Soc.</i>, vol. 78, no. 2, '
        "pp. 173&ndash;195, 1997.",
        "Upper-tropospheric winds derived from geostationary satellite water vapor observations",
    ),
    "bowler2006": (
        'N. E. Bowler, C. E. Pierce, and A. W. Seed, "STEPS: A probabilistic '
        "precipitation forecasting scheme which merges an extrapolation nowcast with "
        'downscaled NWP," <i>Q. J. R. Meteorol. Soc.</i>, vol. 132, no. 620, '
        "pp. 2127&ndash;2155, 2006.",
        "STEPS: A probabilistic precipitation forecasting scheme which merges an extrapolation nowcast with downscaled NWP",
    ),
    "pulkkinen2019": (
        "S. Pulkkinen, D. Nerini, A. A. P&eacute;rez Hortal, C. Velasco-Forero, A. Seed, "
        'U. Germann, and L. Foresti, "Pysteps: An open-source Python library for '
        'probabilistic precipitation nowcasting (v1.0)," <i>Geosci. Model Dev.</i>, '
        "vol. 12, no. 10, pp. 4185&ndash;4219, 2019.",
        "Pysteps: an open-source Python library for probabilistic precipitation nowcasting (v1.0)",
    ),
    "shi2015": (
        "X. Shi, Z. Chen, H. Wang, D.-Y. Yeung, W.-K. Wong, and W.-C. Woo, "
        '"Convolutional LSTM network: A machine learning approach for precipitation '
        'nowcasting," in <i>Adv. Neural Inf. Process. Syst. (NeurIPS)</i>, vol. 28, 2015, '
        "pp. 802&ndash;810.",
        "Convolutional LSTM Network: A Machine Learning Approach for Precipitation Nowcasting",
    ),
    "ravuri2021": (
        'S. Ravuri <i>et al.</i>, "Skilful precipitation nowcasting using deep generative '
        'models of radar," <i>Nature</i>, vol. 597, no. 7878, pp. 672&ndash;677, 2021.',
        "Skilful precipitation nowcasting using deep generative models of radar",
    ),
    "reichstein2019": (
        "M. Reichstein, G. Camps-Valls, B. Stevens, M. Jung, J. Denzler, N. Carvalhais, "
        'and Prabhat, "Deep learning and process understanding for data-driven Earth '
        'system science," <i>Nature</i>, vol. 566, no. 7743, pp. 195&ndash;204, 2019.',
        "Deep learning and process understanding for data-driven Earth system science",
    ),
    "lam2023": (
        'R. Lam <i>et al.</i>, "Learning skillful medium-range global weather '
        'forecasting," <i>Science</i>, vol. 382, no. 6677, pp. 1416&ndash;1421, 2023.',
        "Learning skillful medium-range global weather forecasting",
    ),
    "bi2023": (
        'K. Bi, L. Xie, H. Zhang, X. Chen, X. Gu, and Q. Tian, "Accurate medium-range '
        'global weather forecasting with 3D neural networks," <i>Nature</i>, vol. 619, '
        "no. 7970, pp. 533&ndash;538, 2023.",
        "Accurate medium-range global weather forecasting with 3D neural networks",
    ),
    # --- Video frame interpolation ------------------------------------------------------
    "meyer2015": (
        'S. Meyer, O. Wang, H. Zimmer, M. Grosse, and A. Sorkine-Hornung, "Phase-based '
        'frame interpolation," in <i>Proc. IEEE Conf. Comput. Vis. Pattern Recognit. '
        "(CVPR)</i>, 2015, pp. 1410&ndash;1418.",
        "Phase-based frame interpolation",
    ),
    "niklaus2017": (
        'S. Niklaus, L. Mai, and F. Liu, "Video frame interpolation via adaptive separable '
        'convolution," in <i>Proc. IEEE Int. Conf. Comput. Vis. (ICCV)</i>, 2017, '
        "pp. 261&ndash;270.",
        "Video Frame Interpolation via Adaptive Separable Convolution",
    ),
    "liu2017": (
        'Z. Liu, R. A. Yeh, X. Tang, Y. Liu, and A. Agarwala, "Video frame synthesis using '
        'deep voxel flow," in <i>Proc. IEEE Int. Conf. Comput. Vis. (ICCV)</i>, 2017, '
        "pp. 4473&ndash;4481.",
        "Video Frame Synthesis Using Deep Voxel Flow",
    ),
    "jiang2018": (
        "H. Jiang, D. Sun, V. Jampani, M.-H. Yang, E. Learned-Miller, and J. Kautz, "
        '"Super SloMo: High quality estimation of multiple intermediate frames for video '
        'interpolation," in <i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. '
        "(CVPR)</i>, 2018, pp. 9000&ndash;9008.",
        "Super SloMo: High Quality Estimation of Multiple Intermediate Frames for Video Interpolation",
    ),
    "xue2019": (
        'T. Xue, B. Chen, J. Wu, D. Wei, and W. T. Freeman, "Video enhancement with '
        'task-oriented flow," <i>Int. J. Comput. Vis.</i>, vol. 127, no. 8, '
        "pp. 1106&ndash;1125, 2019.",
        "Video Enhancement with Task-Oriented Flow",
    ),
    "bao2019": (
        'W. Bao, W.-S. Lai, C. Ma, X. Zhang, Z. Gao, and M.-H. Yang, "Depth-aware video '
        'frame interpolation," in <i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. '
        "(CVPR)</i>, 2019, pp. 3698&ndash;3707.",
        "Depth-Aware Video Frame Interpolation",
    ),
    "niklaus2020": (
        'S. Niklaus and F. Liu, "Softmax splatting for video frame interpolation," in '
        "<i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, 2020, "
        "pp. 5436&ndash;5445.",
        "Softmax Splatting for Video Frame Interpolation",
    ),
    "choi2020": (
        'M. Choi, H. Kim, B. Han, N. Xu, and K. M. Lee, "Channel attention is all you need '
        'for video frame interpolation," in <i>Proc. AAAI Conf. Artif. Intell.</i>, '
        "vol. 34, no. 7, 2020, pp. 10663&ndash;10671.",
        "Channel Attention Is All You Need for Video Frame Interpolation",
    ),
    "huang2022": (
        'Z. Huang, T. Zhang, W. Heng, B. Shi, and S. Zhou, "Real-time intermediate flow '
        'estimation for video frame interpolation," in <i>Proc. Eur. Conf. Comput. Vis. '
        "(ECCV)</i>, 2022, pp. 624&ndash;642.",
        "Real-Time Intermediate Flow Estimation for Video Frame Interpolation",
    ),
    "kubas2021": (
        'M. Kubas and G. Sarwas, "FastRIFE: Optimization of real-time intermediate flow '
        'estimation for video frame interpolation," arXiv:2105.13482, 2021.',
        "FastRIFE: Optimization of Real-Time Intermediate Flow Estimation for Video Frame Interpolation",
    ),
    "kong2022": (
        'L. Kong <i>et al.</i>, "IFRNet: Intermediate feature refine network for efficient '
        'frame interpolation," in <i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. '
        "(CVPR)</i>, 2022, pp. 1959&ndash;1968.",
        "IFRNet: Intermediate Feature Refine Network for Efficient Frame Interpolation",
    ),
    "reda2022": (
        "F. Reda, J. Kontkanen, E. Tabellion, D. Sun, C. Pantofaru, and B. Curless, "
        '"FILM: Frame interpolation for large motion," in <i>Proc. Eur. Conf. Comput. '
        "Vis. (ECCV)</i>, 2022.",
        "FILM: Frame Interpolation for Large Motion",
    ),
    "sim2021": (
        'H. Sim, J. Oh, and M. Kim, "XVFI: eXtreme video frame interpolation," in '
        "<i>Proc. IEEE/CVF Int. Conf. Comput. Vis. (ICCV)</i>, 2021, "
        "pp. 14469&ndash;14478.",
        "XVFI: eXtreme Video Frame Interpolation",
    ),
    "lu2022": (
        'L. Lu, R. Wu, H. Lin, J. Lu, and J. Jia, "Video frame interpolation with '
        'transformer," in <i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. '
        "(CVPR)</i>, 2022, pp. 3522&ndash;3532.",
        "Video Frame Interpolation with Transformer",
    ),
    "zhang2023": (
        'G. Zhang, Y. Zhu, H. Wang, Y. Chen, G. Wu, and L. Wang, "Extracting motion and '
        'appearance via inter-frame attention for efficient video frame interpolation," '
        "in <i>Proc. IEEE/CVF Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, 2023, "
        "pp. 5682&ndash;5692.",
        "Extracting Motion and Appearance via Inter-Frame Attention for Efficient Video Frame Interpolation",
    ),
    "li2023": (
        'Z. Li, Z.-L. Zhu, L.-H. Han, Q. Hou, C.-L. Guo, and M.-M. Cheng, "AMT: All-pairs '
        'multi-field transforms for efficient frame interpolation," in <i>Proc. IEEE/CVF '
        "Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, 2023, pp. 9801&ndash;9810.",
        "AMT: All-Pairs Multi-Field Transforms for Efficient Frame Interpolation",
    ),
    "danier2024": (
        'D. Danier, F. Zhang, and D. Bull, "LDMVFI: Video frame interpolation with latent '
        'diffusion models," in <i>Proc. AAAI Conf. Artif. Intell.</i>, vol. 38, no. 2, '
        "2024, pp. 1472&ndash;1480.",
        "LDMVFI: Video Frame Interpolation with Latent Diffusion Models",
    ),
    "vandal2021": (
        'T. J. Vandal and R. R. Nemani, "Temporal interpolation of geostationary satellite '
        'imagery with optical flow," <i>IEEE Trans. Neural Netw. Learn. Syst.</i>, '
        "vol. 34, no. 7, pp. 3245&ndash;3254, 2023.",
        "Temporal Interpolation of Geostationary Satellite Imagery With Optical Flow",
    ),
    "seo2023": (
        'M. Seo <i>et al.</i>, "Intermediate and future frame prediction of geostationary '
        'weather satellite imagery with warp and refine network," arXiv:2303.04405, 2023.',
        "Intermediate and Future Frame Prediction of Geostationary Weather Satellite Imagery With Warp and Refine Network",
    ),
    "jaderberg2015": (
        'M. Jaderberg, K. Simonyan, A. Zisserman, and K. Kavukcuoglu, "Spatial '
        'transformer networks," in <i>Adv. Neural Inf. Process. Syst. (NeurIPS)</i>, '
        "vol. 28, 2015, pp. 2017&ndash;2025.",
        "Spatial Transformer Networks",
    ),
    # --- Network design, training and software -------------------------------------------
    "ronneberger2015": (
        'O. Ronneberger, P. Fischer, and T. Brox, "U-Net: Convolutional networks for '
        'biomedical image segmentation," in <i>Proc. Med. Image Comput. Comput.-Assist. '
        "Interv. (MICCAI)</i>, LNCS 9351, 2015, pp. 234&ndash;241.",
        "U-Net: Convolutional Networks for Biomedical Image Segmentation",
    ),
    "he2016": (
        'K. He, X. Zhang, S. Ren, and J. Sun, "Deep residual learning for image '
        'recognition," in <i>Proc. IEEE Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, '
        "2016, pp. 770&ndash;778.",
        "Deep Residual Learning for Image Recognition",
    ),
    "loshchilov2019": (
        'I. Loshchilov and F. Hutter, "Decoupled weight decay regularization," in '
        "<i>Proc. Int. Conf. Learn. Represent. (ICLR)</i>, 2019.",
        "Decoupled Weight Decay Regularization",
    ),
    "loshchilov2017": (
        'I. Loshchilov and F. Hutter, "SGDR: Stochastic gradient descent with warm '
        'restarts," in <i>Proc. Int. Conf. Learn. Represent. (ICLR)</i>, 2017.',
        "SGDR: Stochastic Gradient Descent with Warm Restarts",
    ),
    "charbonnier1994": (
        'P. Charbonnier, L. Blanc-F&eacute;raud, G. Aubert, and M. Barlaud, "Two '
        'deterministic half-quadratic regularization algorithms for computed imaging," in '
        "<i>Proc. IEEE Int. Conf. Image Process. (ICIP)</i>, vol. 2, 1994, "
        "pp. 168&ndash;172.",
        "Two deterministic half-quadratic regularization algorithms for computed imaging",
    ),
    "perez2018": (
        'E. Perez, F. Strub, H. de Vries, V. Dumoulin, and A. Courville, "FiLM: Visual '
        'reasoning with a general conditioning layer," in <i>Proc. AAAI Conf. Artif. '
        "Intell.</i>, vol. 32, no. 1, 2018.",
        "FiLM: Visual Reasoning with a General Conditioning Layer",
    ),
    "paszke2019": (
        'A. Paszke <i>et al.</i>, "PyTorch: An imperative style, high-performance deep '
        'learning library," in <i>Adv. Neural Inf. Process. Syst. (NeurIPS)</i>, vol. 32, '
        "2019, pp. 8024&ndash;8035.",
        "PyTorch: An Imperative Style, High-Performance Deep Learning Library",
    ),
    "bradski2000": (
        'G. Bradski, "The OpenCV library," <i>Dr. Dobb&rsquo;s J. Softw. Tools</i>, 2000.',
        None,
    ),
    "vanderwalt2014": (
        'S. van der Walt <i>et al.</i>, "scikit-image: Image processing in Python," '
        "<i>PeerJ</i>, vol. 2, Art. no. e453, 2014.",
        "scikit-image: image processing in Python",
    ),
    # --- Image quality metrics ------------------------------------------------------------
    "wang2004": (
        'Z. Wang, A. C. Bovik, H. R. Sheikh, and E. P. Simoncelli, "Image quality '
        'assessment: From error visibility to structural similarity," <i>IEEE Trans. '
        "Image Process.</i>, vol. 13, no. 4, pp. 600&ndash;612, 2004.",
        "Image quality assessment: from error visibility to structural similarity",
    ),
    "zhang2018": (
        'R. Zhang, P. Isola, A. A. Efros, E. Shechtman, and O. Wang, "The unreasonable '
        'effectiveness of deep features as a perceptual metric," in <i>Proc. IEEE/CVF '
        "Conf. Comput. Vis. Pattern Recognit. (CVPR)</i>, 2018, pp. 586&ndash;595.",
        "The Unreasonable Effectiveness of Deep Features as a Perceptual Metric",
    ),
    # --- Uncertainty and calibration -------------------------------------------------------
    "nix1994": (
        'D. A. Nix and A. S. Weigend, "Estimating the mean and variance of the target '
        'probability distribution," in <i>Proc. IEEE Int. Conf. Neural Netw. (ICNN)</i>, '
        "vol. 1, 1994, pp. 55&ndash;60.",
        "Estimating the mean and variance of the target probability distribution",
    ),
    "kendall2017": (
        'A. Kendall and Y. Gal, "What uncertainties do we need in Bayesian deep learning '
        'for computer vision?" in <i>Adv. Neural Inf. Process. Syst. (NeurIPS)</i>, '
        "vol. 30, 2017, pp. 5574&ndash;5584.",
        "What Uncertainties Do We Need in Bayesian Deep Learning for Computer Vision?",
    ),
    "lakshminarayanan2017": (
        'B. Lakshminarayanan, A. Pritzel, and C. Blundell, "Simple and scalable predictive '
        'uncertainty estimation using deep ensembles," in <i>Adv. Neural Inf. Process. '
        "Syst. (NeurIPS)</i>, vol. 30, 2017, pp. 6402&ndash;6413.",
        "Simple and Scalable Predictive Uncertainty Estimation using Deep Ensembles",
    ),
    "gal2016": (
        'Y. Gal and Z. Ghahramani, "Dropout as a Bayesian approximation: Representing '
        'model uncertainty in deep learning," in <i>Proc. Int. Conf. Mach. Learn. '
        "(ICML)</i>, 2016, pp. 1050&ndash;1059.",
        "Dropout as a Bayesian Approximation: Representing Model Uncertainty in Deep Learning",
    ),
    "guo2017": (
        'C. Guo, G. Pleiss, Y. Sun, and K. Q. Weinberger, "On calibration of modern neural '
        'networks," in <i>Proc. Int. Conf. Mach. Learn. (ICML)</i>, 2017, '
        "pp. 1321&ndash;1330.",
        "On Calibration of Modern Neural Networks",
    ),
    "kuleshov2018": (
        'V. Kuleshov, N. Fenner, and S. Ermon, "Accurate uncertainties for deep learning '
        'using calibrated regression," in <i>Proc. Int. Conf. Mach. Learn. (ICML)</i>, '
        "2018.",
        "Accurate Uncertainties for Deep Learning Using Calibrated Regression",
    ),
    "levi2022": (
        'D. Levi, L. Gispan, N. Giladi, and E. Fetaya, "Evaluating and calibrating '
        'uncertainty prediction in regression tasks," <i>Sensors</i>, vol. 22, no. 15, '
        "Art. no. 5540, 2022.",
        "Evaluating and Calibrating Uncertainty Prediction in Regression Tasks",
    ),
    "gneiting2007": (
        'T. Gneiting and A. E. Raftery, "Strictly proper scoring rules, prediction, and '
        'estimation," <i>J. Amer. Statist. Assoc.</i>, vol. 102, no. 477, '
        "pp. 359&ndash;378, 2007.",
        "Strictly Proper Scoring Rules, Prediction, and Estimation",
    ),
    "seitzer2022": (
        'M. Seitzer, A. Tavakoli, D. Antic, and G. Martius, "On the pitfalls of '
        'heteroscedastic uncertainty estimation with probabilistic neural networks," in '
        "<i>Proc. Int. Conf. Learn. Represent. (ICLR)</i>, 2022.",
        "On the Pitfalls of Heteroscedastic Uncertainty Estimation with Probabilistic Neural Networks",
    ),
    # --- Evaluation practice and statistics ---------------------------------------------------
    "kapoor2023": (
        'S. Kapoor and A. Narayanan, "Leakage and the reproducibility crisis in '
        'machine-learning-based science," <i>Patterns</i>, vol. 4, no. 9, Art. no. 100804, '
        "2023.",
        "Leakage and the reproducibility crisis in machine-learning-based science",
    ),
    "kaufman2011": (
        'S. Kaufman, S. Rosset, and C. Perlich, "Leakage in data mining: Formulation, '
        'detection, and avoidance," in <i>Proc. 17th ACM SIGKDD Int. Conf. Knowl. Discov. '
        "Data Min. (KDD)</i>, 2011, pp. 556&ndash;563.",
        "Leakage in data mining: Formulation, detection, and avoidance",
    ),
    "recht2019": (
        'B. Recht, R. Roelofs, L. Schmidt, and V. Shankar, "Do ImageNet classifiers '
        'generalize to ImageNet?" in <i>Proc. Int. Conf. Mach. Learn. (ICML)</i>, 2019, '
        "pp. 5389&ndash;5400.",
        "Do ImageNet Classifiers Generalize to ImageNet?",
    ),
    "roberts2017": (
        'D. R. Roberts <i>et al.</i>, "Cross-validation strategies for data with temporal, '
        'spatial, hierarchical, or phylogenetic structure," <i>Ecography</i>, vol. 40, '
        "no. 8, pp. 913&ndash;929, 2017.",
        "Cross-validation strategies for data with temporal, spatial, hierarchical, or phylogenetic structure",
    ),
    "bergmeir2012": (
        'C. Bergmeir and J. M. Ben&iacute;tez, "On the use of cross-validation for time '
        'series predictor evaluation," <i>Inf. Sci.</i>, vol. 191, pp. 192&ndash;213, '
        "2012.",
        "On the use of cross-validation for time series predictor evaluation",
    ),
    "kunsch1989": (
        'H. R. K&uuml;nsch, "The jackknife and the bootstrap for general stationary '
        'observations," <i>Ann. Statist.</i>, vol. 17, no. 3, pp. 1217&ndash;1241, 1989.',
        "The Jackknife and the Bootstrap for General Stationary Observations",
    ),
    "efron1979": (
        'B. Efron, "Bootstrap methods: Another look at the jackknife," <i>Ann. '
        "Statist.</i>, vol. 7, no. 1, pp. 1&ndash;26, 1979.",
        "Bootstrap Methods: Another Look at the Jackknife",
    ),
    "nosek2018": (
        'B. A. Nosek, C. R. Ebersole, A. C. DeHaven, and D. T. Mellor, "The '
        'preregistration revolution," <i>Proc. Natl. Acad. Sci. USA</i>, vol. 115, '
        "no. 11, pp. 2600&ndash;2606, 2018.",
        "The preregistration revolution",
    ),
    "bouthillier2021": (
        'X. Bouthillier <i>et al.</i>, "Accounting for variance in machine learning '
        'benchmarks," in <i>Proc. Mach. Learn. Syst. (MLSys)</i>, vol. 3, 2021.',
        "Accounting for Variance in Machine Learning Benchmarks",
    ),
}
