"""Render src/data/voiceLines.json to robot voice clips in public/voice/.

    pip install espeakng-loader      (and have ffmpeg on your PATH)
    python scripts/make-voices.py

Only needed when you change a line. The finished clips are committed, so
playing and building the game never needs Python.
"""

import ctypes
import json
import pathlib
import subprocess
import wave

import espeakng_loader

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voice"
LINES = json.loads((ROOT / "src/data/voiceLines.json").read_text(encoding="utf-8"))

# voice, words per minute, pitch, ffmpeg robot treatment
CAST = {
    "bit": ("en-us+m5", 168, 78, "vibrato=f=7:d=0.12,aecho=0.8:0.7:11:0.45,highpass=f=220,treble=g=3"),
    "juno": ("en+f3", 182, 62, "aecho=0.8:0.7:7|15:0.4|0.25,flanger=depth=2:speed=0.7,highpass=f=260"),
    "tug": ("en+m3", 138, 18, "aecho=0.8:0.75:16:0.45,bass=g=5,tremolo=f=32:d=0.35"),
    "kiln": ("en-us+m7", 112, 2, "asetrate=22050*0.82,aresample=22050,tremolo=f=24:d=0.5,aecho=0.8:0.8:28|75:0.5|0.3,bass=g=7"),
    "oracle": ("en+f2", 158, 48, "aecho=0.8:0.7:9:0.5,highpass=f=300,lowpass=f=4200"),
}

lib = ctypes.CDLL(espeakng_loader.get_library_path())
RATE = lib.espeak_Initialize(2, 0, espeakng_loader.get_data_path().encode(), 0)
if RATE <= 0:
    raise SystemExit("eSpeak NG could not start")

samples = bytearray()
Callback = ctypes.CFUNCTYPE(
    ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p
)


@Callback
def on_audio(data, count, _events):
    if data and count > 0:
        samples.extend(ctypes.string_at(data, count * 2))
    return 0


lib.espeak_SetSynthCallback(on_audio)
OUT.mkdir(parents=True, exist_ok=True)

for key, text in LINES.items():
    voice, speed, pitch, effects = CAST[key.split(".")[0]]
    samples.clear()
    if lib.espeak_SetVoiceByName(voice.encode()) != 0:
        raise SystemExit(f"unknown voice {voice}")
    lib.espeak_SetParameter(1, speed, 0)
    lib.espeak_SetParameter(3, pitch, 0)
    raw = text.encode()
    lib.espeak_Synth(raw, len(raw) + 1, 0, 0, 0, 1, None, None)
    lib.espeak_Synchronize()

    temp = OUT / "_raw.wav"
    with wave.open(str(temp), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(bytes(samples))
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(temp),
         "-af", f"{effects},loudnorm=I=-17:TP=-2,aresample=22050",
         "-ac", "1", "-b:a", "40k", str(OUT / f"{key}.mp3")],
        check=True,
    )
    temp.unlink()

print(f"{len(LINES)} clips written to {OUT}")
