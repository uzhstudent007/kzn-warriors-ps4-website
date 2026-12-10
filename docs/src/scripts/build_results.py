"""Compute every number shown on the KZN-Warriors PS4 website.

Usage:
    python src/scripts/build_results.py path/to/130362-V2.zip
    python src/scripts/build_results.py path/to/TUP_HH_Combined.dta

The raw data (Banerjee, Duflo and Sharma 2021, openICPSR project 130362, V2)
are NOT stored in this repository. Download them from
https://doi.org/10.3886/E130362V2 and pass the ZIP or the .dta file.

The script
  1. rebuilds the income index exactly as our PS3 code (replication.R,
     extension.R) does and checks that it reproduces our PS3 numbers;
  2. re-estimates the treatment effect under every combination of the
     choices a reader can make on the "Robustness lab" page;
  3. writes src/data/results.json and src/data/results.js (the same data,
     wrapped so the site also works when index.html is opened from disk).

Requires Python 3.10+, numpy, pandas, scipy.
"""

import json
import re
import sys
import zipfile
import tempfile
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src" / "data"
MEMBER = "Data/TUP_HH_Combined.dta"

WAVES = ["el1", "el2", "el3", "el4"]
LABELS = ["18 months", "3 years", "7 years", "10 years"]
LAST = [r"^el1_qa1p33_member_([1-9]|10)_income_", r"^el2_qa1p22_[1-9]_income_mem",
        r"^el3_qa1p19_([1-9]|10)_income_mem", r"^el4_a1_19_e_a_([1-9]|10)_earn"]
TYPICAL = [r"^el1_qa1p31_member_([1-9]|10)_income_", r"^el2_qa1p20_[1-9]_income_mem",
           r"^el3_qa1p17_([1-9]|10)_income_mem", r"^el4_a1_17_e_a_([1-9]|10)_earn"]
REMIT = ["", "el2_qa3p12_migrant", "el3_qa3p10_migrant", "el4_a3_10_mny_snt_"]
YEAR_COLS = ["el1_q4_year", "el2_q4_year", "el3_q4_year", "el4_calc_q1_visit_dt"]
REQUIRED = (["prano", "hhidasperpra", "village", "hamlet", "treatment"] + WAVES
            + [w + "_attrit" for w in WAVES[:3]] + YEAR_COLS + ["offerresultcat"])

# 2018 USD PPP conversion, identical to replication.R
YEAR_KEYS = [2007, 2008, 2009, 2010, 2011, 2014, 2015, 2016, 2017, 2018]
PPP = [12.13133083, 12.92885601, 13.60948427, 14.65316846, 15.10943462,
       16.99737108, 16.99611005, 17.52290794, 17.72917023, 17.72917023]
CPI = [207.342, 215.303, 214.537, 218.056, 224.939, 236.736,
       237.017, 240.007, 245.120, 250.089]
FACTOR = dict(zip(YEAR_KEYS, 250.089 / (np.array(PPP) * np.array(CPI))))

CAPS = [i / 100 for i in range(0, 11)]          # 0% ... 10% per tail
MEASURES = ["both", "earnings", "remittances"]   # what counts as income
# Our own robustness checks (PS3 extension = caps 0/1/5 %); everything else
# below is new for the website.


def load(path):
    path = Path(path)
    if path.suffix.lower() == ".zip":
        tmp = Path(tempfile.mkdtemp())
        with zipfile.ZipFile(path) as z:
            z.extract(MEMBER, tmp)
        path = tmp / MEMBER
    reader = pd.read_stata(path, iterator=True, convert_categoricals=False)
    cols = list(reader.variable_labels().keys())
    pats = ([f"^{r}$" for r in REQUIRED] + LAST + TYPICAL
            + ["^" + r for r in REMIT[1:]])
    keep = [c for c in cols if any(re.search(p, c, re.I) for p in pats)]
    raw = pd.read_stata(path, columns=keep, convert_categoricals=False,
                        convert_dates=False)
    raw.columns = [c.lower() for c in raw.columns]
    assert not raw.duplicated(["prano", "hhidasperpra"]).any()
    return raw


