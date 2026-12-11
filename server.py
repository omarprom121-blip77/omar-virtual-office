#!/usr/bin/env python3
"""
سيرفر محلي للمكتب الافتراضي — مكتبة بايثون القياسية فقط، بدون أي تثبيت.

  python3 server.py            # http://localhost:8000

بيقدّم ملفات التطبيق من src/ وبيوفر مسار واحد للمساعد الآلي:
  GET  /api/models  -> الموديلات المتاحة وحالة المفاتيح (بدون ما يرجع أي مفتاح)
  POST /api/chat    -> {model, messages:[{role,content}]} -> {reply, model}

المفاتيح بتتقري من ملف .env جانب السيرفر:
  GEMINI_API_KEY=...
  OPENROUTER_API_KEY=...
  MODELS=gemini:gemini-2.0-flash,openrouter:openai/gpt-4o-mini
  PORT=8000                      (اختياري)

المفاتيح عمرها ما بتتبعت للمتصفح ولا بتتحفظ في الصفحة.
"""

import json
import os
import pathlib
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parent
APP_DIR = ROOT / "src"

DEFAULT_MODELS = [
    ("gemini", "gemini-2.0-flash", "Gemini 2.0 Flash"),
    ("openrouter", "openai/gpt-4o-mini", "OpenRouter · GPT-4o mini"),
]


def load_env():
    env = {}
    path = ROOT / ".env"
    if not path.exists():
        return env
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


ENV = load_env()
PORT = int(ENV.get("PORT", "8000"))


def models():
    """MODELS=provider:model[:label],... في .env، وإلا الافتراضي."""
    raw = ENV.get("MODELS", "").strip()
    out = []
    if raw:
        for item in raw.split(","):
            parts = [p.strip() for p in item.split(":")]
            if len(parts) >= 2:
                provider, model = parts[0], parts[1]
                label = parts[2] if len(parts) > 2 else "%s · %s" % (provider, model)
                out.append({"provider": provider, "model": model, "label": label})
    if not out:
        out = [{"provider": p, "model": m, "label": l} for p, m, l in DEFAULT_MODELS]
    return out


def key_for(provider):
    if provider == "gemini":
        return ENV.get("GEMINI_API_KEY", "").strip()
    if provider == "openrouter":
        return ENV.get("OPENROUTER_API_KEY", "").strip()
    return ""


SYSTEM_PROMPT = (
    "إنت المساعد الآلي داخل مكتب شركة صغيرة. بتتكلم عربي مصري بسيط ومباشر. "
    "عندك قائمة المهام والأشخاص اللي جاية في رسالة النظام، وكل إجابة لازم تكون "
    "مبنية على الشغل الحقيقي اللي فيها. لو البيانات مش كفاية، قول كده بدل ما تخترع. "
    "ماتدعيش إنك عملت حاجة فعليًا (مش بتبعت رسايل ولا بتنشر ولا بتغيّر مهام) — إنت بتقترح بس، "
    "وصاحب المكتب هو اللي بيحوّل الاقتراح لمهمة. خلّي الردود قصيرة ومحددة."
)


