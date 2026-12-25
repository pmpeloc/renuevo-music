"""armar.py <nombre> [alabanza|adoracion]: con los pulsos, la voz y los instrumentos separados arma tono, tempo, letra y acordes.

Lee <nombre>-beats.json, <nombre>-voz.json y ../audio/<nombre>-{bass,other,vocals,drums}.wav.
Escribe <nombre>-cancion.json: {key, bpm, meter, feel, body, beats, voice}. Es un borrador: siempre lo corrige una persona.
"""
import difflib, json, os, re, sys, unicodedata
import librosa, numpy as np, soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # con -I, Python no mira esta carpeta
import melodia  # noqa: E402

NOTES = 'C C# D Eb E F F# G Ab A Bb B'.split()
CHORDS = [(NOTES[r] + q, [(r + x) % 12 for x in iv], r) for r in range(12) for q, iv in (('', (0, 4, 7)), ('m', (0, 3, 7)))]
NAMES = [c[0] for c in CHORDS]
MAJOR = ((0, ''), (2, 'm'), (4, 'm'), (5, ''), (7, ''), (9, 'm'))  # los acordes propios de un tono mayor
INVENTED = re.compile(r'subt[ií]tul|amara\.org|gracias por ver|suscr[ií]b|www\.', re.I)  # lo que Whisper escribe donde no canta nadie
CHANGE = {'bar': 1.2, 'half': 3.5, 'beat': 6}  # lo que cuesta cambiar de acorde según dónde cae; medido contra 66 canciones revisadas a mano
# Cuánto se parece a un acorde lo que suena; por debajo, no hay instrumento y se usa la voz. La más baja de 66 con banda da 0,68; una rapeada, 0,66.
NO_CHORDS = .67
ALONE = .69  # lo mismo, para un tramo
BREATH = 1.0  # pulsos antes de la primera palabra en los que un acorde ya es de esa línea


def diatonic(tonic):
    return {NOTES[(tonic + s) % 12] + q for s, q in MAJOR}


def find_chords(chroma, bass, strong, extra=None):
    """Viterbi: un acorde por pulso. Cambiar cuesta `strong[i]`, y cuesta menos en el primer tiempo del compás."""
    score = np.zeros((len(chroma), len(CHORDS)))
    for j, (_, tones, root) in enumerate(CHORDS):
        shape = np.zeros(12)
        shape[tones] = 1 / 3**.5
        score[:, j] = chroma @ shape + .45 * bass[:, root]
    score *= 9
    if extra is not None:
        score += extra
    best, back = score[0].copy(), []
    for i in range(1, len(score)):
        change = best.max() - strong[i]
        back.append(np.where(best >= change, np.arange(len(CHORDS)), best.argmax()))
        best = np.maximum(best, change) + score[i]
    path = [int(best.argmax())]
    for step in back[::-1]:
        path.insert(0, int(step[path[0]]))
    return path


def find_key(path):
    """El tono cuyos acordes propios suenan más tiempo. Es menor solo con una seña clara: casi todas las del equipo son mayores."""
    names = [NAMES[p] for p in path]
    time = lambda n: names.count(n) / len(names)
    edge = lambda n: .12 * (names[0] == n) + .15 * (names[-1] == n)

    def score(t):
        major, minor = NOTES[t], NOTES[(t + 9) % 12] + 'm'
        # La tónica y la dominante mayor distinguen un tono de sus vecinos.
        return sum(map(time, diatonic(t))) + .35 * max(time(major), time(minor)) + .15 * time(NOTES[(t + 7) % 12]) + edge(major) + edge(minor)

    tonic = max(range(12), key=score)
    root = NOTES[(tonic + 9) % 12]
    leads = time(NOTES[(tonic + 4) % 12]) >= .04 and time(root + 'm') > time(NOTES[tonic])
    closes = names[0].rstrip('m') == names[-1].rstrip('m') == root
    return tonic, (root + 'm' if leads or closes else NOTES[tonic])


def plain(text):
    text = unicodedata.normalize('NFD', text.lower())
    return re.sub(r'[^a-zñ ]', '', ''.join(c for c in text if not unicodedata.combining(c))).strip()


def syllable(word, share):
    """Dónde cortar la palabra para que el acorde caiga al principio de una sílaba."""
    cuts = [m.start() + (len(m.group()) > 2) + (len(m.group()) == 2 and not re.match(r'[bcdfgpt][rl]|ch|ll|rr|qu|gu', m.group(), re.I)) for m in re.finditer(r'(?<=[aeiouáéíóúü])[^\Waeiouáéíóúü]+(?=[aeiouáéíóúü])', word, re.I)]
    return min([0] + cuts, key=lambda c: abs(c - share * len(word)))