def winsorize(x, share):
    """Same rule as winsorize() in extension.R (type-1 order statistics)."""
    v = np.sort(x[~np.isnan(x)])
    n = len(v)
    k = int(np.floor(share * n + 1e-9))
    return np.clip(x, v[k], v[n - k - 1])


def zscore(x, treat, ref=None):
    """Standardise with the control group's mean and SD (of `ref`)."""
    ref = x if ref is None else ref
    c = ref[(treat == 0) & ~np.isnan(ref)]
    sd = c.std(ddof=1) if len(c) > 1 else np.nan
    if not np.isfinite(sd) or sd == 0:
        return np.full_like(x, np.nan)
    return (x - c.mean()) / sd


def row_mean(*cols):
    m = np.column_stack(cols)
    with np.errstate(all="ignore"):
        out = np.nanmean(m, axis=1)
    return out


def build_wave(raw, i, treat):
    w = WAVES[i]
    reported = (raw[w] == 1).to_numpy().copy()
    if i < 3:
        reported &= ~(raw[w + "_attrit"] == 1).to_numpy()
    year = raw[YEAR_COLS[i]].astype(str).str.strip()
    if i == 3:
        year = year.str.extract(r"(\d{4})$")[0]
    year = pd.to_numeric(year, errors="coerce")
    if i == 2:
        year = year.where(year != 2019, 2015)
    conv = year.map(FACTOR).fillna(1.0).to_numpy()

    def roster(pat):
        f = [c for c in raw.columns if re.search(pat, c)]
        assert f
        return raw[f].astype(float).sum(axis=1, min_count=0).to_numpy().copy() * conv

    paid_last = roster(LAST[i])
    paid_typ = roster(TYPICAL[i])
    remit = np.zeros(len(raw))
    if i > 0:
        f = [c for c in raw.columns if c.startswith(REMIT[i])]
        vals = raw[f].astype(float).copy()
        for c in set(f) & {REMIT[i] + str(k) for k in range(1, 7)}:
            vals.loc[vals[c] < 0, c] = np.nan
        remit = vals.sum(axis=1, min_count=0).to_numpy().copy() / 12 * conv
    for a in (paid_last, paid_typ, remit):
        a[~reported] = np.nan
    return dict(reported=reported, paid_last=paid_last,
                paid_typ=winsorize(paid_typ, .01), remit=remit)


def design(treat, fe, d=None):
    """Regressors: constant, treatment (or participation d) and hamlet dummies."""
    cols = [np.ones(len(treat)), (treat if d is None else d).astype(float)]
    names = ["const", "x"]
    if fe is not None:
        cats = pd.Categorical(fe)
        dummies = pd.get_dummies(cats, drop_first=True).to_numpy(float)
        cols += list(dummies.T)
    return np.column_stack(cols)


def ols_hc1(y, X, Z=None):
    """OLS (Z is None) or just-identified 2SLS with HC1 standard errors.

    Matches lm() + the hand-coded HC1 sandwich in replication.R."""
    keep = ~np.isnan(y) & ~np.isnan(X).any(axis=1)
    if Z is not None:
        keep &= ~np.isnan(Z).any(axis=1)
    y, X = y[keep], X[keep]
    Z = X if Z is None else Z[keep]
    # drop dummy columns that are empty in this sample
    nz = np.abs(Z).sum(axis=0) > 0
    nz[:2] = True
    X, Z = X[:, nz], Z[:, nz]
    n, k = X.shape
    ZX_inv = np.linalg.inv(Z.T @ X)
    b = ZX_inv @ (Z.T @ y)
    e = y - X @ b
    meat = (Z * e[:, None]).T @ (Z * e[:, None])
    V = (n / (n - k)) * ZX_inv @ meat @ ZX_inv.T
    se = float(np.sqrt(V[1, 1]))
    df = n - k
    t = stats.t.ppf(.975, df)
    return dict(b=float(b[1]), se=se, n=int(n), lo=float(b[1] - t * se),
                hi=float(b[1] + t * se),
                p=float(2 * stats.t.sf(abs(b[1] / se), df)))


