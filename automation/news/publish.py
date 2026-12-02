#!/usr/bin/env python3
"""IACA news pipeline helper (used by the daily scheduled task, see automation/news/TASK.md).

  python3 automation/news/publish.py list                      # recent news on the site (duplicate check)
  python3 automation/news/publish.py find-image "query" [n]    # licensed photos on Wikimedia Commons
  python3 automation/news/publish.py publish story.json        # optimize photos and publish in all languages

Publishing needs the site key in the environment variable IACA_NEWS_KEY (never in this repository).
The daily task only prepares drafts (branch `news-drafts`); publishing happens after the owner approves.
"""
import base64, html, io, json, re, sys, urllib.parse, urllib.request

SITE = "https://iacainvest.com"
LANGS = ["ru", "ky", "en", "zh", "tr", "ar"]
UA = {"User-Agent": "IACA-news/1.0 (https://iacainvest.com)"}
# Licences that allow commercial reuse (attribution where required). No NC / ND.
OK_LICENSES = re.compile(r"^(cc0|public domain|pd|cc by(-sa)? ?[1-4]\.0|cc by(-sa)? ?[1-4]\.0 [a-z]+|cc by(-sa)?)", re.I)


def http(url, data=None, headers=None, method=None, timeout=60):
    import os
    extra = {"x-news-key": os.environ["IACA_NEWS_KEY"]} if url.startswith(SITE + "/api/") and os.environ.get("IACA_NEWS_KEY") else {}
    req = urllib.request.Request(url, data=data, headers={**UA, **extra, **(headers or {})}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, r.read()


def strip_tags(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def find_image(query, n=8):
    params = {
        "action": "query", "format": "json", "generator": "search", "gsrnamespace": "6", "gsrlimit": str(n * 3),
        "gsrsearch": f"{query} filetype:bitmap", "prop": "imageinfo", "iiprop": "url|extmetadata|size|mime", "iiurlwidth": "1280",
    }
    _, body = http("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params))
    pages = (json.loads(body).get("query") or {}).get("pages") or {}
    out = []
    for p in sorted(pages.values(), key=lambda p: p.get("index", 0)):
        ii = (p.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata") or {}
        lic = strip_tags((meta.get("LicenseShortName") or {}).get("value", ""))
        if not OK_LICENSES.match(lic) or ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
            continue
        if (ii.get("width") or 0) < 900:
            continue
        artist = strip_tags((meta.get("Artist") or {}).get("value", "")) or "Unknown author"
        out.append({
            "title": p.get("title"), "thumb": ii.get("thumburl") or ii.get("url"), "pageUrl": ii.get("descriptionurl"),
            "license": lic, "credit": f"{artist[:120]} / Wikimedia Commons", "width": ii.get("width"), "height": ii.get("height"),
            "description": strip_tags((meta.get("ImageDescription") or {}).get("value", ""))[:200],
        })
        if len(out) >= n:
            break
    return out


def optimize(raw):
    """Center-crop to 16:9, resize to max 1600x900, strip metadata, JPEG under 1.4 MB."""
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    w, h = im.size
    if w / h > 16 / 9:
        nw = round(h * 16 / 9)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    elif w / h < 16 / 9:
        nh = round(w * 9 / 16)
        top = max(0, round((h - nh) * 0.4))
        im = im.crop((0, top, w, top + nh))
    if im.width > 1600:
        im = im.resize((1600, 900), Image.LANCZOS)
    for q in (86, 80, 74, 68):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q, optimize=True, progressive=True)
        if buf.tell() <= 1_400_000:
            return buf.getvalue()
    raise SystemExit("image too large after compression")


def publish(path):
    story = json.load(open(path, encoding="utf-8"))
    missing = [l for l in LANGS if not (story.get("items") or {}).get(l, {}).get("title")]
    if missing:
        raise SystemExit("missing languages: " + ", ".join(missing))
    images = []
    for img in story.pop("photos", []) or []:
        _, raw = http(img["url"])
        images.append({"ext": "jpg", "data": base64.b64encode(optimize(raw)).decode(), "credit": img["credit"], "license": img["license"],
                       "pageUrl": img["pageUrl"], "illustrative": bool(img.get("illustrative", True))})
    if not images:
        raise SystemExit("every news item needs at least one licensed photo")
    story["images"] = images
    try:
        status, body = http(SITE + "/api/integrations/news", data=json.dumps(story, ensure_ascii=False).encode(), headers={"content-type": "application/json"}, method="POST")
    except urllib.error.HTTPError as e:
        status, body = e.code, e.read()
    print(status, body.decode()[:500])
    if status != 201:
        sys.exit(1)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "list":
        # Without the key: read the public news pages (titles) and the drafts branch (keys) for duplicate checks.
        import os, subprocess
        if os.environ.get("IACA_NEWS_KEY"):
            _, body = http(SITE + "/api/integrations/news")
            for n in json.loads(body)["news"]:
                print(n["createdAt"][:10], n["newsKey"], "|", n["title"], "|", " ".join(n.get("sources") or []), "| photos:", " ".join(n.get("photos") or []))
        else:
            _, page = http(SITE + "/ru/media")
            for t in re.findall(r'<h2><a href="/ru/media/[^"]+">([^<]+)</a>', page.decode()):
                print("site |", html.unescape(t))
        subprocess.run(["git", "fetch", "-q", "origin", "news-drafts"], check=False)
        out = subprocess.run(["git", "ls-tree", "-r", "--name-only", "origin/news-drafts", "drafts/"], capture_output=True, text=True).stdout
        for line in out.split():
            print("draft |", line)
    elif cmd == "find-image":
        print(json.dumps(find_image(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 8), ensure_ascii=False, indent=1))
    elif cmd == "publish":
        publish(sys.argv[2])
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