def split_lines(segments, beat):
    """De las frases de Whisper a renglones que entren en un celular, cortando donde se respira."""
    lines = []
    for seg in segments:
        todo = [[list(w) for w in seg['w'] if re.search(r'\w', w[2])]]
        while todo:
            words = todo.pop(0)
            if not words:
                continue
            gaps = [words[i + 1][0] - words[i][1] for i in range(len(words) - 1)]
            long = len(' '.join(w[2] for w in words)) > 42
            if gaps and (max(gaps) > 2 * beat or (long and len(words) > 3)):
                middle = [g + (.6 * beat * (1 - abs(2 * (i + 1) / len(words) - 1)) if long else 0) for i, g in enumerate(gaps)]
                cut = int(np.argmax(middle)) + 1
                todo[:0] = [words[:cut], words[cut:]]
            else:
                lines.append(words)
    return lines


def name_parts(lines, bar):
    """Parte la letra donde se respira o donde cambia lo que se repite. Devuelve [(nombre, primera línea, última + 1)].

    El coro es lo que más vuelve con la misma letra; un verso que vuelve sigue siendo verso.
    """
    texts = [plain(' '.join(w[2] for w in line)) for line in lines]
    n = len(lines)
    alike = np.array([[difflib.SequenceMatcher(None, a, b).ratio() > .72 for b in texts] for a in texts])
    # Cuántas veces vuelve cada renglón, sin contar los de al lado: repetir enseguida una frase no hace un coro.
    times = [1 + sum(alike[i][j] and abs(i - j) > 2 for j in range(n)) for i in range(n)]
    gap = [9e9] + [lines[i][0][0] - lines[i - 1][-1][1] for i in range(1, n)]
    blocks = []
    for i in range(n):
        fresh = i and (times[i] >= 3) != (times[i - 1] >= 3) and i + 1 < n and (times[i + 1] >= 3) == (times[i] >= 3)
        if not blocks or gap[i] > 1.25 * bar or (fresh and len(blocks[-1]) > 1) or len(blocks[-1]) >= 8:
            blocks.append([i])
        else:
            blocks[-1].append(i)
    joined = []
    for block in blocks:  # un renglón suelto no es una parte, salvo que esté lejos de todo
        if joined and len(block) == 1 and gap[block[0]] < 2.5 * bar and len(joined[-1]) < 8:
            joined[-1] += block
        else:
            joined.append(block)
    # Grupos de partes con la misma letra.
    groups = []
    for block in joined:
        same = lambda g: np.mean([alike[i][g[0]].any() for i in block]) >= .5
        found = next((g for g in groups if same(g)), None)
        if found:
            found.append(block)
        else:
            groups.append([block])
    most = max((len(g) for g in groups), default=0)
    chorus = None
    if most > 1:
        best = [g for g in groups if len(g) == most]
        # Si empatan, el coro es el que entra después.
        chorus = best[-1] if len(best) < 3 else best[1]
    names, verse = {}, 0
    for g in groups:
        verse += g is not chorus
        for block in g:
            names[block[0]] = 'Coro' if g is chorus else f'Verso {verse}'
    return [(names[b[0]], b[0], b[-1] + 1) for b in joined]


