# IFNet ablation -- raw output of scripts/ifnet_ablation.py

```
seeds: [7, 1337, 2024]
A0 MAE margin over Farneback per seed: {1337: 0.0715, 2024: 0.078, 7: 0.0671}
delta (25% of mean margin): 0.0181 K

width   verdict: NON-INFERIOR  mean d = +0.0056 K
         seed  1337: d +0.0077 K [+0.0059, +0.0101]  n=160 weeks=8
         seed  2024: d +0.0029 K [+0.0019, +0.0039]  n=160 weeks=8
         seed     7: d +0.0062 K [+0.0049, +0.0080]  n=160 weeks=8
depth   verdict: NON-INFERIOR  mean d = +0.0041 K
         seed  1337: d +0.0014 K [+0.0002, +0.0034]  n=160 weeks=8
         seed  2024: d +0.0036 K [+0.0027, +0.0043]  n=160 weeks=8
         seed     7: d +0.0072 K [+0.0065, +0.0081]  n=160 weeks=8
scales  verdict: NON-INFERIOR  mean d = +0.0019 K
         seed  1337: d +0.0047 K [+0.0035, +0.0057]  n=160 weeks=8
         seed  2024: d -0.0025 K [-0.0034, -0.0018]  n=160 weeks=8
         seed     7: d +0.0036 K [+0.0020, +0.0051]  n=160 weeks=8

secondary -- best.pt validation PSNR at selection (dB):
   seed  1337: A0 39.825  width 39.796  depth 39.828  scales 39.813
   seed  2024: A0 40.577  width 40.536  depth 40.561  scales 40.573
   seed     7: A0 40.741  width 40.673  depth 40.698  scales 40.743
```
