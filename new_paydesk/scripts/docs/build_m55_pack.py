"""Build a self-contained M5.5 pack from documented pages and new synthetic captures.

Never reads databases or credentials. Missing captures are shown as incomplete;
invalid evidence fails before replacing outputs. Existing worksheet notes survive.
"""
from __future__ import annotations

import base64
import hashlib
import html
import io
import json
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.local' / 'm55-handoff'
DEST = ROOT / 'docs' / 'm55'
GROUPS = {'login': '登录', 'employee': '员工', 'manager': '店长'}
DEVICES = {'desktop': '桌面', 'mobile': '手机'}
VIEWPORTS = {'desktop': (1440, 900), 'mobile': (390, 844)}
BEIJING = timezone(timedelta(hours=8))


def esc(value):
    return html.escape(str(value), quote=True)


def phrase(value):
    if isinstance(value, dict):
        return '；'.join(f'{key}：{phrase(val)}' for key, val in value.items() if val not in (None, '', []))
    if isinstance(value, list):
        return '；'.join(phrase(item) for item in value)
    return str(value or '')


def bullets(items, empty='无额外记录。'):
    if not items:
        return f'<p class="muted">{esc(empty)}</p>'
    return '<ul>' + ''.join(f'<li>{esc(phrase(item))}</li>' for item in items) + '</ul>'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def group_name(group):
    return {'auth': 'login', 'employer': 'manager'}.get(group, group)


def beijing_time(value):
    stamp = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if stamp.tzinfo is None:
        raise ValueError('截图时间必须包含时区')
    return stamp.astimezone(BEIJING).strftime('%Y-%m-%d %H:%M:%S')


def load_captures(pages, plan):
    manifest = WORK / 'screenshots.json'
    raw = read_json(manifest) if manifest.exists() else []
    items = raw if isinstance(raw, list) else raw.get('screenshots', raw.get('items', []))
    by_route = {page['route']: page for page in pages}
    captures, embedded, ids = [], [], set()
    for shot in items:
        if shot.get('selectedForMainPackage') is False:
            continue
        route, device = shot['route'], shot['device']
        if route not in by_route or device not in VIEWPORTS or shot['id'] in ids:
            raise ValueError('未知路由/设备或重复截图编号：' + shot['id'])
        ids.add(shot['id'])
        if shot.get('sourceStage') != 'M5.5' or shot.get('dataKind') != 'synthetic':
            raise ValueError('正式包只接收本轮合成样例新图：' + shot['id'])
        group = group_name(shot['group'])
        if group != group_name(by_route[route]['group']):
            raise ValueError('截图板块不匹配：' + shot['id'])
        if urlsplit(shot['actualRoute']).path.rstrip('/') != route.rstrip('/'):
            raise ValueError('截图实际路由不匹配：' + shot['id'])
        vp = shot['viewport']
        if (vp['width'], vp['height']) != VIEWPORTS[device]:
            raise ValueError('截图DOM视口不符合计划：' + shot['id'])
        beijing_time(shot['capturedAt'])
        if not shot.get('displayState'):
            raise ValueError('截图缺少展示状态：' + shot['id'])
        path = (ROOT / shot['imagePath']).resolve()
        if not path.is_relative_to((WORK / 'screenshots').resolve()):
            raise ValueError('新图必须位于本轮screenshots目录：' + shot['id'])
        blob = path.read_bytes()
        with Image.open(io.BytesIO(blob)) as picture:
            picture.load()
            size, fmt = picture.size, picture.format
        if size != (shot['width'], shot['height']):
            raise ValueError('图片实际像素与清单不一致：' + shot['id'])
        digest = hashlib.sha256(blob).hexdigest()
        if shot.get('sha256') and shot['sha256'] != digest:
            raise ValueError('图片SHA不一致：' + shot['id'])
        capture = {key: shot[key] for key in ('id', 'route', 'title', 'device', 'viewport', 'width', 'height', 'capturedAt', 'actualRoute', 'displayState')}
        capture.update(group=group, sourceStage='M5.5', dataKind='synthetic', imagePath=path.relative_to(ROOT).as_posix(), sha256=digest,
                       capturedAtSource=shot.get('capturedAtSource', 'capture-event'), selectedForMainPackage=True, notes=shot.get('notes', []))
        mime = {'PNG': 'image/png', 'JPEG': 'image/jpeg', 'WEBP': 'image/webp'}[fmt]
        captures.append(capture)
        embedded.append((capture, f'data:{mime};base64,' + base64.b64encode(blob).decode('ascii')))
    present = {(s['route'], s['device']) for s in captures}
    coverage = {}
    for device in DEVICES:
        expected = [p['route'] for p in plan if device == 'desktop' or p.get('mobile')]
        missing = [route for route in expected if (route, device) not in present]
        coverage[device] = {'completed': len(expected) - len(missing), 'expected': len(expected), 'missingRoutes': missing}
    return captures, embedded, coverage