def main(name, category=None):
    data = json.load(open(name + '-beats.json'))
    beats, downs = np.array(data['beats']), np.array(data['down'])
    audio = {}
    for stem in ('bass', 'other', 'vocals'):
        x, rate = sf.read(f'../audio/{name}-{stem}.wav', dtype='float32')
        audio[stem] = librosa.resample(x.mean(1), orig_sr=rate, target_sr=22050, res_type='soxr_qq')
    steps = np.diff(beats)
    beat = float(np.mean(steps[abs(steps / np.median(steps) - 1) < .15]))
    index = [int(np.argmin(abs(beats - d))) for d in downs]
    count = int(np.median(np.diff(index))) if len(index) > 2 else 4
    meter = 6 if count in (3, 6) else 4
    bar = beat * (count if count in (3, 6) else 4)
    beats = beats[index[0]:]
    if category == 'adoracion' and 60 / beat > 104 and meter == 4:
        beats, beat, bar = beats[::2], 2 * beat, 2 * bar  # en una lenta, el detector a veces cuenta al doble
    is_bar = np.array([np.min(abs(downs - t)) < .08 for t in beats])
    place = np.zeros(len(beats), int)
    for i in range(1, len(beats)):
        place[i] = 0 if is_bar[i] else place[i - 1] + 1
    half = 3 if meter == 6 else 2
    strong = np.array([CHANGE['bar'] if p % (2 * half) == 0 else CHANGE['half'] if p % half == 0 else CHANGE['beat'] for p in place])

    frames = librosa.time_to_frames(beats, sr=22050, hop_length=1024)
    chroma = librosa.feature.chroma_cqt(y=audio['other'] + audio['bass'], sr=22050, hop_length=1024, bins_per_octave=36, fmin=65.4, n_octaves=6)
    # Sin bajista, la pista del bajo es puro ruido: las notas graves se buscan en el teclado o la guitarra.
    has_bass = np.sqrt(np.mean(audio['bass'] ** 2)) > .1 * np.sqrt(np.mean(audio['other'] ** 2))
    if has_bass:
        low = librosa.feature.chroma_cqt(y=audio['bass'], sr=22050, hop_length=1024, fmin=32.7, n_octaves=3)
    else:
        low = librosa.feature.chroma_cqt(y=audio['other'], sr=22050, hop_length=1024, fmin=41.2, n_octaves=2, bins_per_octave=36)

    def by_beat(x):
        y = np.array([np.median(x[:, a:max(z, a + 1)], 1) for a, z in zip(frames[:-1], frames[1:])])
        return y / (np.linalg.norm(y, axis=1, keepdims=True) + 1e-6)

    chroma, low = by_beat(chroma), by_beat(low)
    if os.environ.get('ESCUCHA_MEDIR'):
        np.savez(name + '-rasgos.npz', chroma=chroma, low=low, place=place, half=half, beats=beats)
    shapes = np.array([[(1 / 3**.5) * (n in tones) for n in range(12)] for _, tones, _ in CHORDS])
    fits = (chroma @ shapes.T).max(1)
    fit = float(np.mean(fits))
    # Dónde se canta sin acompañamiento: lo que queda en la pista de instrumentos no forma acordes y suena mucho menos que la voz.
    loud = lambda x: np.array([np.mean(x[int(a * 22050):int(z * 22050)] ** 2) for a, z in zip(beats[:-1], beats[1:])])
    smooth = lambda x: np.convolve(np.pad(x, 8, 'edge'), np.ones(17) / 17, 'valid')
    alone = (smooth(fits) < ALONE) & (smooth(loud(audio['other']) + loud(audio['bass'])) < .2 * smooth(loud(audio['vocals'])))
    if fit < NO_CHORDS:
        alone[:] = True
    path = find_chords(chroma, low, strong)
    tonic, key = find_key(path if not alone.any() or alone.all() else [p for p, a in zip(path, alone) if not a])
    extra = None
    if alone.mean() > .05:
        pitch = melodia.in_tune(melodia.sung_notes(audio['vocals'], 22050))
        if alone.mean() > .5:
            shift, root, minor = melodia.tune_key(pitch)
        else:  # el resto de la canción ya dice el tono
            shift, root, minor = 0, NOTES.index(key.rstrip('m')), key.endswith('m')
        sung = melodia.scores(melodia.by_beat(pitch, shift, beats), root, minor, place, 2 * half)
        chroma[alone] = low[alone] = 0
        extra = np.where(alone[:, None], 3 * sung, 0)
        if alone.mean() > .5:
            tonic, key = (root + 3) % 12 if minor else root, NOTES[root] + ('m' if minor else '')
    # Segunda vuelta sabiendo el tono: a los acordes ajenos se les pide un poco más.
    own = diatonic(tonic)
    own = np.array([.9 if n in own else 0 for n in NAMES])
    path = find_chords(chroma, low, strong, own if extra is None else own + extra)
    if extra is None:
        tonic, key = find_key(path)

    level = lambda a, z: float(np.sqrt(np.mean(audio['vocals'][int(a * 22050):max(int(z * 22050), int(a * 22050) + 1)] ** 2) + 1e-12))
    segments = json.load(open(name + '-voz.json', encoding='utf8'))
    usual = np.median([level(s['a'], s['z']) for s in segments]) if segments else 1
    segments = [s for s in segments if s['w'] and not INVENTED.search(s['t']) and level(s['a'], s['z']) > .2 * usual and np.mean([w[3] for w in s['w']]) > .4]
    lines = [line for line in split_lines(segments, beat) if line[0][0] < beats[-1]]

    # Dónde empieza cada acorde, en pulsos.
    n = len(path)
    at = [i for i in range(n) if i == 0 or path[i] != path[i - 1]]
    beat_of = lambda t: int(np.clip(np.searchsorted(beats, t), 0, n - 1))
    for k, line in enumerate(lines):  # cada renglón muestra al menos un acorde
        start = line[0][0] - BREATH * beat
        end = lines[k + 1][0][0] - BREATH * beat if k + 1 < len(lines) else line[-1][1]
        if not any(start <= beats[i] < end for i in at):
            near = [i for i in range(n) if is_bar[i] and start <= beats[i] < end] or [beat_of(line[0][0])]
            at = sorted({*at, near[0]})
    # La app admite hasta 32 pulsos por acorde.
    limits, full = at + [n], []
    for a, z in zip(limits, limits[1:]):
        full += range(a, z, 16) if z - a > 32 else [a]
    at = full

    blocks, events = [], [(i, float(beats[i]), NAMES[path[i]]) for i in at]
    order, voice = [], {}

    def music(title, chords):
        rows = [chords[i:i + 4] for i in range(0, len(chords), 4)]
        blocks.append((title, [' '.join(f'[{c}]' for _, _, c in row) for row in rows]))
        order.extend(i for i, _, _ in chords)

    first = lines[0][0][0] if lines else 1e9
    before = [e for e in events if e[1] < first - BREATH * beat]
    events = events[len(before):]
    if before:
        music('Intro', before)
    for title, a, z in name_parts(lines, bar) if lines else []:
        rows = []
        for k in range(a, z):
            words = lines[k]
            stop = lines[k + 1][0][0] - BREATH * beat if k + 1 < len(lines) else 1e9
            mine = [e for e in events if e[1] < stop]
            events = events[len(mine):]
            sung = words[-1][1] + (.5 * bar if stop - words[-1][1] > 2.5 * bar else 1e9)
            after = [e for e in mine if e[1] >= sung]
            mine = mine[:len(mine) - len(after)]
            if mine:
                voice[len(order)] = round((mine[0][1] - words[0][0]) / beat * 4) / 4
            marks = {}
            for i, t, chord in mine:
                j = max([w for w in range(len(words)) if words[w][0] <= t + .35 * beat], default=0)
                start, end, word = words[j][:3]
                # Al empezar el renglón la voz suele adelantarse: el acorde es de esa palabra.
                cut = 0 if j == 0 and t < end or t <= start + .35 * beat else syllable(word, (t - start) / max(end - start, .05)) if t < end else len(word)
                marks.setdefault((j, cut), []).append(chord)
                order.append(i)
            text = ''
            for j, (_, _, word, *_) in enumerate(words):
                word = word.strip(' .,;:¡!¿?"«»-')
                word = word[:1].upper() + word[1:] if j == 0 else word
                piece, last = '', 0
                for cut in sorted(c for w, c in marks if w == j):
                    cut_at = min(cut, len(word))
                    piece += word[last:cut_at] + (' ' if cut_at == len(word) and cut_at else '') + ' '.join(f'[{c}]' for c in marks[(j, cut)])
                    last = cut_at
                text += (' ' if j else '') + piece + word[last:]
            rows.append(text)
            if after:
                blocks.append((title, rows)) if rows else None
                rows = []
                music('Final' if k + 1 == len(lines) else 'Interludio', after)
        if rows:
            blocks.append((title, rows))
    if not lines and events:
        music('Instrumental', events)

    limits = order + [n]
    body = '\n\n'.join('{%s}\n%s' % (title, '\n'.join(rows)) for title, rows in blocks) + '\n'
    bpm = round(float(np.clip(60 / beat, 40, 220)), 1)
    json.dump({'key': key, 'bpm': bpm, 'meter': meter, 'feel': 'drive' if bpm >= 100 and meter == 4 else 'steady', 'body': body,
               'beats': [z - a for a, z in zip(limits, limits[1:])], 'voice': voice, 'start': float(beats[0]),
               'times': [[float(beats[i]), NAMES[path[i]]] for i in order]}, open(name + '-cancion.json', 'w', encoding='utf8'), ensure_ascii=False)
    print(name, key, bpm, 'compás de', meter, len(lines), 'renglones', len(order), 'acordes', 'armonía %.2f, sin instrumento %.0f%%' % (fit, 100 * alone.mean()))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
