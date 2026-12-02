#!/usr/bin/env python3
"""Gemini speech (Google AI Studio) voice for video-voice. Called through the runner with a fixed argument list.

    tts_gemini.py --text-file T --out O.wav --voice "<VoiceName>[::<style>]" --speed 1.0 --seed 1 [--lang ar]

SENDS THE TEXT TO GOOGLE. It runs only after video-voice told the user how many characters would be sent and
the user agreed (voice.mjs --allow-network). The API key is read from the GEMINI_API_KEY environment variable
and never printed, written or put in an argument. Writes a 24 kHz mono 16-bit WAV and prints one JSON line
{"model": ..., "sampleRate": ...}. Speed and seed are not supported by the service and are ignored.
Voice: a Gemini voice name (for example Charon, Puck, Kore; add "@lite" for the lighter model) optionally followed by "::" and a delivery style
in plain words ("polite waiter, calm"). For Arabic the default style asks for natural Egyptian Arabic.
On HTTP 429 (the free tier allows about 3 requests a minute) it waits the time the service names, up to 3 times (not for a daily limit, which only resets later).
Exit codes: 0 ok, 2 bad arguments, 3 no key, 4 the service refused or failed.
"""
import argparse
import base64
import json
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.request

MODEL = "gemini-3.8-flash-tts"
LITE_MODEL = "gemini-3.8-flash-lite-tts"  # "Charon@lite": a lighter model with its own free quota
URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
VOICES = {
    "Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede", "Callirrhoe", "Autonoe", "Enceladus",
    "Iapetus", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar",
    "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia",
    "Sadaltager", "Sulafat",
}


def find_audio(node):
    """The first base64 audio item anywhere in the response."""
    if isinstance(node, dict):
        if node.get("type") == "audio" and isinstance(node.get("data"), str):
            return node["data"]
        for v in node.values():
            found = find_audio(v)
            if found:
                return found
    elif isinstance(node, list):
        for v in node:
            found = find_audio(v)
            if found:
                return found
    return None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--text-file", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--voice", required=True)
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--lang", default="")
    a = ap.parse_args()
    name, _, style = a.voice.partition("::")
    name, style = name.strip(), style.strip()
    name, _, tag = name.partition("@")
    model = LITE_MODEL if tag == "lite" else MODEL
    if tag not in ("", "lite"):
        print("voice suffix must be @lite or nothing", file=sys.stderr)
        return 2
    if name not in VOICES:
        print("voice must be a Gemini voice name such as Charon, Puck or Kore (optionally followed by :: and a style)", file=sys.stderr)
        return 2
    if len(style) > 160 or any(ord(c) < 32 for c in style):
        print("voice style must be at most 160 plain characters", file=sys.stderr)
        return 2
    if not style and a.lang.startswith("ar"):
        style = "natural, conversational, in an Egyptian Arabic accent"
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        print("GEMINI_API_KEY is not set: the user creates a free key at Google AI Studio and sets it in their own environment", file=sys.stderr)
        return 3
    with open(a.text_file, encoding="utf-8") as f:
        text = f.read().strip()
    content = {"type": "text", "text": text}
    if style:
        content["annotations"] = [{"type": "speech_metadata", "style": style}]
    body = {
        "model": model,
        "input": [{"type": "user_input", "content": [content]}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": [{"voice": name}]},
    }
    req = urllib.request.Request(
        URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"x-goog-api-key": key, "content-type": "application/json"},
    )
    reply = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120, context=ssl.create_default_context()) as r:
                reply = json.load(r)
            break
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300].replace(key, "***")
            if e.code == 429 and attempt < 3 and "per day" not in detail.lower():
                # The free tier allows a few requests a minute; the reply says how long to wait.
                m = re.search(r"retry in (\d+(?:\.\d+)?)s", detail)
                time.sleep(min(90.0, float(m.group(1)) + 2 if m else 30.0))
                continue
            print(f"gemini failed: HTTP {e.code} {detail}", file=sys.stderr)
            return 4
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"gemini failed: {str(e).replace(key, '***')[:200]} (on macOS with python.org Python, set SSL_CERT_FILE=/etc/ssl/cert.pem)", file=sys.stderr)
            return 4
    data = find_audio(reply)
    if not data:
        print("gemini failed: the reply had no audio", file=sys.stderr)
        return 4
    raw = base64.b64decode(data)
    with open(a.out, "wb") as f:
        f.write(raw)
    print(json.dumps({"model": model, "sampleRate": 24000}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
