#!/usr/bin/env python3
"""Measure a Pop-up Atlas sound render (we cannot listen, so we count).

  python tools/audio/analyze.py FILE.wav [--json] [--floor -45]

Reports: peak dBFS (per channel), RMS dBFS (whole file and active parts), event onsets per second (mean, and max in any
1 s window), spectral centroid per onset (60 ms after it) and its spread in semitones (sigma, and the smallest step
between consecutive onsets), energy above 6 kHz (dB relative to the total, and the fraction).

Onsets: 5 ms RMS frames in dB of the signal above 300 Hz (the room tone lives below); an onset is a frame >= 7 dB above the minimum of the previous 30 ms, above the floor
(default: peak - 40 dB), with a 50 ms refractory period. Sub-flaps 20-40 ms behind a riffle's lead merge with it.
"""
import argparse, json, sys, wave
import numpy as np


def read_wav(path):
    with wave.open(path, 'rb') as w:
        sr, ch, sw, n = w.getframerate(), w.getnchannels(), w.getsampwidth(), w.getnframes()
        raw = w.readframes(n)
    if sw != 2:
        raise SystemExit('16-bit PCM only')
    x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    return sr, x.reshape(-1, ch)


def db(v):
    return 20 * np.log10(max(float(v), 1e-12))


def analyze(path, floor_rel=-40.0, refr_s=0.05):
    sr, x = read_wav(path)
    mono = x.mean(axis=1)
    dur = len(mono) / sr
    peak_ch = [db(np.abs(x[:, c]).max()) for c in range(x.shape[1])]
    rms = db(np.sqrt(np.mean(mono ** 2)))
    # framewise level of the paper band (> 300 Hz: every paper sound is high-passed there; the room tone sits below)
    Sp = np.fft.rfft(mono)
    fq = np.fft.rfftfreq(len(mono), 1 / sr)
    tone_rms = db(np.sqrt(np.sum(np.abs(Sp[(fq > 20) & (fq < 300)]) ** 2) * 2 / len(mono) ** 2))
    Sp[fq < 300] = 0
    paper = np.fft.irfft(Sp, len(mono))
    hop = int(0.005 * sr)
    nfr = len(mono) // hop
    fr = paper[: nfr * hop].reshape(nfr, hop)
    lev = 10 * np.log10(np.mean(fr ** 2, axis=1) + 1e-14)
    pk = lev.max()
    floor = pk + floor_rel
    look, refr = 6, max(1, int(round(refr_s / 0.005)))  # 30 ms back, refractory (default 50 ms)
    onsets, last = [], -999
    for i in range(look, nfr):
        if lev[i] < floor or i - last < refr:
            continue
        if lev[i] - lev[i - look:i].min() >= 7.0 and lev[i] >= lev[i - 1]:
            # walk to the local max within 10 ms
            j = i
            while j + 1 < nfr and j < i + 2 and lev[j + 1] > lev[j]:
                j += 1
            onsets.append(i)
            last = i
    ot = np.array(onsets) * hop / sr
    active = lev > floor
    rms_active = 10 * np.log10(np.mean(10 ** (lev[active] / 10))) if active.any() else -120
    # max onsets in any 1 s window
    mx = 0
    for k, t in enumerate(ot):
        mx = max(mx, int(np.sum((ot >= t) & (ot < t + 1.0))))
    # centroids
    win = int(0.06 * sr)
    hann = np.hanning(win)
    freqs = np.fft.rfftfreq(win, 1 / sr)
    band = (freqs >= 150) & (freqs <= 10000)
    cents, levels = [], []
    for t in ot:
        i0 = int(t * sr)
        seg = mono[i0:i0 + win]
        if len(seg) < win:
            break
        S = np.abs(np.fft.rfft(seg * hann)) ** 2
        c = float(np.sum(freqs[band] * S[band]) / (np.sum(S[band]) + 1e-20))
        cents.append(c)
        levels.append(db(np.abs(seg).max()))
    cents = np.array(cents)
    st = 12 * np.log2(cents / np.median(cents)) if len(cents) else np.array([])
    steps = np.abs(np.diff(st)) if len(st) > 1 else np.array([0.0])
    # HF energy over the whole file
    nfft = 1 << 15
    tot, hi, b610 = 0.0, 0.0, 0.0
    f = np.fft.rfftfreq(nfft, 1 / sr)
    for i in range(0, len(mono) - nfft, nfft):
        S = np.abs(np.fft.rfft(mono[i:i + nfft] * np.hanning(nfft))) ** 2
        tot += S.sum(); hi += S[f > 6000].sum(); b610 += S[(f > 6000) & (f < 10000)].sum()
    # RMS while walking with rises: the 1 s windows that hold at least one onset
    secs = sorted(set(int(t) for t in ot))
    rms_walk = db(np.sqrt(np.mean(np.concatenate([mono[k * sr:(k + 1) * sr] for k in secs]) ** 2))) if secs else -120
    hf_frac = hi / (tot + 1e-20)
    # a 40-onset "wave" window: the densest 40 consecutive onsets
    wave40 = None
    if len(st) >= 40:
        spans = [ot[k + 39] - ot[k] for k in range(len(st) - 39)]
        k = int(np.argmin(spans))
        wave40 = {'start_s': round(float(ot[k]), 2), 'span_s': round(float(spans[k]), 2), 'sigma_st': round(float(np.std(st[k:k + 40])), 2),
                  'min_step_st': round(float(np.abs(np.diff(st[k:k + 40])).min()), 2)}
    return {
        'file': path, 'sr': sr, 'channels': x.shape[1], 'duration_s': round(dur, 2),
        'peak_dbfs': [round(v, 2) for v in peak_ch], 'below_300hz_rms_dbfs': round(tone_rms, 1), 'rms_dbfs': round(rms, 2), 'rms_active_dbfs': round(float(rms_active), 2),
        'onsets': len(ot), 'onsets_per_s': round(len(ot) / dur, 2), 'onsets_max_1s': mx,
        'onset_peak_dbfs_median': round(float(np.median(levels)), 2) if levels else None,
        'onset_peak_dbfs_p75_p90': [round(float(np.percentile(levels, 75)), 2), round(float(np.percentile(levels, 90)), 2)] if levels else None,
        'centroid_hz_median': round(float(np.median(cents)), 1) if len(cents) else None,
        'centroid_hz_p10_p90': [round(float(np.percentile(cents, 10)), 1), round(float(np.percentile(cents, 90)), 1)] if len(cents) else None,
        'centroid_sigma_st': round(float(np.std(st)), 2) if len(st) else None,
        'consecutive_min_step_st': round(float(steps.min()), 3), 'consecutive_steps_under_0.1st': int(np.sum(steps < 0.1)),
        'wave40': wave40,
        'rms_walk_dbfs': round(rms_walk, 2), 'walk_seconds': len(secs),
        'band_6_10k_db': round(db(np.sqrt(b610 / (tot + 1e-20))), 1),
        'hf_above_6k_db': round(db(np.sqrt(hf_frac)), 1), 'hf_above_6k_frac': float(f'{hf_frac:.2e}'),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('wav'); ap.add_argument('--json', action='store_true'); ap.add_argument('--floor', type=float, default=-40.0); ap.add_argument('--refractory', type=float, default=0.05, help='s between onsets (0.25 = one per riffle)')
    o = ap.parse_args()
    r = analyze(o.wav, o.floor, o.refractory)
    if o.json:
        print(json.dumps(r, indent=1)); return
    for k, v in r.items():
        print(f'{k:>30}: {v}')


if __name__ == '__main__':
    main()