def manual_sections(path):
    """Preserve freeform notes, including migration from the original worksheet."""
    if not path.exists():
        return {}
    sections = {}
    generated = ('- 路由：', '- 用途：', '- 主要操作：', '- 操作结果：', '- 已有跳转：', '- 自动分流：',
                 '- 业务顺序：', '- 必须表达的状态：', '- 权限：', '- 设计讨论建议（未批准）：', '- 截图：')
    for section in re.split(r'(?m)^## (?=\d{2} )', path.read_text(encoding='utf-8-sig'))[1:]:
        route = re.search(r'^- 路由：`([^`]+)`', section, re.M)
        if not route:
            continue
        marked = re.search(r'<!-- m55:manual:start -->\n(.*?)\n<!-- m55:manual:end -->', section, re.S)
        notes = marked.group(1) if marked else '\n'.join(line for line in section.splitlines()[1:] if not line.startswith(generated)).strip()
        sections[route.group(1)] = notes
    return sections


def link_text(link):
    return f'{link["label"]} → {link["to"]}；{link.get("trigger", "")}'


def main():
    inventory = read_json(DEST / 'page-inventory.json')
    pages, plan = inventory['pages'], read_json(WORK / 'capture-plan.json')
    assert len(pages) == 31 and len({p['route'] for p in pages}) == 31
    assert Counter(group_name(p['group']) for p in pages) == {'login': 4, 'employee': 7, 'manager': 20}
    assert len(plan) == 31 and {p['route'] for p in plan} == {p['route'] for p in pages}
    assert sum(bool(p.get('mobile')) for p in plan) == 10
    assert {p['noteId'] for p in pages} == {f'page-{n}' for n in range(1, 32)}
    captures, embedded, coverage = load_captures(pages, plan)
    complete = all(not value['missingRoutes'] for value in coverage.values())
    required_completed = sum(value['completed'] for value in coverage.values())
    additional_captures = len(captures) - required_completed
    covered = {s['route'] for s in captures}
    generated_at = datetime.now(timezone.utc).isoformat()
    date = beijing_time(generated_at).split(' ')[0]
    summary = f'桌面 {coverage["desktop"]["completed"]}/31 页，手机 {coverage["mobile"]["completed"]}/10 页；本轮新截图 {len(captures)} 张（计划内 {required_completed}/41 张，补充 {additional_captures} 张），覆盖 {len(covered)}/31 页。'
    status = '截图资料已齐 · 供逐页审阅' if complete else '补拍未完成 · 暂不作为最终交付'
    notice = ('本包只含本轮合成样例新图。Figma方向、React改版及正式部署尚未实施。' if complete else
              '下方逐项列出待补截图；未用旧验收图或示意图填充。31页文字资料不代表截图交付完成。')
    previous = read_json(DEST / 'screenshot-index.json')
    historical = previous.get('historicalScreenshots') or [dict(s, selectedForMainPackage=False) for s in previous.get('screenshots', []) if s.get('sourceStage') != 'M5.5']
    index = {'status': 'captures-complete' if complete else 'capture-incomplete', 'generatedAt': generated_at, 'newCaptures': len(captures),
             'coveredRouteCount': len(covered), 'missingRoutes': [p['route'] for p in pages if p['route'] not in covered], 'coverage': coverage,
             'requiredCaptureCount': 41, 'requiredCompleted': required_completed, 'additionalCaptures': additional_captures,
             'note': summary + notice, 'screenshots': captures, 'historicalNote': 'M4/M5旧图仅供追溯，不嵌入主HTML或计入新图覆盖。', 'historicalScreenshots': historical}
    worksheet_path = ROOT / 'docs' / '06-M5.5逐页设计工作表.md'
    manual = manual_sections(worksheet_path)
    worksheet = ['# M5.5 逐页设计工作表', '', f'{date}；业务基线 dd77378 / m5-verified。', '', f'**{status}。** {summary}', '', notice, '',
                 '页面事实与截图行由生成器更新；每页人工填写区会保留。HTML笔记另以JSON导入导出，不会自动写回本文件。', '']
    nav, sections = [], []
    for number, page in enumerate(pages, 1):
        group, pid, route, title = group_name(page['group']), page['noteId'], page['route'], page['title']
        nav.append(f'<a href="#{pid}" data-group="{group}" data-search="{esc(title + " " + route)}"><span>{number:02}</span>{esc(title)}</a>')
        figures = []
        for shot, data in embedded:
            if shot['route'] != route:
                continue
            vp = shot['viewport']
            caption = f'{DEVICES[shot["device"]]} · DOM {vp["width"]}×{vp["height"]} · 图片 {shot["width"]}×{shot["height"]} px · {beijing_time(shot["capturedAt"])}（北京）'
            figures.append(f'<figure class="{"phone" if shot["device"] == "mobile" else "desktop"}"><button class="image-open" type="button" aria-label="放大{esc(title)}截图"><img loading="lazy" src="{data}" alt="{esc(shot["displayState"])}"></button><figcaption>{esc(caption)}<small>实际路由：{esc(shot["actualRoute"])}；{esc(shot["displayState"])} {esc(phrase(shot["notes"]))}</small></figcaption></figure>')
        missing_devices = [DEVICES[d] for d in DEVICES if route in coverage[d]['missingRoutes']]
        badge = '、'.join(missing_devices) + '待补' if missing_devices else '计划截图齐全'
        gallery = '<div class="gallery">' + ''.join(figures) + '</div>' if figures else '<div class="missing"><strong>截图待补</strong><p>尚无符合本轮要求的新图。</p></div>'
        if figures and missing_devices:
            gallery += f'<p class="missing">{esc(badge)}</p>'
        clickable = [link_text(v) for v in page['actualLinks'] if v.get('kind') == 'click']
        automatic = [link_text(v) for v in page['actualLinks'] if v.get('kind') == 'automatic']
        assert len(clickable) + len(automatic) == len(page['actualLinks'])
        api_cards = []
        for api in page['api']:
            api_cards.append(f'<div class="api"><b>{esc(api["method"])}</b> <code>{esc(api["path"])}</code><p class="muted">触发：{esc(phrase(api["trigger"]))}</p><dl><dt>请求</dt><dd>{esc(phrase(api["request"]))}</dd><dt>返回</dt><dd>{esc(phrase(api["response"]))}</dd><dt>传输</dt><dd>{esc(api.get("transport", "JSON"))}</dd></dl><p>{esc(phrase(api.get("notes", "")))}</p></div>')
        sections.append(f'''<article class="page-card" id="{pid}" data-group="{group}" data-search="{esc(title + ' ' + route)}">
<div class="page-heading"><div><span class="eyebrow">{GROUPS[group]} / {number:02} · {esc(page.get('navigationGroup', ''))}</span><h2>{esc(title)}</h2><code>{esc(route)}</code></div><span class="pill">{esc(badge)}</span></div>
{gallery}{bullets(page.get('captureLimitations', []), '实际拍到的页面状态见图注；下方状态清单用于设计保留，不代表全部已实拍。')}<h3>谁会进来，要办什么事</h3><p class="purpose">{esc(page['entryContext'])} {esc(page['purpose'])}</p>
<div class="two-column"><section><h3>能做什么</h3>{bullets(page['actions'])}<h3>点完会怎样</h3>{bullets(page['actionResults'])}</section><section><h3>权限与必须保留的状态</h3><p>{esc(page['permission'])}</p>{bullets(page['states'])}</section></div>
<div class="two-column flow"><section><h3>已有按钮／链接跳转</h3>{bullets(clickable, '本页没有额外跨页按钮，通过全局导航切换页面。')}<h3>系统自动分流</h3>{bullets(automatic, '无本页专属自动跳转；共用会话失效处理仍生效。')}</section><section><h3>在整个流程里的位置</h3><p class="muted">以下是业务顺序，不代表已有“下一步”按钮。</p>{bullets(page['businessFlow'])}</section></div>
<details><summary>接口说明 · {len(api_cards)} 组操作</summary><p class="muted">权限：{esc(page['permission'])} 金额为整数分、比例为基点；返回字段不代表已有界面控件。</p>{''.join(api_cards)}</details>
<details><summary>设计工作表 · 待确认</summary><h3>建议先讨论</h3>{bullets(page['designFocus'])}<div class="note-fields"><label>改版意见<textarea data-note="{pid}-decision" placeholder="哪些内容保留、合并或调整"></textarea></label><label>重点状态、入口与出口<textarea data-note="{pid}-states" placeholder="补充状态和跳转"></textarea></label><label>待确认问题<textarea data-note="{pid}-questions" placeholder="记录尚需确认的设计问题"></textarea></label><label>Figma 链接<input data-note="{pid}-figma" type="text" placeholder="等待设计稿"></label></div></details>
<details><summary>实现入口 · 供新窗口接续</summary><p>页面：<code>{esc(phrase(page['component']))}</code></p><p>数据逻辑：<code>{esc(phrase(page['hook']))}</code></p><p>保留数据、金额、权限与提交逻辑；M1部分页面仍有内联逻辑。</p></details></article>''')
        manual_text = manual.get(route) or '- 决定：待确认；Figma链接：待填写；实现批次：待确定；验收记录：尚未实施。'
        if '- 待确认问题：' not in manual_text:
            manual_text += '\n- 待确认问题：待填写。'
        worksheet += [f'## {number:02} {GROUPS[group]} · {title}', '', f'- 路由：`{route}`', f'- 用途：{page["purpose"]}',
                      f'- 主要操作：{phrase(page["actions"])}', f'- 操作结果：{phrase(page["actionResults"])}',
                      f'- 已有跳转：{phrase(clickable) or "无额外跨页按钮。"}', f'- 自动分流：{phrase(automatic) or "无本页专属跳转。"}',
                      f'- 业务顺序：{phrase(page["businessFlow"])}', f'- 必须表达的状态：{phrase(page["states"])}', f'- 权限：{page["permission"]}',
                      f'- 设计讨论建议（未批准）：{phrase(page["designFocus"])}', f'- 截图：{badge}；本轮{len(figures)}张，见HTML与截图索引。', '',
                      '### 人工填写区', '', '<!-- m55:manual:start -->', manual_text,
                      '<!-- m55:manual:end -->', '']
    style = (Path(__file__).parent / 'm55_pack.css').read_text(encoding='utf-8')
    script = (Path(__file__).parent / 'm55_pack.js').read_text(encoding='utf-8')
    rows = ''.join(f'<tr><td>{esc(s["id"])}</td><td><code>{esc(s["actualRoute"])}</code></td><td>{DEVICES[s["device"]]}</td><td>{s["viewport"]["width"]}×{s["viewport"]["height"]}</td><td>{s["width"]}×{s["height"]}</td><td>{esc(beijing_time(s["capturedAt"]))}</td><td>{esc(s["imagePath"])}</td></tr>' for s in captures)
    missing_text = [f'{DEVICES[d]}：{route}' for d in DEVICES for route in coverage[d]['missingRoutes']]
    doc = f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PayDesk · M5.5 页面与设计资料</title><style>{style}</style></head><body>
