"""Focused handoff artifact checks; no PayDesk service or database access."""
import argparse
import base64
import contextlib
import hashlib
import importlib.util
import io
import json
import re
import shutil
import tempfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.local/m55-handoff'


class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


def note_checks():
    spec = importlib.util.spec_from_file_location('m55_builder', ROOT / 'scripts/docs/build_m55_pack.py')
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    old = '- 决定：保留两个入口；Figma链接：https://www.figma.com/design/demo；实现批次：待定；验收记录：未实施。\n- 自定义意见：第一行\n  第二行：先看截图\n\n## 个人讨论记录\n多行说明继续保留。'
    new = '- 决定：待讨论。\n- Figma链接：https://www.figma.com/design/another\n- 待确认问题：窄屏按钮顺序？\n  补充第二行。'
    with tempfile.TemporaryDirectory(prefix='worksheet-check-', dir=WORK) as temporary:
        target = Path(temporary).resolve()
        assert target.is_relative_to(WORK.resolve())
        builder.ROOT = target
        builder.WORK = target / '.local/m55-handoff'
        builder.DEST = target / 'docs/m55'
        builder.WORK.mkdir(parents=True)
        builder.DEST.mkdir(parents=True)
        for source, dest in ((ROOT / 'docs/m55/page-inventory.json', builder.DEST / 'page-inventory.json'),
                             (ROOT / 'docs/m55/screenshot-index.json', builder.DEST / 'screenshot-index.json'),
                             (WORK / 'capture-plan.json', builder.WORK / 'capture-plan.json')):
            shutil.copyfile(source, dest)
        worksheet = target / 'docs/06-M5.5逐页设计工作表.md'
        fixture = f'# 工作表\n\n## 02 登录 · 登录\n\n- 路由：`/login`\n- 用途：旧生成内容\n{old}\n\n## 10 员工 · 工资\n\n- 路由：`/employee/wages`\n<!-- m55:manual:start -->\n{new}\n<!-- m55:manual:end -->\n'
        worksheet.write_text(fixture, encoding='utf-8')
        parsed = builder.manual_sections(worksheet)
        assert parsed['/login'] == old and parsed['/employee/wages'] == new
        with contextlib.redirect_stdout(io.StringIO()):
            builder.main()
        first = builder.manual_sections(worksheet)
        assert old in first['/login'] and new == first['/employee/wages']
        with contextlib.redirect_stdout(io.StringIO()):
            builder.main()
        assert builder.manual_sections(worksheet) == first
        result = json.loads((builder.WORK / 'build-result.json').read_text(encoding='utf-8'))
        assert not result['complete'] and result['images'] == 0 and result['missing'] == 41
        assert '补拍未完成' in (target / 'PayDesk-M55-Design-Pack.html').read_text(encoding='utf-8')
    return '旧格式与新人工区的决定/Figma/多行笔记经提取和连续两次生成保留；空清单如实标41项待补。'


def artifact_checks(expect_complete):
    doc_bytes = (ROOT / 'PayDesk-M55-Design-Pack.html').read_bytes()
    assert doc_bytes == (WORK / 'PayDesk-M55-Design-Pack.html').read_bytes()
    doc = doc_bytes.decode('utf-8').replace('\r\n', '\n')
    parser = Parser()
    parser.feed(doc)
    index = json.loads((ROOT / 'docs/m55/screenshot-index.json').read_text(encoding='utf-8'))
    result = json.loads((WORK / 'build-result.json').read_text(encoding='utf-8'))
    cards = [attrs for tag, attrs in parser.tags if tag == 'article' and attrs.get('class') == 'page-card']
    assert len(cards) == 31 and Counter(a['data-group'] for a in cards) == {'login': 4, 'employee': 7, 'manager': 20}
    ids = [attrs['id'] for _, attrs in parser.tags if 'id' in attrs]
    assert len(ids) == len(set(ids))
    notes = [attrs['data-note'] for _, attrs in parser.tags if 'data-note' in attrs]
    assert set(notes) == {f'page-{n}-{kind}' for n in range(1, 32) for kind in ('decision', 'states', 'figma', 'questions')}
    for tag, attrs in parser.tags:
        if attrs.get('href', '').startswith('#'):
            assert attrs['href'][1:] in ids
        assert tag != 'iframe'
        assert not (tag == 'script' and 'src' in attrs)
        assert not (tag == 'link' and attrs.get('rel') == 'stylesheet')
        for key in ('src', 'srcset', 'poster'):
            if key in attrs:
                assert attrs[key].startswith('data:'), (tag, key)
    images = [a['src'] for t, a in parser.tags if t == 'img' and 'src' in a]
    assert len(images) == index['newCaptures'] == result['images']
    digests = Counter()
    for uri in images:
        blob = base64.b64decode(uri.split(',', 1)[1], validate=True)
        with Image.open(io.BytesIO(blob)) as picture:
            picture.load()
        digests[hashlib.sha256(blob).hexdigest()] += 1
    assert digests == Counter(s['sha256'] for s in index['screenshots'])
    assert all(s['sourceStage'] == 'M5.5' and s['dataKind'] == 'synthetic' for s in index['screenshots'])
    assert len(index['historicalScreenshots']) == 28
    assert not any(s['selectedForMainPackage'] for s in index['historicalScreenshots'])
    for article in re.findall(r'<article\b.*?</article>', doc, re.S):
        if 'class="gallery"' in article:
            assert article.index('class="gallery"') < article.index('class="purpose"')
    script = re.search(r'<script>(.*?)</script>', doc, re.S).group(1)
    assert script == (ROOT / 'scripts/docs/m55_pack.js').read_text(encoding='utf-8')
    assert not re.search(r'\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b', script)
    assert not re.search(r'url\s*\(\s*["\']?(?:https?:|//|file:)', doc)
    if expect_complete:
        assert result['complete'] and result['coverage']['desktop']['completed'] == 31
        assert result['coverage']['mobile']['completed'] == 10 and result['missing'] == 0
        assert '补拍未完成' not in doc
    return {'pages': 31, 'groups': {'login': 4, 'employee': 7, 'manager': 20}, 'images': len(images),
            'noteFields': len(notes), 'coverage': result['coverage'], 'copiesIdentical': True,
            'embeddedResourcesOnly': True, 'historicalImagesEmbedded': 0, 'historicalIndexRetained': 28,
            'sha256': hashlib.sha256(doc_bytes).hexdigest()}


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--expect-complete', action='store_true')
    args.add_argument('--notes-only', action='store_true')
    flags = args.parse_args()
    earlier = WORK / 'worksheet-check.json'
    report = json.loads(earlier.read_text(encoding='utf-8')) if earlier.exists() and not flags.notes_only else {'worksheetPreservation': note_checks()}
    if not flags.notes_only:
        report.update(artifact_checks(flags.expect_complete))
    (WORK / ('worksheet-check.json' if flags.notes_only else 'pack-structure-check.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=True))
