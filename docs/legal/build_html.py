"""docs/legal/*.md → web/legal/*.html (메인 페이지 바닥글의 약관·정책 링크용).

원본은 이 폴더의 md 파일이다. 문서를 고치면 다시 실행한다:
    python3 docs/legal/build_html.py
표준 라이브러리만 쓰고, 이 문서들에 나오는 문법(제목·인용·목록·표·굵게·링크·구분선)만 처리한다.
"""
import html
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "web" / "legal"
DOCS = [  # (원본, 결과 파일, 영어 이름)
    ("terms_of_service.md", "terms.html", "TERMS OF SERVICE"),
    ("privacy_policy.md", "privacy.html", "PRIVACY POLICY"),
    ("consumer_protection_policy.md", "consumer.html", "CONSUMER PROTECTION"),
]
LINKS = {src: out for src, out, _ in DOCS}


def inline(text: str) -> str:
    t = html.escape(text, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)

    def link(m):  # 공백 없는 경로·주소만 링크로 본다 ("[회사명](이하 ...)" 같은 자리 표시는 그대로)
        label, url = m.group(1), m.group(2)
        url = LINKS.get(url.lstrip("./"), url)
        return f'<a href="{html.escape(url)}">{label}</a>'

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


PAGE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | CUTSCENE</title>
<meta name="robots" content="noindex">
<style>
@font-face {{ font-family: "Sometype Mono"; src: url("../fonts/sometype-mono-latin-wght.woff2") format("woff2"); font-weight: 400 700; }}
:root {{ --bg: #101010; --text: #f2ede6; --dim: rgba(242,237,230,.72); --line: rgba(242,237,230,.2); --accent: #ff8a3d; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--bg); color: var(--text); font: 15px/1.8 "Sometype Mono", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", monospace; }}
header, main, footer {{ max-width: 820px; margin: 0 auto; padding: 0 22px; }}
header {{ display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-top: 26px; padding-bottom: 26px; border-bottom: 1px solid var(--line); font-size: 12px; letter-spacing: .08em; }}
header a.logo {{ font-weight: 700; font-size: 16px; letter-spacing: .02em; }}
nav {{ display: flex; flex-wrap: wrap; gap: 6px 16px; }}
a {{ color: inherit; }} nav a, header a.logo {{ text-decoration: none; }} nav a:hover, nav a.on {{ color: var(--accent); }}
main {{ padding-top: 40px; padding-bottom: 80px; }}
h1 {{ font-size: 28px; line-height: 1.3; margin: 0 0 20px; }}
h2 {{ font-size: 19px; margin: 44px 0 10px; padding-top: 18px; border-top: 1px solid var(--line); }}
h3 {{ font-size: 16px; margin: 26px 0 6px; }}
p, li {{ color: var(--dim); }} strong {{ color: var(--text); }}
blockquote {{ margin: 0 0 24px; padding: 14px 18px; border-left: 2px solid var(--accent); background: rgba(255,138,61,.08); color: var(--text); }}
.table {{ overflow-x: auto; }} table {{ border-collapse: collapse; width: 100%; font-size: 14px; }}
th, td {{ border: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }} th {{ background: rgba(242,237,230,.06); }}
hr {{ border: 0; border-top: 1px solid var(--line); margin: 40px 0; }}
footer {{ padding-bottom: 40px; color: var(--dim); font-size: 12px; letter-spacing: .06em; }}
</style>
</head>
<body>
<header><a class="logo" href="../index.html">← CUTSCENE</a><nav>{nav}</nav></header>
<main>
{body}
</main>
<footer>© 2026 CUTSCENE · 기말 프로젝트 프로토타입</footer>
</body>
</html>
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for src, out, name in DOCS:
        body = convert((HERE / src).read_text(encoding="utf-8"))
        title = re.search(r"<h1>(.*?)</h1>", body).group(1)
        nav = "".join(f'<a href="{o}"{" class=on" if o == out else ""}>{n}</a>' for _, o, n in DOCS)
        (OUT / out).write_text(PAGE.format(title=title, nav=nav, body=body), encoding="utf-8")
        print("wrote", (OUT / out).relative_to(HERE.parents[1]))


if __name__ == "__main__":
    main()
