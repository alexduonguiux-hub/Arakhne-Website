#!/usr/bin/env python3
"""Cuts the sounds of the site out of real recordings (public/sounds/). Needs numpy and ffmpeg.

    npm pack game-sound-effects@0.2.6 && tar -xzf game-sound-effects-0.2.6.tgz
    python3 scripts/sounds.py package/public/sounds

Everything in that folder is CC0; public/sounds/CREDITS.md says who recorded what.
"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np

SOURCE, OUT, RATE = Path(sys.argv[1]) / 'opengameart', Path(__file__).parent.parent / 'public/sounds', 44100

def read(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', SOURCE / f'{name}.mp3', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

def above(x, hz, soft=0.35):
    """Without what lies below `hz`: the rumble of the room."""
    f, s = np.fft.rfftfreq(len(x), 1 / RATE), np.fft.rfft(x)
    return np.fft.irfft(s * np.clip((np.maximum(f, 1) / hz - 1) / soft + 1, 0, 1), len(x))

def cut(x, start, long, rise=0.004, fall=0.3):
    x = x[int(start * RATE):int((start + long) * RATE)].copy(); a, b = int(rise * RATE), int(fall * long * RATE)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return x

def level(x, peak): return x / np.abs(x).max() * peak

def save(name, x, rate=None):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    if rate is None:
        with wave.open(str(OUT / f'{name}.wav'), 'wb') as w: w.setparams((1, 2, RATE, 0, 'NONE', '')); w.writeframes(pcm)
    else: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', rate, '-map_metadata', '-1', OUT / f'{name}.mp3'], input=pcm, check=True)

def ticks(x, count, long=0.04, gap=0.03):
    """The clearest single ticks in a recording, each `long` seconds."""
    n, found = int(0.002 * RATE), []
    env = np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same')); before = np.convolve(env, np.ones(6 * n) / (6 * n), 'same')
    rise = env[2 * n:] / (before[:-2 * n] + 1e-3)
    for i in np.argsort(-rise * env[2 * n:] ** 0.5):
        if n < i < len(x) - int(long * RATE) and all(abs(i - j) > gap * RATE for j in found): found.append(i)
        if len(found) == count: break
    return [level(cut(x, i / RATE, long, 0.001, 0.7), 0.7) for i in sorted(found)]

# Claws: single ticks out of crackling paper and thin twigs, twelve of 40 ms one after another.
save('claws', np.concatenate(ticks(above(read('paper-4'), 900), 5) + ticks(above(read('twig_snap-2'), 1500), 4) + ticks(above(read('paper-1'), 700), 3)))
# Silk running out: short rustles of dry leaves, and a page.
for n, (name, start, long) in enumerate([('leaves-3', 0.02, 0.4), ('leaves-5', 0.42, 0.42), ('page_turn-2', 0.2, 0.32)]): save(f'silk-{n + 1}', level(cut(above(read(name), 1400), start, long, 0.02, 0.6), 0.6), '96k')
# Silk rubbing on silk, to be looped.
save('rustle', np.concatenate([level(cut(above(read(name), 900), 0.05, long, 0.15, 0.12), 0.6) for name, long in [('leaves-4', 1.95), ('leaves-2', 1.6)]]), '80k')
# The thread, bitten through; air; crickets, without the steady whine at 2.2 kHz behind them.
twig = above(read('twig_snap-1'), 1200); hit = np.argmax(np.abs(twig)) / RATE
save('snap', level(cut(twig, max(0, hit - 0.006), 0.13, 0.001, 0.8), 0.8), '96k')
save('air', level(cut(read('whoosh-1'), 0, 2.4, 0.25, 0.7), 0.6), '80k')
save('night', level(cut(above(read('crickets-2'), 3300), 0.5, 13.5, 0.3, 0.03), 0.6), '64k')