def http_json(url, payload, headers, timeout=60):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def call_gemini(key, model, messages):
    contents = []
    for msg in messages:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})
    payload = {
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 900},
    }
    url = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s" % (model, key)
    data = http_json(url, payload, {"Content-Type": "application/json"})
    candidates = data.get("candidates") or []
    if not candidates:
        raise RuntimeError("رد فاضي من Gemini")
    parts = candidates[0].get("content", {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts).strip()
    if not text:
        raise RuntimeError("رد فاضي من Gemini")
    return text


def call_openrouter(key, model, messages):
    payload = {"model": model, "messages": messages, "temperature": 0.4, "max_tokens": 900}
    headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer %s" % key,
        "HTTP-Referer": "http://localhost",
        "X-Title": "Virtual Office",
    }
    data = http_json("https://openrouter.ai/api/v1/chat/completions", payload, headers)
    choices = data.get("choices") or []
    if not choices:
        raise RuntimeError("رد فاضي من OpenRouter")
    text = (choices[0].get("message", {}).get("content") or "").strip()
    if not text:
        raise RuntimeError("رد فاضي من OpenRouter")
    return text


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        clean = self.path.split("?")[0]
        # ملفات بيانات المكتب (العام والمحلي) من جذر الريبو
        if clean in ("/office-data.json", "/office-data.local.json"):
            name = clean.lstrip("/")
            path = ROOT / name
            if not path.exists():
                self.send_error(404, name + " not found")
                return
            body = path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        if clean == "/api/models":
            items = []
            for m in models():
                items.append({
                    "provider": m["provider"],
                    "model": m["model"],
                    "label": m["label"],
                    "configured": bool(key_for(m["provider"])),
                })
            return self._send(200, {"models": items, "server": True})
        if self.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/chat":
            return self._send(404, {"error": "not_found"})
        length = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        except ValueError:
            return self._send(400, {"error": "bad_json", "message": "الطلب مش JSON صحيح."})

        messages = body.get("messages") or []
        if not isinstance(messages, list) or not messages:
            return self._send(400, {"error": "no_messages", "message": "مفيش رسايل في الطلب."})

        wanted = body.get("model")
        table = models()
        chosen = None
        for m in table:
            if wanted and (m["model"] == wanted or "%s:%s" % (m["provider"], m["model"]) == wanted):
                chosen = m
                break
        if chosen is None:
            for m in table:
                if key_for(m["provider"]):
                    chosen = m
                    break
        if chosen is None:
            chosen = table[0]

        key = key_for(chosen["provider"])
        if not key:
            return self._send(503, {
                "error": "missing_key",
                "provider": chosen["provider"],
                "message": "مفيش مفتاح %s في ملف .env جانب server.py." % chosen["provider"].upper(),
            })

        convo = [{"role": "system", "content": SYSTEM_PROMPT}]
        for msg in messages[-12:]:
            role = msg.get("role") if msg.get("role") in ("user", "assistant", "system") else "user"
            convo.append({"role": role, "content": str(msg.get("content", ""))[:8000]})

        try:
            if chosen["provider"] == "gemini":
                reply = call_gemini(key, chosen["model"], convo)
            elif chosen["provider"] == "openrouter":
                reply = call_openrouter(key, chosen["model"], convo)
            else:
                return self._send(400, {"error": "bad_provider", "message": "مزود غير معروف: %s" % chosen["provider"]})
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8")[:400]
            except Exception:
                pass
            return self._send(502, {
                "error": "provider_http",
                "status": exc.code,
                "provider": chosen["provider"],
                "message": "المزود رفض الطلب (كود %s). اتأكد من المفتاح واسم الموديل." % exc.code,
                "detail": detail,
            })
        except urllib.error.URLError as exc:
            return self._send(502, {"error": "network", "message": "مفيش اتصال بالمزود: %s" % exc.reason})
        except Exception as exc:  # noqa: BLE001
            return self._send(502, {"error": "failed", "message": str(exc)})

        return self._send(200, {"reply": reply, "model": chosen["model"], "provider": chosen["provider"]})


def main():
    if not APP_DIR.exists():
        print("مفيش مجلد src جانب السيرفر.")
        return 1
    ready = [m["provider"] for m in models() if key_for(m["provider"])]
    print("المكتب الافتراضي شغال على http://localhost:%d" % PORT)
    print("الموديلات: %s" % ", ".join("%s:%s" % (m["provider"], m["model"]) for m in models()))
    print("مفاتيح متاحة: %s" % (", ".join(ready) if ready else "مفيش — ضيف GEMINI_API_KEY أو OPENROUTER_API_KEY في .env"))
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        print("\nتم الإيقاف.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
