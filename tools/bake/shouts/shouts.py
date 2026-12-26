# The drivers' shouts: src/insults.json in, src/assets/shouts.m4a and
# src/shouts.json out. VoxPocket, a Khmer voice model, shouts every line in five
# designed voices (nobody real), and a separate speech recogniser writes down what
# it hears. A voice only gets the lines that come back exactly right; the others
# are null in src/shouts.json, and drivers with that voice never yell them.
#
#   python tools/bake/shouts/shouts.py <folder>
#
# The folder holds the two models from https://huggingface.co, and keeps the takes,
# so delete `takes/<line>_<voice>.npy` there to have one made again:
#   vox/  muyleanging/VoxPocket-TTS-Khmer: model.safetensors, audiovae.pth, *.json (3.6 GB)
#   asr/  Vagabond404/khmer-asr-sota: khmer_asr_int8.onnx as model.onnx, vocab.json (0.4 GB)
# Needs a Mac and voxcpm, torch, torchaudio, onnxruntime and soundfile.
import json, pathlib, subprocess, sys, tempfile, wave
import numpy as np, onnxruntime as ort

root, work = pathlib.Path(__file__).resolve().parents[3], pathlib.Path(sys.argv[1])
lines = json.loads((root / 'src/insults.json').read_text())
who = ['An old man, deep rough voice', 'A middle-aged man, loud rough voice', 'A young man, bright energetic voice', 'A heavy man, gruff low voice', 'A woman in her thirties, loud sharp voice']
# Each voice first says this, and then every line in the same tone: "Why are you
# late again? I have been waiting for ages!"
sample = 'ហេតុអ្វីបានជាអ្នកមកយឺតម្ដងទៀត? ខ្ញុំរង់ចាំយូរណាស់ហើយ!'
tries, rate, gap = 24, 24000, 0.25

vocab = json.loads((work / 'asr/vocab.json').read_text())
letters, blank = {i: c for c, i in vocab.items()}, vocab['[PAD]']
ears = ort.InferenceSession(str(work / 'asr/model.onnx'), providers=['CPUExecutionProvider'])

def resample(x, a, b):
    n, f = round(len(x) * b / a), np.fft.rfft(x)
    m = n // 2 + 1
    return np.fft.irfft(f[:m] if m <= len(f) else np.pad(f, (0, m - len(f))), n) * n / len(x)
def spelling(t):
    return ''.join(c for c in t if c in vocab and c != '|').replace('្ដ', '្ត')  # two spellings of one sound
def hear(x, r):
    x = np.concatenate([np.zeros(4800), resample(x, r, 16000), np.zeros(4800)])
    x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
    l = ears.run(None, {'input_values': x[None]})[0][0]
    return l - np.log(np.exp(l - l.max(1, keepdims=True)).sum(1, keepdims=True)) - l.max(1, keepdims=True)
def errors(l, text):
    """Letters wrong, as a share of the line."""
    best = l.argmax(1)
    a, b = spelling(''.join(letters[int(k)] for i, k in enumerate(best) if k != blank and (not i or k != best[i - 1]))), spelling(text)
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            q, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, q + (x != y))
    return d[-1] / len(b)
def doubt(l, text):
    """How unsure the recogniser is of exactly this line, per letter."""
    t = spelling(text)
    y = [blank] + [k for c in t for k in (vocab[c], blank)]
    a = np.full(len(y), -1e9)
    a[:2] = l[0, y[:2]]
    for f in l[1:]:
        b = a.copy()
        b[1:] = np.logaddexp(b[1:], a[:-1])
        for k in range(2, len(y)):
            if y[k] != blank and y[k] != y[k - 2]:
                b[k] = np.logaddexp(b[k], a[k - 2])
        a = b + f[y]
    return -float(np.logaddexp(a[-1], a[-2])) / len(t)