def main(path):
    raw = load(path)
    treat = raw["treatment"].astype(int).to_numpy()
    vil = raw["village"].replace("", np.nan)
    ham = raw["hamlet"].replace("", np.nan)
    hamlet = np.where(vil.isna() | ham.isna(), None,
                      vil.astype(str) + "." + ham.astype(str))
    has_fe = hamlet != None  # noqa: E711
    take = raw["offerresultcat"].isin(
        ["Accepted", "Received asset from other beneficiary"]).to_numpy()
    take = (take & (treat == 1)).astype(float)

    waves = [build_wave(raw, i, treat) for i in range(4)]
    balanced = np.logical_and.reduce([w["reported"] for w in waves])

    # ---------- Part 1: reproduce PS3 (replication.R) ----------
    table1, income = [], {"control": [], "tup": []}
    for i, w in enumerate(waves):
        pl = winsorize(w["paid_last"], .01)
        idx = row_mean(zscore(pl, treat), zscore(w["remit"], treat))
        idx = zscore(idx, treat)
        X = design(treat, hamlet)
        X[~has_fe] = np.nan
        r = ols_hc1(idx, X)
        r["control_mean"] = float(np.nanmean(idx[treat == 0]))
        table1.append(r)
        inc = w["paid_typ"] + w["remit"]
        for g, key in ((0, "control"), (1, "tup")):
            x = inc[(treat == g) & ~np.isnan(inc)]
            h = stats.t.ppf(.975, len(x) - 1) * x.std(ddof=1) / np.sqrt(len(x))
            income[key].append(dict(mean=float(x.mean()), lo=float(x.mean() - h),
                                    hi=float(x.mean() + h), n=int(len(x))))

    ps3 = [(0.145, 0.075, 814), (0.172, 0.071, 875),
           (0.334, 0.070, 869), (0.264, 0.080, 885)]
    for r, (b, se, n) in zip(table1, ps3):
        assert abs(r["b"] - b) < 6e-4 and abs(r["se"] - se) < 6e-4 and r["n"] == n, r
    print("PS3 Table 1 (col. 4) reproduced:",
          [(round(r["b"], 3), round(r["se"], 3), r["n"]) for r in table1])

    # ---------- Part 2: robustness grid ----------
    grid = {}
    for i, w in enumerate(waves):
        ref_paid = winsorize(w["paid_last"], .01)
        remit_z = zscore(w["remit"], treat)
        ref_both = row_mean(zscore(ref_paid, treat), remit_z)
        ref_earn = zscore(ref_paid, treat)
        for cap in CAPS:
            paid_z = zscore(winsorize(w["paid_last"], cap), treat, ref_paid)
            series = {
                "both": zscore(row_mean(paid_z, remit_z), treat, ref_both),
                "earnings": zscore(paid_z, treat, ref_earn),
                "remittances": zscore(remit_z, treat),
            }
            for m in MEASURES:
                y = series[m]
                for fe in (True, False):
                    for samp in ("all", "balanced"):
                        yy = y.copy()
                        if samp == "balanced":
                            yy[~balanced] = np.nan
                        if fe:
                            yy[~has_fe] = np.nan
                        X = design(treat, hamlet if fe else None)
                        for est in ("itt", "late"):
                            key = f"{m}|{round(cap*100)}|{int(fe)}|{samp}|{est}"
                            if np.all(np.isnan(yy)) or (m == "remittances" and i == 0):
                                grid.setdefault(key, []).append(None)
                                continue
                            if est == "itt":
                                r = ols_hc1(yy, X)
                            else:
                                Xd = design(treat, hamlet if fe else None, d=take)
                                r = ols_hc1(yy, Xd, Z=X)
                            grid.setdefault(key, []).append(
                                {k: round(v, 4) if isinstance(v, float) else v
                                 for k, v in r.items()})

    # check the PS3 extension (extension.R) numbers
    ext = {0: [0.139, 0.161, 0.351, 0.273], 1: [0.145, 0.172, 0.334, 0.264],
           5: [0.129, 0.168, 0.303, 0.241]}
    for cap, bs in ext.items():
        got = [r["b"] for r in grid[f"both|{cap}|1|all|itt"]]
        assert all(abs(g - b) < 6e-4 for g, b in zip(got, bs)), (cap, got)
    print("PS3 extension (0/1/5 % caps) reproduced.")

    # ---------- Part 3: numbers for the exam-style questions (10 years) ----------
    w = waves[3]
    pl = winsorize(w["paid_last"], .01)
    y10 = zscore(row_mean(zscore(pl, treat), zscore(w["remit"], treat)), treat)

    def r2(y, X):
        keep = ~np.isnan(y) & ~np.isnan(X).any(axis=1)
        yy, XX = y[keep], X[keep]
        b = np.linalg.lstsq(XX, yy, rcond=None)[0]
        e = yy - XX @ b
        return float(1 - e @ e / ((yy - yy.mean()) @ (yy - yy.mean())))

    Xfe = design(treat, hamlet); Xfe[~has_fe] = np.nan
    Xno = design(treat, None)
    ybal = y10.copy(); ybal[~balanced] = np.nan
    cols = [("ols", y10, Xno, None), ("fe", y10, Xfe, None), ("bal", ybal, Xfe, None)]
    exam = {}
    for name, y, X, _ in cols:
        r = ols_hc1(y, X); r["r2"] = r2(y, X); exam[name] = r
    Xd = design(treat, hamlet, d=take); Xd[~has_fe] = np.nan
    exam["iv"] = ols_hc1(y10, Xd, Z=Xfe)
    # first stage: participation on the offer, same sample and fixed effects
    d_s = take.copy(); d_s[np.isnan(y10)] = np.nan
    fs = ols_hc1(d_s, Xfe); fs["F"] = (fs["b"] / fs["se"]) ** 2; exam["first"] = fs
    inc10 = w["paid_typ"] + w["remit"]
    ok = ~np.isnan(inc10)
    exam["desc"] = {
        "income": dict(n=int(ok.sum()), mean=float(inc10[ok].mean()), sd=float(inc10[ok].std(ddof=1)),
                       mn=float(inc10[ok].min()), mx=float(inc10[ok].max())),
        "offer": dict(n=int(ok.sum()), mean=float(treat[ok].mean()), sd=float(treat[ok].std(ddof=1))),
        "took": dict(n=int(ok.sum()), mean=float(take[ok].mean()), sd=float(take[ok].std(ddof=1))),
    }
    for g, name in ((0, "income_control"), (1, "income_offered")):
        x = inc10[ok & (treat == g)]
        exam["desc"][name] = dict(n=int(len(x)), mean=float(x.mean()), sd=float(x.std(ddof=1)),
                                  mn=float(x.min()), mx=float(x.max()))
    print("exam numbers:", {k: (round(v["b"], 3), round(v["se"], 3), v["n"]) for k, v in exam.items() if k != "desc"},
          "F =", round(fs["F"], 1))

    takeup = float(take[treat == 1].mean())
    out = dict(
        source="Banerjee, Duflo & Sharma (2021), AER: Insights 3(4); openICPSR 130362 V2",
        labels=LABELS, table1=table1, exam=exam, income=income, grid=grid,
        takeup=takeup, n_households=int(len(raw)),
        n_treat=int((treat == 1).sum()), n_control=int((treat == 0).sum()),
        n_balanced=int(balanced.sum()),
        reported=[int(w["reported"].sum()) for w in waves],
        reported_by_group=[[int((w["reported"] & (treat == g)).sum()) for g in (0, 1)]
                           for w in waves],
    )
    OUT.mkdir(parents=True, exist_ok=True)
    js = json.dumps(out, separators=(",", ":"))
    (OUT / "results.json").write_text(js)
    (OUT / "results.js").write_text("window.RESULTS=" + js + ";\n")
    print(f"take-up {takeup:.3f}; balanced panel {out['n_balanced']} households;"
          f" {len(grid)} specifications x 4 waves written to {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
