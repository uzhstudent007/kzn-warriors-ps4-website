# Ten years out of poverty? (PS4 website, KZN-Warriors)

An interactive website on Banerjee, Duflo and Sharma (2021), "Long-Term Effects of the Targeting the Ultra Poor Program", *American Economic Review: Insights* 3(4): 471–486. It was built for Problem Set 4 of Empirical Methods (22MO0010), University of Zurich, HS 2026.

## Folder structure

The website lives in the `docs/` folder of the repository, so it does not interfere with our Problem Set 3 replication files. GitHub Pages serves it from `main` / `docs`.

```
docs/
index.html                    the website (all six tabs)
src/styles.css                layout and typography
src/scripts/app.js            tabs, charts, tooltips and the robustness lab
src/scripts/build_results.py  computes every number on the site from the raw data
src/data/results.json         output of build_results.py
src/data/results.js           the same data, loaded by index.html
```

## How to reproduce the numbers

1. Download the authors' replication package from openICPSR: https://doi.org/10.3886/E130362V2. It is not included here, as the course instructions require.
2. Install Python 3.10+ with `numpy`, `pandas` and `scipy`.
3. From inside `docs/`, run `python src/scripts/build_results.py path/to/130362-V2.zip`. The script also accepts the path of `Data/TUP_HH_Combined.dta` directly.

The script first checks that it reproduces our Problem Set 3 results: Table 1, column 4 of the paper, and our winsorisation extension at 0%, 1% and 5%. If any number differs, it stops. Then it estimates all specifications of the robustness lab and writes both files in `src/data/`.

## How to view the site

Open `index.html` in a browser. No server or build step is needed. The site is published with GitHub Pages from the `docs/` folder of the `main` branch: https://uzhstudent007.github.io/ps3-replication/

## Data source

Banerjee, A., Duflo, E., & Sharma, G. (2021). Replication data for: Long-term effects of the Targeting the Ultra Poor program. openICPSR 130362, V2. https://doi.org/10.3886/E130362V2
