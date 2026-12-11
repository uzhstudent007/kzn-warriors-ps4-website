# Ten years out of poverty? (PS4 website, KZN-Warriors)

An interactive website on Banerjee, Duflo and Sharma (2021), "Long-Term Effects of the Targeting the Ultra Poor Program", *American Economic Review: Insights* 3(4): 471–486. It was built for Problem Set 4 of Empirical Methods (22MO0010), University of Zurich, HS 2026.

**Live website:** https://uzhstudent007.github.io/kzn-warriors-ps4-website/

The website has six tabs:
- a paper summary
- the study design
- the main results, with our replication of Table 1 (column 4) and Figure 1 (panel C)
- a robustness lab with five interactive settings
- three exam-style questions with model answers
- notes on data and code

## Folder structure

```
index.html                    the website (all six tabs)
src/styles.css                layout and typography
src/scripts/app.js            tabs, charts, tooltips and the robustness lab
src/scripts/build_results.py  computes every number on the site from the raw data
src/data/results.json         output of build_results.py
src/data/results.js           the same data, loaded by index.html
```

## How to reproduce the numbers

1. Download the authors' replication package from openICPSR: https://doi.org/10.3886/E130362V2. It is not included in this repository, as the course instructions require.
2. Install Python 3.10+ with `numpy`, `pandas` and `scipy`.
3. From the repository root, run `python src/scripts/build_results.py path/to/130362-V2.zip`. The script also accepts the path of `Data/TUP_HH_Combined.dta` directly.

The script first checks that it reproduces our Problem Set 3 results: Table 1, column 4 of the paper, and our winsorisation extension at 0%, 1% and 5%. If any number differs, it stops. It then estimates all specifications of the robustness lab and the numbers used in the exam-style questions, and writes both files in `src/data/`.

## How to view the site

Open `index.html` in a browser. No server or build step is needed. The site is published with GitHub Pages from the root of the `main` branch.

## Related repository

Our Problem Set 3 replication package (R code for the replication report): https://github.com/uzhstudent007/ps3-replication

## References

Banerjee, A., Duflo, E., & Sharma, G. (2021). Long-term effects of the Targeting the Ultra Poor program. *American Economic Review: Insights*, 3(4), 471–486. https://doi.org/10.1257/aeri.20200667

Banerjee, A., Duflo, E., & Sharma, G. (2021). Replication data for: Long-term effects of the Targeting the Ultra Poor program. openICPSR 130362, V2. https://doi.org/10.3886/E130362V2