voice = None
def speak(text, seed, **more):
    global voice
    import torch, torchaudio, soundfile
    if voice is None:
        if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f, *a, **k: f  # gone from newer versions
        def load(path, *a, **k):
            x, r = soundfile.read(path, dtype='float32', always_2d=True)
            return torch.from_numpy(x.T.copy()), r
        torchaudio.load = load
        from voxcpm.core import VoxCPM
        voice = VoxCPM(str(work / 'vox'), enable_denoiser=False, optimize=False)
    torch.manual_seed(seed)
    x = voice.generate(text=text, cfg_value=[2.0, 2.6, 1.6][seed % 3], inference_timesteps=10, retry_badcase=False, **more)
    return np.asarray(x).squeeze().astype(np.float32), voice.tts_model.sample_rate

def choose(text, seed, **more):
    best, right = None, 0
    for s in range(tries):
        x, r = speak(text, seed + s, **more)
        if len(x) < 0.3 * r or abs(x).max() < 0.02: continue
        l = hear(x, r)
        score = (errors(l, text.split(')')[-1]), doubt(l, text.split(')')[-1]))
        right += score[0] == 0
        if best is None or score < best[0]: best = (score, x, r)
        if right == 2 or (not score[0] and score[1] < 0.1): break
    return best

def finish(x, r):
    """The same loudness for all, and no more: trimming the ends or squeezing the
    peaks made the recogniser miss words."""
    x = resample(x, r, rate)
    x[:120] *= np.linspace(0, 1, 120)
    x[-240:] *= np.linspace(1, 0, 240)
    x *= 0.2 / np.sqrt((x**2).mean())
    return np.where(abs(x) > 0.7, np.sign(x) * (0.7 + 0.25 * np.tanh((abs(x) - 0.7) / 0.25)), x)

(work / 'takes').mkdir(exist_ok=True)
out, cues, at, unsure = [], [], 0.0, []
for v, d in enumerate(who):
    ref, row = work / f'vox-out/ref{v}.wav', []
    if not ref.exists():
        import soundfile
        ref.parent.mkdir(exist_ok=True)
        _, x, r = choose(f'({d}, shouting, angry and upset tone){sample}', 100 * v, max_len=120)
        soundfile.write(ref, x, r)
    for i, line in enumerate(lines):
        take = work / f'takes/{i}_{v}.npy'
        if not take.exists():
            np.save(take, choose(line['km'], 1000 * i + 100 * v, prompt_wav_path=str(ref), prompt_text=sample, max_len=60)[1])
        x = finish(np.load(take).astype(float), 44100)
        wrong = errors(hear(x, rate), line['km'])
        if wrong:
            unsure.append(f'{line["en"]} voice {v}: {wrong:.0%} of letters')
            row.append(None)
            continue
        row.append([round(at, 3), round(len(x) / rate, 3)])
        out += [x, np.zeros(int(gap * rate))]
        at += len(x) / rate + int(gap * rate) / rate
    cues.append(row)
with tempfile.TemporaryDirectory() as tmp:
    with wave.open(tmp + '/a.wav', 'wb') as w:
        w.setparams((1, 2, rate, 0, 'NONE', ''))
        w.writeframes((np.concatenate(out) * 32767).astype('<i2').tobytes())
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '48000', '-q', '127', tmp + '/a.wav', root / 'src/assets/shouts.m4a'], check=True)
    # Once more on the finished file: compression costs a borderline clip its last letter.
    subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{rate}', root / 'src/assets/shouts.m4a', tmp + '/b.wav'], check=True)
    with wave.open(tmp + '/b.wav') as w:
        done = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768
for v, row in enumerate(cues):
    for i, c in enumerate(row):
        if c and errors(hear(done[int(c[0] * rate) : int((c[0] + c[1] + 0.05) * rate)], rate), lines[i]['km']):
            unsure.append(f'{lines[i]["en"]} voice {v}: after compression')
            row[i] = None
(root / 'src/shouts.json').write_text(json.dumps(cues) + '\n')
print(f'{len(who)} voices, {len(lines)} lines, {at:.1f} s, {(root / "src/assets/shouts.m4a").stat().st_size // 1024} kB')
print('Left out, not read back exactly:', *(unsure or ['none']), sep='\n  ')
