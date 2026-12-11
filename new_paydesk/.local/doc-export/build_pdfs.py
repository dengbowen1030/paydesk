from pathlib import Path
import sys
import re
import html
import json

sys.path.append(r'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\python\Lib\site-packages')
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Preformatted

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[1]
pdfmetrics.registerFont(TTFont('YaHei', r'C:\Windows\Fonts\msyh.ttc', subfontIndex=0))
pdfmetrics.registerFont(TTFont('YaHeiBold', r'C:\Windows\Fonts\msyhbd.ttc', subfontIndex=0))
pdfmetrics.registerFontFamily('YaHei', normal='YaHei', bold='YaHeiBold', italic='YaHei', boldItalic='YaHeiBold')
body = ParagraphStyle('Body', fontName='YaHei', fontSize=9, leading=15, wordWrap='CJK', spaceAfter=7, textColor=colors.HexColor('#243247'))
cell = ParagraphStyle('Cell', parent=body, fontSize=8.3, leading=13.2, spaceAfter=0)
headcell = ParagraphStyle('HeadCell', parent=cell, fontName='YaHeiBold', textColor=colors.HexColor('#134e4a'))
heading = {n: ParagraphStyle('H'+str(n), parent=body, fontName='YaHeiBold', fontSize={1:21,2:14,3:11}.get(n,10), leading={1:29,2:21,3:17}.get(n,16), spaceBefore=12 if n>1 else 2, spaceAfter=10, keepWithNext=True, textColor=colors.HexColor('#0f766e') if n==2 else colors.HexColor('#0f172a')) for n in range(1,7)}

def inline(text):
    text = html.escape(text)
    text = re.sub(r'`([^`]+)`', r'<font color="#334155">\1</font>', text)
    text = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', text)
    text = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1 (\2)', text)
    return text

def cells(line):
    return [x.strip() for x in line.strip().strip('|').split('|')]

def story(source, width, acceptance):
    lines=source.splitlines(); items=[]; i=0
    while i<len(lines):
        line=lines[i].strip()
        if not line or line=='---':
            i+=1; continue
        if line.startswith('```'):
            code=[]; i+=1
            while i<len(lines) and not lines[i].strip().startswith('```'):
                code.append(lines[i]); i+=1
            for row in code: items.append(Paragraph(inline(row), body))
            i+=1; continue
        h=re.match(r'^(#{1,6})\s+(.+)',line)
        if h:
            items.append(Paragraph(inline(h[2]), heading[len(h[1])]))
            i+=1; continue
        if line.startswith('|') and i+1<len(lines) and all(re.fullmatch(r':?-+:?',c) for c in cells(lines[i+1])):
            headers=cells(line); rows=[[Paragraph(inline(x),headcell) for x in headers]]
            i+=2
            while i<len(lines) and lines[i].strip().startswith('|'):
                values=cells(lines[i])
                if len(values)!=len(headers): raise ValueError('Invalid table at '+str(i+1))
                rows.append([Paragraph(inline(x),cell) for x in values]); i+=1
            weights={2:[.23,.77],3:[.19,.65,.16] if acceptance else [.20,.34,.46],4:[.20,.15,.25,.40]}.get(len(headers),[1/len(headers)]*len(headers))
            table=Table(rows,colWidths=[width*w for w in weights],repeatRows=1,hAlign='LEFT')
            table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e8f2f1')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f8fafc')]),('GRID',(0,0),(-1,-1),.4,colors.HexColor('#cbd5e1')),('VALIGN',(0,0),(-1,-1),'TOP'),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7)]))
            items.extend([table,Spacer(1,10)]); continue
        if line.startswith('>'): line=line.lstrip('> ')
        if re.match(r'^[-*]\s+',line): line='• '+line[2:]
        items.append(Paragraph(inline(line),body)); i+=1
    return items

def footer(canvas,doc):
    canvas.saveState(); canvas.setFont('YaHei',7)
    canvas.setFillColor(colors.HexColor('#64748b'))
    canvas.drawString(38,20,'PayDesk · m5-verified / dd77378 · 原文阅读版')
    canvas.drawRightString(landscape(A4)[0]-38,20,str(doc.page))
    canvas.restoreState()

manifest=json.loads((OUT/'exports.json').read_text(encoding='utf-8'))
for item in manifest:
    source=Path(item['source']).read_text(encoding='utf-8')
    doc=SimpleDocTemplate(item['pdf'],pagesize=landscape(A4),leftMargin=38,rightMargin=38,topMargin=30,bottomMargin=36,title=source.splitlines()[0].lstrip('# '),author='PayDesk',pageCompression=1)
    doc.build(story(source,doc.width,'Acceptance' in item['pdf']),onFirstPage=footer,onLaterPages=footer)
    path=Path(item['pdf'])
    print(path.name+': '+str(path.stat().st_size)+' bytes')
