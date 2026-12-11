"""docs/legal/*.md → web/legal/*.html (메인 페이지 바닥글의 약관·정책 링크용, 한국어·중국어 한 페이지).

원본:
    terms_of_service.md / .zh.md          → terms.html
    privacy_policy.md / .zh.md            → privacy.html
    consumer_protection_policy.md / .zh.md → consumer.html
    operator.json                          → 본문의 {{키}} 자리에 들어가는 운영자 정보
문서나 operator.json 을 고치면 다시 실행한다:
    python3 docs/legal/build_html.py
언어 전환은 메인 페이지와 같은 국기 버튼·저장값(localStorage "cutscene-lang")을 쓴다.
표준 라이브러리만 쓰고, 이 문서들에 나오는 문법(제목·인용·목록·표·굵게·링크·구분선)만 처리한다.
"""
import html
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "web" / "legal"
DOCS = [  # (원본 이름, 결과 파일, 영어 이름)
    ("terms_of_service", "terms.html", "TERMS OF SERVICE"),
    ("privacy_policy", "privacy.html", "PRIVACY POLICY"),
    ("consumer_protection_policy", "consumer.html", "CONSUMER PROTECTION"),
]
LINKS = {src + ".md": out for src, out, _ in DOCS}
LANGS = ("ko", "zh")
LABELS = {
    "ko": {"head": ("구분", "내용"), "service": "서비스명", "operator": "운영자", "representative": "대표자",
           "registration_no": "사업자등록번호", "mail_order_no": "통신판매업 신고번호", "address": "주소",
           "phone": "전화", "contact": "문의처"},
    "zh": {"head": ("项目", "内容"), "service": "服务名称", "operator": "运营方", "representative": "代表人",
           "registration_no": "营业执照号（韩国）", "mail_order_no": "通信销售业申报号（韩国）", "address": "地址",
           "phone": "电话", "contact": "联系方式"},
}


def fields(op: dict, lang: str) -> dict:
    """operator.json → 이 언어의 {{키}} 값."""
    pick = lambda v: v[lang] if isinstance(v, dict) else v
    email = op.get("contact_email", "").strip()
    contact = f"[{email}](mailto:{email})" if email else pick(op["contact_fallback"])
    lab = LABELS[lang]
    rows = [(lab["service"], op["service"]), (lab["operator"], pick(op["operator"]))]
    rows += [(lab[k], v) for k, v in op.get("business", {}).items() if str(v).strip()]
    rows.append((lab["contact"], contact))
    table = "\n".join([f"| {lab['head'][0]} | {lab['head'][1]} |", "| --- | --- |"] + [f"| {a} | {b} |" for a, b in rows])
    return {"service": op["service"], "operator": pick(op["operator"]), "country": pick(op["country"]),
            "privacy_officer": pick(op["privacy_officer"]), "contact": contact,
            "effective_date": pick(op["effective_date"]), "operator_info": table}


def fill(md: str, values: dict) -> str:
    def sub(m):
        if m.group(1) not in values:
            raise KeyError("operator.json 에 없는 자리: {{%s}}" % m.group(1))
        return values[m.group(1)]
    return re.sub(r"\{\{(\w+)\}\}", sub, md)


def inline(text: str) -> str:
    t = html.escape(text, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)

    def link(m):  # 공백 없는 경로·주소만 링크로 본다
        label, url = m.group(1), m.group(2)
        url = LINKS.get(url.removeprefix("./"), url)
        ext = ' rel="noopener" target="_blank"' if url.startswith("http") else ""
        return f'<a href="{html.escape(url)}"{ext}>{label}</a>'

    return re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, t)


def convert(md: str) -> str:
    out, lines, i = [], md.splitlines(), 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        m = re.match(r"(#{1,4})\s+(.*)", line)
        if m:
            n = len(m.group(1))
            out.append(f"<h{n}>{inline(m.group(2))}</h{n}>")
            i += 1
        elif line.strip() == "---":
            out.append("<hr>")
            i += 1
        elif line.startswith(">"):
            buf = []
            while i < len(lines) and lines[i].startswith(">"):
                buf.append(lines[i].lstrip("> ").rstrip())
                i += 1
            out.append(f"<blockquote>{inline(' '.join(buf))}</blockquote>")
        elif line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
                    rows.append(cells)
                i += 1
            head, body = rows[0], rows[1:]
            th = "".join(f"<th>{inline(c)}</th>" for c in head)
            trs = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body)
            out.append(f'<div class="table"><table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>')
        elif re.match(r"\s*(-|\d+\.)\s", line):
            ordered = bool(re.match(r"\s*\d+\.", line))
            items = []
            while i < len(lines) and re.match(r"\s*(-|\d+\.)\s", lines[i]):
                items.append(re.sub(r"^\s*(-|\d+\.)\s+", "", lines[i].rstrip()))
                i += 1
            tag = "ol" if ordered else "ul"
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
        else:
            buf = []
            while i < len(lines) and lines[i].strip() and not re.match(r"(#{1,4}\s|>|\||\s*(-|\d+\.)\s|---$)", lines[i]):
                buf.append(lines[i].strip())
                i += 1
            out.append(f"<p>{inline(' '.join(buf))}</p>")
    return "\n".join(out)


def flag_symbols() -> str:
    """메인 페이지의 국기 SVG 를 그대로 가져온다 (한 곳에서만 관리)."""
    page = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    return "\n".join(re.search(rf'<symbol id="{i}".*?</symbol>', page, re.S).group(0) for i in ("f-cn", "f-kr"))


