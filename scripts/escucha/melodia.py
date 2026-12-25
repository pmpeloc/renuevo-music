"""Acordes a partir de la voz sola, para lo que se canta sin instrumento.

La melodía no trae un único acompañamiento: se eligen, entre los seis acordes del tono, los que contienen las notas cantadas.
"""
import librosa, numpy as np

MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])  # Krumhansl
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
STEP = .1  # semitonos
BINS = int(12 / STEP)


def sung_notes(vocals, rate):
    """Altura en semitonos cada 10 ms, y NaN donde no hay una nota firme."""
    y = librosa.resample(vocals, orig_sr=rate, target_sr=16000)
    pitch, _, sure = librosa.pyin(y, fmin=90, fmax=700, sr=16000, frame_length=1024, hop_length=160)
    pitch = librosa.hz_to_midi(pitch)
    pitch[(sure < .1) | np.isnan(pitch)] = np.nan
    return pitch


def histogram(pitch):
    h = np.bincount((np.round(pitch[~np.isnan(pitch)] / STEP).astype(int)) % BINS, minlength=BINS).astype(float)
    kernel = np.exp(-.5 * (np.arange(-6, 7) * STEP / .25) ** 2)
    return np.convolve(np.r_[h[-6:], h, h[:6]], kernel, 'same')[6:-6]


def in_tune(pitch, seconds=9):
    """Sin instrumento la afinación se corre de a poco: endereza cada tramo contra lo que se venía cantando."""
    size, out, so_far, moved, moves = int(seconds * 100), pitch.copy(), None, 0, []
    for a in range(0, len(pitch), size):
        part = pitch[a:a + size]
        h = histogram(part)
        if so_far is not None and h.sum() > 100:
            near = range(moved - 5, moved + 6)
            moved = max(near, key=lambda k: np.dot(np.roll(h, k), so_far) - 1e-3 * abs(k - moved) * h.sum())
        out[a:a + size] = part + moved * STEP
        moves += [moved] * int(np.sum(~np.isnan(part)))
        so_far = np.roll(h, moved) + (0 if so_far is None else .8 * so_far)
    return out - STEP * np.median(moves or [0])  # vale la afinación de la mayor parte, no la del comienzo


def tune_key(pitch):
    """(corrimiento en semitonos, tónica, es menor)."""
    h = histogram(pitch)
    best = None
    for shift in range(-5, 5):
        chroma = np.roll(h, shift)[::int(1 / STEP)]
        for minor, shape in ((False, MAJOR), (True, MINOR)):
            for tonic in range(12):
                fit = np.corrcoef(np.roll(shape, tonic), chroma)[0, 1] + .15 * chroma.sum() / (h.max() * 6 + 1e-9) - .03 * minor
                if best is None or fit > best[0]:
                    best = (fit, shift * STEP, tonic, minor)
    return best[1:]


def by_beat(pitch, shift, beats):
    """Cuánto se canta cada una de las 12 notas en cada pulso, y desde un pulso antes, más flojo."""
    out = np.zeros((len(beats) - 1, 12))
    for i, (a, z) in enumerate(zip(beats[:-1], beats[1:])):
        p = pitch[int(a * 100):int(z * 100)]
        p = np.round(p[~np.isnan(p)] + shift).astype(int) % 12
        out[i] = np.bincount(p, minlength=12) / max(1, int((z - a) * 100))
    return out


def scores(notes, tonic, minor, place, bar):
    """Puntaje de los 24 acordes (mayor y menor de cada nota) en cada pulso, con los del tono y según el lugar del compás."""
    home = (tonic + 3) % 12 if minor else tonic
    out = np.full((len(notes), 24), -9.)
    own = {(home, 0): .1, ((home + 9) % 12, 1): .06, ((home + 5) % 12, 0): .06, ((home + 7) % 12, 0): .06, ((home + 2) % 12, 1): 0, ((home + 4) % 12, 1): -.04}
    if minor:
        own[(tonic, 1)], own[(home, 0)] = .1, .06
    for (root, kind), usual in own.items():
        tones = [root, (root + 4 - kind) % 12, (root + 7) % 12]
        inside = notes[:, tones].sum(1)
        out[:, 2 * root + kind] = 4 * (inside - .9 * (notes.sum(1) - inside)) + usual + .3 * notes[:, root]
    return out
