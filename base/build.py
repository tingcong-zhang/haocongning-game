"""把维护源码、教材和内置媒体打包为可直接打开的离线 HTML。"""
import argparse
import base64
import re
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DATA = SRC / "data"
OUTPUT = ROOT / "dist" / "base.html"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def json_script(name, value):
    safe = json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    return f'<script id="{name}" type="application/json">{safe}</script>'


def encoded(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def image(path):
    return "data:image/jpeg;base64," + encoded(path)


def load_cases():
    cases = read_json(DATA / "cases.json")
    media = []
    for number, case in enumerate(cases, 1):
        folder = DATA / f"case{number}"
        media.append({
            "text": (folder / "text.txt").read_bytes().decode("utf-8"),
            "video": encoded(folder / "video.mp4"),
            "frames": [image(folder / f"frame{i+1}.jpg") for i in range(len(case["names"]))],
        })
    refs = [image(DATA / "shots" / f"{i:02}.jpg") for i in range(1, 10)]
    return dict(media=media, cases=cases, refs=refs)


def bundle(extension):
    # 顺序由文件名前缀决定，离线单页不需要模块加载器。
    parts = []
    for path in sorted((SRC / extension).glob(f"*.{extension}")):
        code = path.read_text(encoding="utf-8")
        if "</script" in code.lower() or "</style" in code.lower():
            raise ValueError(f"请先转义文件中的结束标签：{path}")
        parts.append(f"/* {path.name} */\n{code}")
    return "\n".join(parts)


def read_export(path):
    # 只提取教材 JSON，不执行旧文件里的脚本，也不把旧版程序带回新页面。
    page = path.read_text(encoding="utf-8-sig")
    match = re.search(r'<script id="outline-data" type="application/json">(.*?)</script>', page, re.S)
    if not match:
        raise ValueError("未找到该版本的教材数据")
    seed = json.loads(match[1])
    if not seed.get("doc", {}).get("groups") or not seed.get("version"):
        raise ValueError("请使用已导出教材的 HTML，不能用空白基线")
    return seed


def build(export=None):
    seed = read_export(export) if export else read_json(DATA / "rules.json")
    page = (SRC / "index.html").read_text(encoding="utf-8")
    slots = {
        "STYLES": "<style>\n" + bundle("css") + "</style>",
        "RULES": json_script("outline-data", seed),
        "SCRIPTS": json_script("case-data", load_cases()) + "\n<script>\n" + bundle("js") + "</script>",
    }
    for name, value in slots.items():
        marker = f"<!-- {name} -->"
        if page.count(marker) != 1:
            raise ValueError(f"模板中必须有且只有一个 {marker}")
        page = page.replace(marker, value)
    OUTPUT.parent.mkdir(exist_ok=True)
    dest = OUTPUT.with_name(export.stem + "-教材更新版.html") if export else OUTPUT
    if export and dest.resolve() == export.resolve():
        raise ValueError("不能覆盖输入文件")
    dest.write_bytes(page.encode("utf-8"))
    print(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-from", type=Path, help="可选，从旧版导出的 HTML 中读取教材")
    build(parser.parse_args().data_from)
