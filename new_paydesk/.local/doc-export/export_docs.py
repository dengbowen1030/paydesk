from pathlib import Path
import html
import re
import json

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
SOURCES = [('.orchestration/reviews/M5-R5-acceptance.md', 'PayDesk-M5-Acceptance'), ('docs/04-全站每页接口数据清单.md', 'PayDesk-Page-API-Inventory')]

def inline(text):
    text = html.escape(text)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    text = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1 <span class="reference">(\2)</span>', text)
    return text

def cells(line):
    return [x.strip() for x in line.strip().strip('|').split('|')]

def blocks(source):
    lines = source.splitlines()
    parts = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue
        if line.startswith('```'):
            code = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith('```'):
                code.append(lines[i]); i += 1
            parts.append('<pre>' + html.escape('\n'.join(code)) + '</pre>')
            i += 1
            continue
        heading = re.match(r'^(#{1,6})\s+(.+)', line)
        if heading:
            n = len(heading[1]); parts.append(f'<h{n}>' + inline(heading[2]) + f'</h{n}>')
            i += 1
            continue
        if line.startswith('|') and i + 1 < len(lines) and all(re.fullmatch(r':?-+:?', c) for c in cells(lines[i+1])):
            header = cells(line)
            parts.append('<table><thead><tr>' + ''.join('<th>' + inline(x) + '</th>' for x in header) + '</tr></thead><tbody>')
            i += 2
            while i < len(lines) and lines[i].strip().startswith('|'):
                row = cells(lines[i])
                if len(row) != len(header):
                    raise ValueError(f'Unexpected table columns at {i+1}')
                parts.append('<tr>' + ''.join('<td>' + inline(x) + '</td>' for x in row) + '</tr>')
                i += 1
            parts.append('</tbody></table>')
            continue
        item = re.match(r'^(?:[-*]|\d+\.)\s+(.+)', line)
        if item:
            parts.append('<p class="list-item"><span class="bullet">•</span>' + inline(item[1]) + '</p>')
        elif line.startswith('>'):
            parts.append('<aside>' + inline(line.lstrip('> ')) + '</aside>')
        elif line == '---':
            parts.append('<hr>')
        else:
            parts.append('<p>' + inline(line) + '</p>')
        i += 1
    return '\n'.join(parts)

CSS = '''
@page { size: A4 landscape; margin: 14mm 13mm; }
* { box-sizing: border-box; }
body { font-family: "Microsoft YaHei", "SimSun", sans-serif; font-size: 9.3pt; line-height: 1.65; color: #243247; margin: 0; }
.export-note { color:#64748b; font-size:8pt; padding:7px 0 10px; border-bottom:2px solid #0f766e; }
h1 { font-size:21pt; color:#0f172a; margin:10px 0 14px; line-height:1.35; }
h2 { font-size:15pt; color:#0f766e; margin:20px 0 10px; border-bottom:1px solid #cbd5e1; padding-bottom:4px; }
h3 { font-size:11.5pt; color:#0f172a; margin:15px 0 6px; }
h1,h2,h3,h4 { break-after:avoid; }
p { margin:6px 0; overflow-wrap:anywhere; }
table { width:100%; border-collapse:collapse; table-layout:fixed; margin:10px 0 16px; font-size:8.5pt; line-height:1.65; }
thead { display:table-header-group; }
th { background:#e8f2f1; color:#134e4a; font-weight:600; text-align:left; }
th,td { border:1px solid #cbd5e1; padding:7px 8px; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; }
tr { break-inside:avoid; }
tbody tr:nth-child(even) { background:#f8fafc; }
code { font-family:Consolas,"Microsoft YaHei",monospace; font-size:0.9em; color:#334155; overflow-wrap:anywhere; }
pre { white-space:pre-wrap; overflow-wrap:anywhere; background:#f1f5f9; padding:10px; border:1px solid #e2e8f0; font-size:8.5pt; }
aside { background:#f8fafc; border-left:3px solid #0f766e; padding:8px 12px; margin:8px 0; }
.list-item { padding-left:13px; position:relative; }
.bullet { position:absolute; left:0; color:#0f766e; }
.reference { color:#64748b; font-size:0.9em; }
'''

manifest = []
for relative, name in SOURCES:
    source_path = ROOT / relative
    source = source_path.read_text(encoding='utf-8')
    doc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + html.escape(name) + '</title><style>' + CSS + '</style></head><body>'
    doc += '<div class="export-note">PayDesk · 阅读版 · m5-verified / dd77378 · 原文：' + html.escape(source_path.name) + '</div>'
    doc += blocks(source) + '</body></html>'
    destination = OUT / (name + '.html')
    destination.write_text(doc, encoding='utf-8')
    manifest.append({'source':str(source_path), 'html':str(destination), 'pdf':str(OUT / (name + '.pdf'))})
(OUT / 'exports.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(manifest, ensure_ascii=False))
