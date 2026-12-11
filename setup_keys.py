#!/usr/bin/env python3
"""
إعداد مفاتيح المساعد الآلي على جهازك — من غير ما المفاتيح تعدّي على أي شات.

  python3 setup_keys.py

بيسألك على كل مفتاح على حدة (الكتابة مخفية على الشاشة)، ويكتبهم في ملف .env
جانب server.py بصلاحية 600 (إنت بس اللي تقرا الملف). المفاتيح مش بتتعرض ولا
بتتطبع ولا بتتحفظ في أي مكان تاني.
"""

import getpass
import os
import pathlib
import stat
import sys

ROOT = pathlib.Path(__file__).resolve().parent
ENV_PATH = ROOT / ".env"

FIELDS = [
    ("GEMINI_API_KEY", "مفتاح Gemini من Google AI Studio (aistudio.google.com/apikey)"),
    ("OPENROUTER_API_KEY", "مفتاح OpenRouter من openrouter.ai/keys"),
]


def read_env():
    values = {}
    if ENV_PATH.exists():
        for raw in ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def main():
    values = read_env()
    print("إعداد مفاتيح المساعد الآلي. سيب أي مفتاح فاضي لو مش عايزه دلوقتي.\n")
    for key, hint in FIELDS:
        current = values.get(key, "")
        state = "محفوظ بالفعل (%d حرف)" % len(current) if current else "مش موجود"
        print("%s — %s\n  الحالة: %s" % (key, hint, state))
        try:
            entered = getpass.getpass("  الصق المفتاح ثم Enter (مخفي): ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nاتلغى.")
            return 1
        if entered:
            values[key] = entered
            print("  تم — الطول %d حرف.\n" % len(entered))
        else:
            print("  سيبناه زي ما هو.\n" % ())

    values.setdefault("MODELS", "gemini:gemini-2.0-flash:Gemini 2.0 Flash,openrouter:openai/gpt-4o-mini:OpenRouter · GPT-4o mini")
    values.setdefault("PORT", "8000")

    lines = [
        "# اتولد بـ setup_keys.py — الملف ده مش بيتعمله commit (موجود في .gitignore).",
        "",
    ]
    for key in ("GEMINI_API_KEY", "OPENROUTER_API_KEY", "MODELS", "PORT"):
        if values.get(key):
            lines.append("%s=%s" % (key, values[key]))
    lines.append("")

    ENV_PATH.write_text("\n".join(lines), encoding="utf-8")
    try:
        os.chmod(ENV_PATH, stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass

    ready = [k for k, _ in FIELDS if values.get(k)]
    print("اتكتب الملف: %s" % ENV_PATH)
    print("مفاتيح جاهزة: %s" % (", ".join(ready) if ready else "مفيش"))
    print("\nشغّل السيرفر:  python3 server.py   وبعدها افتح http://localhost:8000")
    return 0


if __name__ == "__main__":
    sys.exit(main())