PAGE = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{name} | CUTSCENE</title>
<script>
  (function () {{
    var l = localStorage.getItem("cutscene-lang") || ((navigator.language || "").toLowerCase().indexOf("ko") === 0 ? "ko" : "zh");
    document.documentElement.lang = l === "ko" ? "ko" : "zh-CN";
    document.documentElement.dataset.lang = l;
  }})();
</script>
<style>
@font-face {{ font-family: "Sometype Mono"; src: url("../fonts/sometype-mono-latin-wght.woff2") format("woff2"); font-weight: 400 700; }}
:root {{ --bg: #101010; --text: #f2ede6; --dim: rgba(242,237,230,.74); --line: rgba(242,237,230,.2); --accent: #ff8a3d; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--bg); color: var(--text); font: 15px/1.85 "Sometype Mono", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", monospace; }}
html[data-lang="zh"] body {{ font-family: "Sometype Mono", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", monospace; }}
header, main, footer {{ max-width: 860px; margin: 0 auto; padding: 0 22px; }}
header {{ display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px 20px; padding-top: 24px; padding-bottom: 24px; border-bottom: 1px solid var(--line); font-size: 12px; letter-spacing: .08em; }}
header a.logo {{ font-weight: 700; font-size: 16px; letter-spacing: .02em; }}
nav {{ display: flex; flex-wrap: wrap; gap: 6px 16px; flex: 1; justify-content: flex-end; }}
a {{ color: inherit; }} nav a, header a.logo {{ text-decoration: none; }} nav a:hover, nav a.on {{ color: var(--accent); }}
.lang {{ display: flex; gap: 10px; align-items: center; }}
.lang button {{ display: block; line-height: 0; padding: 0; border: 0; background: none; cursor: pointer; opacity: .45; filter: saturate(.55); transition: opacity .25s, filter .25s; }}
.lang button:hover {{ opacity: .85; filter: none; }}
.lang button.on {{ opacity: 1; filter: none; }}
.flag {{ display: block; width: 27px; height: 18px; border-radius: 2px; box-shadow: 0 0 0 1px rgba(231,229,219,.35); }}
.lang button.on .flag {{ box-shadow: 0 0 0 1.5px var(--text), 0 0 0 3.5px rgba(231,229,219,.12); }}
html[data-lang="ko"] article[data-l="zh"], html[data-lang="zh"] article[data-l="ko"] {{ display: none; }}
main {{ padding-top: 40px; padding-bottom: 80px; }}
h1 {{ font-size: 28px; line-height: 1.3; margin: 0 0 22px; }}
h2 {{ font-size: 19px; margin: 44px 0 10px; padding-top: 18px; border-top: 1px solid var(--line); }}
h3 {{ font-size: 16px; margin: 26px 0 6px; }}
p, li {{ color: var(--dim); }} strong {{ color: var(--text); }}
blockquote {{ margin: 0 0 24px; padding: 14px 18px; border-left: 2px solid var(--accent); background: rgba(255,138,61,.08); color: var(--text); }}
.table {{ overflow-x: auto; margin: 12px 0; }} table {{ border-collapse: collapse; width: 100%; font-size: 14px; }}
th, td {{ border: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }} th {{ background: rgba(242,237,230,.06); white-space: nowrap; }}
td a {{ word-break: break-all; }}
tr > td:first-child:nth-last-child(2) {{ white-space: nowrap; }}  /* 2열 표의 항목 이름은 줄바꿈하지 않는다 */
hr {{ border: 0; border-top: 1px solid var(--line); margin: 40px 0 16px; }}
footer {{ padding-bottom: 40px; color: var(--dim); font-size: 12px; letter-spacing: .06em; }}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
{symbols}
</svg>
<header>
  <a class="logo" href="../index.html">← CUTSCENE</a>
  <nav>{nav}</nav>
  <div class="lang" role="group" aria-label="Language">
    <button data-set-lang="zh" aria-label="中文" title="中文"><svg class="flag"><use href="#f-cn"/></svg></button><button data-set-lang="ko" aria-label="한국어" title="한국어"><svg class="flag"><use href="#f-kr"/></svg></button>
  </div>
</header>
<main>
<article data-l="ko" lang="ko">
{ko}
</article>
<article data-l="zh" lang="zh-CN">
{zh}
</article>
</main>
<footer>© 2026 CUTSCENE · ALL RIGHTS RESERVED</footer>
<script>
  (function () {{
    var root = document.documentElement, btns = document.querySelectorAll("[data-set-lang]");
    function mark() {{ btns.forEach(function (b) {{ b.classList.toggle("on", b.dataset.setLang === root.dataset.lang); }}); }}
    btns.forEach(function (b) {{
      b.addEventListener("click", function () {{
        root.dataset.lang = b.dataset.setLang;
        root.lang = b.dataset.setLang === "ko" ? "ko" : "zh-CN";
        localStorage.setItem("cutscene-lang", b.dataset.setLang);
        mark();
      }});
    }});
    mark();
  }})();
</script>
</body>
</html>
"""


def main():
    op = json.loads((HERE / "operator.json").read_text(encoding="utf-8"))
    values = {lang: fields(op, lang) for lang in LANGS}
    symbols = flag_symbols()
    OUT.mkdir(parents=True, exist_ok=True)
    for src, out, name in DOCS:
        bodies = {}
        for lang in LANGS:
            path = HERE / (src + (".md" if lang == "ko" else f".{lang}.md"))
            bodies[lang] = convert(fill(path.read_text(encoding="utf-8"), values[lang]))
        nav = "".join(f'<a href="{o}"{" class=on" if o == out else ""}>{n}</a>' for _, o, n in DOCS)
        (OUT / out).write_text(PAGE.format(name=name, nav=nav, symbols=symbols, **bodies), encoding="utf-8")
        print("wrote", (OUT / out).relative_to(ROOT))


if __name__ == "__main__":
    main()