<header><a class="brand" href="#overview">P<span>PayDesk<small>设计准备 / M5.5</small></span></a><div class="header-note">现状 → 动线 → Figma · {date}</div><button id="export-notes" type="button">导出设计笔记</button><label class="import-button">导入笔记<input id="import-notes" type="file" accept="application/json,.json"></label></header>
<div class="layout"><aside><label class="search-label" for="search">查找页面</label><input id="search" type="search" placeholder="名称或路径"><nav aria-label="板块筛选" class="groups"><button data-filter="all" class="active">全部 31</button><button data-filter="login">登录 4</button><button data-filter="employee">员工 7</button><button data-filter="manager">店长 20</button></nav><nav class="page-nav" aria-label="页面目录">{''.join(nav)}</nav><a class="index-link" href="#screenshot-index">截图索引与来源</a></aside>
<main><section id="overview" class="intro"><span class="eyebrow">PAYDESK / DESIGN HANDOFF</span><h1>先看清现状，<br>再确定新的界面。</h1><p>按登录、员工、店长逐页查看真实截图、操作动线和接口说明。先记录意见，再决定Figma方向。</p><div class="stats"><div><b>31</b><span>页资料</span></div><div><b>{coverage['desktop']['completed']}/31</b><span>桌面页面</span></div><div><b>{coverage['mobile']['completed']}/10</b><span>手机重点页</span></div><div><b>{len(captures)}</b><span>张本轮新图</span></div></div>
<div class="notice"><strong>{status}</strong><p>{summary} {notice}</p></div><div class="steps"><span>01 看页面与截图</span><span>02 确认操作和动线</span><span>03 填写设计意见</span><span>04 再进入Figma</span></div>
<details><summary>共用接口和设计边界</summary><p>员工与店长按服务端身份分流，手机或电脑只影响排版。员工仅看本人已公布的月度总金额和公布时间。</p><p>API共同前缀 <code>/api/v1</code>；Cookie会话；写操作保留CSRF，契约要求的业务提交保留X-Request-Id与version。金额为安全整数分，比例为基点；缺失流水、明确零值、历史状态未知分别表达。</p><p>历史“已录入”不能推断为完成、公布或已发薪；历史对账仅指同份备份按旧程序计算的结果。已公布工资修订继续走M4补差规则，不能覆盖已公布单。</p><p>恢复分为预检、确认执行、维护切换、重新登录；异地目标未配置据实显示。图片GET实时鉴权；图片与JSON预览为multipart；ZIP恢复上传为application/zip原始字节，下载使用Blob。</p><p>M2～M5已有独立数据Hook；M1认证、账号、人员、门店、审计仍有页面内逻辑。保留shadcn/ui及数据行为；API返回字段不一定已有界面控件。</p><details><summary>盘点来源与技术说明</summary><pre>{esc(json.dumps(inventory.get('meta', {}), ensure_ascii=False, indent=2))}</pre></details></details>
<p class="muted">笔记保留原v1导入导出格式。暂存不能替代导出JSON，移动HTML后可以导入。图片、样式、脚本均已内嵌，阅读无需PayDesk服务或网络。</p><p id="note-status" role="status" aria-live="polite"></p></section>
<div id="empty-search" hidden>没有匹配页面，请换个关键词。</div>{''.join(sections)}
<section id="screenshot-index" class="intro"><span class="eyebrow">EVIDENCE INDEX</span><h2>截图索引与来源</h2><p>本轮图片来自独立合成演示环境。DOM视口与图片像素分别记录，时间为实际拍摄事件的北京时间；路径只供本机追溯，不影响离线阅读。</p><div class="table-wrap"><table><thead><tr><th>编号</th><th>实际路由</th><th>设备</th><th>DOM视口</th><th>图片像素</th><th>拍摄时间（北京）</th><th>原文件</th></tr></thead><tbody>{rows}</tbody></table></div><h3>待补截图</h3>{bullets(missing_text, '计划内31个桌面页面和10个手机重点页均有本轮新图。')}<p>M4/M5旧图仅在docs/m55/screenshot-index.json的历史索引中保留，未嵌入本包。截图展示当前界面与当时状态，不代表覆盖全部状态或重做M4/M5验收。</p><p>唯一事实来源：docs/01、02、03；详细接口索引：docs/04。业务基线dd77378 / m5-verified。Figma由用户审阅后确定，正式部署属于M6。</p></section><footer>PayDesk · M5.5 设计资料 / 本地离线阅读版</footer></main></div>
<dialog id="image-dialog"><button id="close-image" type="button">关闭 ×</button><img id="large-image" alt="放大的现状截图"><p id="image-caption"></p></dialog><script>{script}</script></body></html>'''
    WORK.mkdir(parents=True, exist_ok=True)
    output = ROOT / 'PayDesk-M55-Design-Pack.html'
    output.write_text(doc, encoding='utf-8')
    (WORK / output.name).write_text(doc, encoding='utf-8')
    worksheet_path.write_text('\n'.join(worksheet).rstrip() + '\n', encoding='utf-8')
    write_json(DEST / 'screenshot-index.json', index)
    stats = {'output': str(output), 'localCopy': str(WORK / output.name), 'generatedAt': generated_at, 'status': index['status'], 'complete': complete,
             'bytes': output.stat().st_size, 'pages': len(pages), 'images': len(captures), 'routesWithImages': len(covered), 'coverage': coverage,
             'requiredCaptureCount': 41, 'requiredCompleted': required_completed, 'additionalCaptures': additional_captures,
             'historicalImagesEmbedded': 0, 'missing': len(missing_text)}
    write_json(WORK / 'build-result.json', stats)
    print(json.dumps(stats, ensure_ascii=True))


if __name__ == '__main__':
    main()
