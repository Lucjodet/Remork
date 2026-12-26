# The drivers' shouts: src/insults.json in, src/assets/shouts.m4a and
# src/shouts.json out. The voices are synthetic (Zio TTS, CC BY-SA 4.0) and speak
# calmly, so each clip is raised, brightened and squeezed until it carries.
# Needs a Mac, `pip install onnxruntime`, and zio-tts.onnx and vocab.json from
# https://huggingface.co/sombochea/zio-tts in the folder given as the argument:
#   python tools/bake/shouts/shouts.py <folder>
import json, pathlib, subprocess, sys, tempfile, wave
import numpy as np, onnxruntime as ort

root, model = pathlib.Path(__file__).resolve().parents[3], pathlib.Path(sys.argv[1])
vocab = json.loads((model / 'vocab.json').read_text())
lines, voices = json.loads((root / 'src/insults.json').read_text()), ['ddd_m-adt1-0002', 'ddd_m-adt1-0003', 'ddd_m-adt1-0004', 'ddd_m-adt2-0002', 'ddd_f-adt2-0002']
rate, lift, takes, gap = 24000, 1.14, 5, 0.25
ort.set_seed(11)
net = ort.InferenceSession(str(model / 'zio-tts.onnx'))

def speak(text, voice):
    ids = [vocab['blank_id']] * (2 * len(text) + 1)
    ids[1::2] = [vocab['char_to_id'][c] for c in text]
    return net.run(None, {
        'input': np.array([ids]), 'input_lengths': np.array([len(ids)]),
        'scales': np.array([0.75, lift / 0.95, 0.7], np.float32), 'sid': np.array([vocab['voices'][voice + '__neutral']]),
    })[0].squeeze().astype(float)

def shout(x):
    x = np.interp(np.arange(0, len(x) - 1, lift), np.arange(len(x)), x)  # higher, and shorter again
    f, s = np.fft.rfftfreq(len(x) * 2, 1 / rate), np.fft.rfft(x, len(x) * 2)
    # Less chest, more throat: what sets a shout apart from loud speech.
    db = -24 * np.clip((220 - f) / 120, 0, 1) + 11 * np.clip(np.log2(np.maximum(f, 1) / 700) / 1.6, 0, 1) - 9 * np.clip((f - 6500) / 3000, 0, 1)
    x = np.fft.irfft(s * 10 ** (db / 20))[: len(x)]
    level = np.sqrt(np.convolve(x**2, np.hanning(960) / np.hanning(960).sum(), 'same'))
    loud = level > level.max() * 0.06
    a, b = loud.argmax(), len(x) - loud[::-1].argmax()
    x, level = x[max(0, a - 240) : b + 600], level[max(0, a - 240) : b + 600]
    x = np.tanh(1.5 * x / np.maximum(level, level.max() * 0.12) ** 0.6 / level.max() ** 0.4)
    n = 200
    x[:n] *= np.linspace(0, 1, n)
    x[-600:] *= np.linspace(1, 0, 600)
    return 0.85 * x / abs(x).max()

out, cues, at = [], [], 0.0
for v in voices:
    row = []
    for line in lines:
        # The middle length of a few takes leaves out the odd stumble.
        x = shout(sorted((speak(line['spoken'], v) for _ in range(takes)), key=len)[takes // 2])
        row.append([round(at, 3), round(len(x) / rate, 3)])
        out += [x, np.zeros(int(gap * rate))]
        at += len(x) / rate + int(gap * rate) / rate
    cues.append(row)
with tempfile.TemporaryDirectory() as tmp:
    with wave.open(tmp + '/a.wav', 'wb') as w:
        w.setparams((1, 2, rate, 0, 'NONE', ''))
        w.writeframes((np.concatenate(out) * 32767).astype('<i2').tobytes())
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '40000', '-q', '127', tmp + '/a.wav', root / 'src/assets/shouts.m4a'], check=True)
(root / 'src/shouts.json').write_text(json.dumps(cues) + '\n')
print(f'{len(voices)} voices, {len(lines)} lines, {at:.1f} s, {(root / "src/assets/shouts.m4a").stat().st_size // 1024} kB')
