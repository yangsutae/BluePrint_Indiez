"""사이트 폴더의 원본(md, json)으로 페이지를 만든다. 열기.cmd와 관리 프로그램이 돌린다.

읽는 것
  site.json                     카카오·디스코드·메일 주소
  _layout/                      상단바, 바닥글, 로고 단추
  games/<id>/game.json          게임 값                     → games/<id>/index.html, assets/data/games.js
  events/<NN>/event.md          행사 안내(고정: 예면 카드용) → events/next/index.html, events/index.html
  events/<NN>/record.md         행사 기록(제3회부터)         → events/<NN>/index.html
  notice/<날짜>/notice.md       공지                         → notice/<날짜>/index.html, notice/index.html
그리고 sitemap.xml을 만들고, 손으로 쓰는 index.html, 404.html, privacy/index.html의 공통 자리(head, 상단바, 바닥글)를 채운다.

이름이 _로 시작하는 폴더(_template)는 건너뛴다. 고정된 행사(제1·2회)의 페이지는 읽지도 쓰지도 않는다.
틀린 값이 하나라도 있으면 아무것도 쓰지 않고 틀린 곳을 모두 알린다.
"""
import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = json.loads((ROOT / 'site.json').read_text(encoding='utf-8'))
WEEK_KO = '월화수목금토일'
WEEK_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
GENERATED = '<!-- build.py가 만든 파일. 고치지 말고 원본({src})을 고친다 -->'


# ---------- md ----------

def front(text, where, errors):
    """맨 위 --- 사이의 '키: 값' 줄과 본문을 나눈다."""
    text = text.replace('\r\n', '\n').lstrip('﻿')
    m = re.match(r'---\n(.*?)\n---\n?(.*)', text, re.S)
    if not m:
        errors.append(f'{where}: 맨 위에 ---로 둘러싼 정보 칸이 없음')
        return {}, text
    meta = {}
    for i, line in enumerate(m[1].split('\n'), 2):
        if not line.strip():
            continue
        key, sep, value = line.partition(':')
        if not sep:
            errors.append(f'{where} {i}번째 줄: "키: 값" 모양이 아님 ({line.strip()})')
            continue
        meta[key.strip()] = value.strip()
    return meta, m[2]


def href(url, root):
    """/로 시작하는 사이트 안 주소는 페이지 위치에 맞게 바꾸고, http·https·mailto 말고 다른 주소 방식은 막는다."""
    if url.startswith('/'):
        path, _, frag = url[1:].partition('#')
        if path == '' or path.endswith('/'):
            path += 'index.html'
        return root + path + (f'#{frag}' if frag else '')
    if re.match(r'[a-zA-Z][a-zA-Z0-9+.-]*:', url) and not re.match(r'(https?|mailto):', url, re.I):
        return None
    return url


LINK = re.compile(r'(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)')
IMAGE_LINE = re.compile(r'!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)')


def emph(escaped):
    return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', escaped)


def inline(text, root):
    """글자는 모두 이스케이프하고 굵게, 링크, 그림만 HTML로 바꾼다. 적힌 HTML은 글자 그대로 보인다."""
    out, pos = [], 0
    for m in LINK.finditer(text):
        out.append(emph(html.escape(text[pos:m.start()])))
        pos = m.end()
        bang, label, url, title = m.groups()
        target = href(url, root)
        if target is None:
            out.append(emph(html.escape(label)))
        elif bang:
            out.append(f'<img src="{html.escape(target)}" alt="{html.escape(label)}" loading="lazy">')
        elif re.match(r'https?:', target):
            out.append(f'<a href="{html.escape(target)}" target="_blank" rel="noopener">{emph(html.escape(label))}<span class="sr-only"> (새 창)</span></a>')
        else:
            out.append(f'<a href="{html.escape(target)}">{emph(html.escape(label))}</a>')
    out.append(emph(html.escape(text[pos:])))
    return ''.join(out)


def md(text, root=''):
    """쓸 수 있는 것: # ## ### 제목, 문단(줄바꿈은 그대로), **굵게**, [링크](주소), ![설명](그림 "아래 설명"), - 목록, 1. 목록, > 인용, --- 구분선."""
    out, buf, kind = [], [], None

    def flush():
        nonlocal buf, kind
        if not buf:
            kind = None
            return
        if kind in ('ul', 'ol'):
            out.append(f'<{kind}>' + ''.join(f'<li>{inline(x, root)}</li>' for x in buf) + f'</{kind}>')
        elif kind == 'quote':
            out.append('<blockquote><p>' + '<br>'.join(inline(x, root) for x in buf) + '</p></blockquote>')
        elif len(buf) == 1 and (m := IMAGE_LINE.fullmatch(buf[0])) and href(m[2], root) is not None:
            cap = f'<figcaption>{inline(m[3], root)}</figcaption>' if m[3] else ''
            out.append(f'<figure>{inline(buf[0], root)}{cap}</figure>')
        else:
            out.append('<p>' + '<br>'.join(inline(x, root) for x in buf) + '</p>')
        buf, kind = [], None

    for line in text.replace('\r\n', '\n').split('\n'):
        s = line.strip()
        if not s:
            flush()
        elif m := re.match(r'(#{1,3}) (.+)', s):
            flush()
            n = 3 if len(m[1]) == 3 else 2
            out.append(f'<h{n}>{inline(m[2], root)}</h{n}>')
        elif s in ('---', '***'):
            flush()
            out.append('<hr>')
        elif m := re.match(r'(?:[-*]|(\d+)[.)]) (.+)', s):
            k = 'ol' if m[1] else 'ul'
            if kind != k:
                flush()
                kind = k
            buf.append(m[2])
        elif s.startswith('>'):
            if kind != 'quote':
                flush()
                kind = 'quote'
            buf.append(s[1:].strip())
        else:
            if kind not in (None, 'p'):
                flush()
            kind = 'p'
            buf.append(s)
    flush()
    return '\n'.join(out)


def plain(text, limit=120):
    """링크 미리보기용 한 줄: md 기호와 태그를 뺀 글."""
    s = re.sub(r'<[^>]+>', ' ', md(text))
    s = re.sub(r'\s+', ' ', html.unescape(s)).strip()
    return s if len(s) <= limit else s[:limit - 1].rstrip() + '…'


def sections(body):
    """본문을 첫 ## 앞(소개)과 ## 제목별 덩어리로 나눈다."""
    parts = re.split(r'^## +(.+)$', body.replace('\r\n', '\n'), flags=re.M)
    return parts[0].strip(), [(parts[i].strip(), parts[i + 1].strip()) for i in range(1, len(parts), 2)]


# ---------- 공통 ----------

def esc(s):
    return html.escape(s or '')


def fill(template, values):
    return re.sub(r'\{\{(\w+)\}\}', lambda m: values[m[1]], template)


def root_of(rel):
    return '/' if rel == '404.html' else '../' * rel.count('/')


GA_SNIPPET = "<!-- 구글 애널리틱스(GA4). indiez.org에서만 보낸다(로컬 미리보기와 관리 화면은 집계하지 않음). data-ga가 붙은 단추를 누르면 cta_click 이벤트 -->\n<script>\nif (/(^|\\.)indiez\\.org$/.test(location.hostname)) {\n  (function (id) {\n    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(s);\n    window.dataLayer = window.dataLayer || [];\n    window.gtag = function () { dataLayer.push(arguments); };\n    gtag('js', new Date()); gtag('config', id);\n    document.addEventListener('click', function (e) { var a = e.target.closest('[data-ga]'); if (a) gtag('event', 'cta_click', { cta: a.dataset.ga }); });\n  })('{{ga_id}}');\n}\n</script>\n"

# 좁은 화면의 아래 막대 단추와 첫 화면 바로가기 묶음. main()이 다음 행사와 게임으로 채운다({{root}}는 페이지마다 바뀐다)
EXTRA = {'dock_main': '', 'home': ''}


def layout(page, rel):
    """<!-- @header 키 -->…<!-- /@header --> 같은 자리 안을 _layout의 내용으로 갈아 끼운다. 표시는 남겨 두어 다시 돌려도 같다.
    자리 이름: header(상단바, 키는 현재 메뉴), footer(바닥글과 아래 막대), sns(로고 단추), menu(메뉴 단추), home(첫 화면 바로가기)"""
    raw = lambda name: (ROOT / '_layout' / f'{name}.html').read_text(encoding='utf-8').strip()
    values = {'root': root_of(rel), **{k: esc(SITE[k]) for k in ('kakao', 'discord', 'email')}}
    values['sns'] = fill(raw('sns'), values)
    values['menu'] = raw('menu')
    url = SITE['url'] + re.sub(r'(^|/)index\.html$', r'\1', rel) if rel != '404.html' else ''
    values['verify'] = ''.join(f'<meta name="{n}" content="{esc(SITE[k])}">\n' for k, n in (('google_verification', 'google-site-verification'), ('naver_verification', 'naver-site-verification')) if SITE.get(k))
    values['og_url'] = f'<meta property="og:url" content="{url}">\n' if url else ''
    values['ga'] = GA_SNIPPET.replace('{{ga_id}}', esc(SITE['ga'])) if SITE.get('ga') else ''
    values['dock'] = fill(raw('dock'), {**values, 'dock_main': fill(EXTRA['dock_main'], values)})

    def swap(m):
        indent, name, key = m[1], m[2], m[3] or ''
        if name == 'home':
            inner = fill(EXTRA['home'], values)
        else:
            inner = raw(name)
            if name == 'header':
                inner = re.sub(r'\{\{current:(\w+)\}\}', lambda c: ' aria-current="page"' if c[1] == key else '', inner)
            inner = fill(inner, values)
        head = f'<!-- @{name} {key} -->' if key else f'<!-- @{name} -->'
        return f'{indent}{head}\n{indent}{inner}\n{indent}<!-- /@{name} -->'

    return re.sub(r'([ \t]*)<!-- @(head|header|footer|sns|menu|home)(?: (\w+))? -->.*?<!-- /@\2 -->', swap, page, flags=re.S)


def changed(path):
    """사이트맵 날짜: 그 파일의 마지막 git 커밋일. git에 없거나 고친 뒤 아직 커밋 전이면 파일을 고친 날"""
    import subprocess
    mtime = dt.date.fromtimestamp(path.stat().st_mtime)
    try:
        r = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', path.name], cwd=path.parent, capture_output=True, text=True, timeout=10)
        dirty = subprocess.run(['git', 'status', '--porcelain', '--', path.name], cwd=path.parent, capture_output=True, text=True, timeout=10).stdout.strip()
        return mtime if dirty or not r.stdout.strip() else dt.date.fromisoformat(r.stdout.strip())
    except (OSError, ValueError, subprocess.SubprocessError):
        return mtime


def parse_day(value, where, errors):
    try:
        return dt.date.fromisoformat(value)
    except (TypeError, ValueError):
        errors.append(f'{where}: 날짜는 2027-01-23처럼 적는다 ({value!r})')
        return None


def ko_day(d):
    return f'{d.month}월 {d.day}일 {WEEK_KO[d.weekday()]}요일'


def dotted(d):
    return d.strftime('%Y.%m.%d')


# ---------- 행사 ----------

TIME = re.compile(r'([01]\d|2[0-3]):[0-5]\d')


def load_events(errors):
    events = {}
    for folder in sorted((ROOT / 'events').iterdir()):
        if not folder.is_dir() or folder.name.startswith('_') or folder.name == 'next':
            continue
        eid, where = folder.name, f'events/{folder.name}/event.md'
        if not (folder / 'event.md').is_file():
            errors.append(f'{where}: 파일이 없음')
            continue
        meta, body = front((folder / 'event.md').read_text(encoding='utf-8'), where, errors)
        e = {'id': eid, 'folder': folder, 'meta': meta, 'body': body, 'frozen': meta.get('고정') == '예', 'record': None}
        if not re.fullmatch(r'\d{2}', eid) or meta.get('회차') != str(int(eid)):
            errors.append(f'{where}: 폴더 이름은 회차 두 자리(03), 회차 값은 숫자(3)로 서로 맞춘다')
        # 날짜: 미정이면 일정이 정해지기 전의 회차다. 제목만 있으면 되고 신청은 받지 않는다
        e['tbd'] = not e['frozen'] and meta.get('날짜') == '미정'
        need = ['장소', '요약'] if e['frozen'] else ['제목'] if e['tbd'] else ['장소', '제목', '시작', '끝', '참가비']
        for k in ['회차', '날짜'] + need:
            if not meta.get(k):
                errors.append(f'{where}: {k} 값이 없음')
        e['no'] = int(eid) if eid.isdigit() else 0
        e['date'] = None if e['tbd'] else parse_day(meta.get('날짜'), where, errors)
        if e['tbd']:
            for k in ('신청', '신청 마감'):
                if meta.get(k):
                    errors.append(f'{where}: 날짜가 미정이면 {k} 값은 비워 둔다')
            if (folder / 'record.md').is_file():
                errors.append(f'{where}: 날짜가 미정인 회차에는 기록(record.md)을 둘 수 없다')
        if not e['frozen']:
            for k in ('시작', '끝'):
                if meta.get(k) and not TIME.fullmatch(meta[k]):
                    errors.append(f'{where}: {k}은 13:00처럼 적는다')
            e['deadline'] = None
            if meta.get('신청 마감'):
                d, _, t = meta['신청 마감'].partition(' ')
                day = parse_day(d, f'{where} 신청 마감', errors)
                if t and not TIME.fullmatch(t):
                    errors.append(f'{where}: 신청 마감 시각은 23:59처럼 적는다')
                if day and e['date'] and day > e['date']:
                    errors.append(f'{where}: 신청 마감이 행사 날짜보다 늦음')
                e['deadline'] = (day, t)
            if meta.get('포스터') and not (folder / meta['포스터']).is_file():
                errors.append(f'{where}: 포스터 그림 {meta["포스터"]}이 폴더에 없음')
            if (folder / 'record.md').is_file():
                if not meta.get('요약'):
                    errors.append(f'{where}: 기록(record.md)이 있으면 지난 행사 카드에 쓸 요약 값이 필요함')
                e['record'] = front((folder / 'record.md').read_text(encoding='utf-8'), f'events/{eid}/record.md', errors)
        events[eid] = e
    return events


def iso(day, time):
    return f'{day.isoformat()}T{time}:00+09:00'


def event_url(e):
    return f'events/{e["id"]}/index.html' if e['frozen'] or e['record'] else 'events/next/index.html'


def ways_html(text, where, errors):
    rows = []
    for line in text.split('\n'):
        if not line.strip():
            continue
        m = re.match(r'\s*- (.+)', line)
        parts = [p.strip() for p in m[1].split('|')] if m else []
        if not m or len(parts) not in (2, 3):
            errors.append(f'{where} 참여 방식: "- 이름 | 설명 | 태그" 모양이 아님 ({line.strip()})')
            continue
        tag = f'<span class="tag">{inline(parts[2], "../../")}</span>' if len(parts) == 3 and parts[2] else ''
        rows.append(f'<li><div><h3>{inline(parts[0], "../../")}</h3><p>{inline(parts[1], "../../")}</p></div>{tag}</li>')
    return '<ul class="ways">\n        ' + '\n        '.join(rows) + '\n      </ul>'


def timetable_html(text, where, errors):
    rows = []
    for line in text.split('\n'):
        if not line.strip():
            continue
        m = re.match(r'\s*- (\d{2}:\d{2}) +(.+)', line)
        if not m:
            errors.append(f'{where} 시간표: "- 13:00 내용" 모양이 아님 ({line.strip()})')
            continue
        rows.append(f'<tr><th scope="row">{m[1]}</th><td>{inline(m[2], "../../")}</td></tr>')
    return ('<table class="table info">\n        <thead><tr><th scope="col">시각</th><th scope="col">내용</th></tr></thead>\n'
            '        <tbody>\n          ' + '\n          '.join(rows) + '\n        </tbody>\n      </table>')


def apply_window(e):
    """신청을 받는 마지막 시각(ISO)과 보일 글. 시각 없는 마감은 그날 23:59, 행사 당일이면 행사가 끝날 때까지"""
    day, end_iso = e['date'], iso(e['date'], e['meta']['끝'])
    if not e['deadline']:
        return end_iso, '행사 당일까지'
    dday, dtime = e['deadline']
    until = iso(dday, dtime) if dtime else end_iso if dday == day else iso(dday, '23:59')
    same = dday == day and not dtime
    return until, '행사 당일까지' if same else f'{ko_day(dday)} {dtime}까지'.replace(' 까지', '까지')


def next_page(e, games, errors):
    m, where, n = e['meta'], f'events/{e["id"]}/event.md', e['no']
    intro, secs = sections(e['body'])
    blocks = []
    for i, (title, text) in enumerate(secs, 1):
        if title == '참여 방식':
            sid, inner = 'ways', ways_html(text, where, errors)
        elif title == '시간표':
            sid, inner = 'timetable', timetable_html(text, where, errors)
        else:
            sid, inner = f'sec-{i}', f'<div class="prose md">{md(text, "../../")}</div>'
        band = '' if i == 1 else ' class="band"'   # 첫 구역은 신청 카드와 위 끝을 맞춘다
        blocks.append(f'<section id="{sid}"{band} aria-labelledby="{sid}-title"><details class="fold" open>\n'
                      f'      <summary class="sec-head"><h2 id="{sid}-title" class="h2">{esc(title)}</h2></summary>\n      {inner}\n    </details></section>')

    by_id = {g['id']: g for g in games}
    rows = [f'<tr><th scope="row"><a href="../../games/{gid}/index.html">{esc(by_id[gid]["title"])}</a></th><td>{esc(by_id[gid]["team"])}</td><td>{esc(by_id[gid]["summary"])}</td></tr>'
            for gid in [x.strip() for x in m.get('전시작', '').split(',') if x.strip()]]   # 없는 id는 main에서 미리 걸렀다
    rows = rows or [f'<tr><td colspan="3">{"일정이 정해지면 전시 신청을 받습니다." if e["tbd"] else "전시 신청 접수 중."}</td></tr>']

    place = (f'<strong>{esc(m["장소"])}</strong>' + esc(m.get('장소 상세', ''))) if m.get('장소') else '<strong>미정</strong>'
    if m.get('주소'):
        place += f'<br>{esc(m["주소"])}'
    if m.get('지도'):
        place += f'<br><a href="{esc(m["지도"])}" target="_blank" rel="noopener">지도에서 보기<span class="sr-only"> (새 창)</span></a>'

    poster = ''
    if m.get('포스터'):
        src = f'../{e["id"]}/{esc(m["포스터"])}'
        poster = f'<a class="poster" href="{src}" target="_blank" rel="noopener"><img src="{src}" width="180" alt="제{n}회 포럼 포스터 크게 보기"><span class="sr-only"> (새 창)</span></a>'

    fact = lambda k, v: f'<div><dt>{k}</dt><dd>{v}</dd></div>'
    if e['tbd']:
        facts = [fact('일시', '<strong>미정</strong>정해지면 공지사항과 카카오톡 공지방, 디스코드에서 알립니다.'), fact('장소', place)]
        if m.get('참가비'):
            facts.append(fact('참가비', f'<strong>{esc(m["참가비"])}</strong>'))
        button = jsonld = ''
        description = f'제{n}회 블루프린트 인디즈(BluePrint Indiez, BPI) 포럼을 준비하고 있습니다. 일정이 정해지면 공지사항과 카카오톡 공지방, 디스코드에서 알립니다.'
        og_description = f'제{n}회 포럼 · 일정 미정. 정해지면 알립니다.'
    else:
        day, start, end = e['date'], m['시작'], m['끝']
        end_iso = iso(day, end)
        until, deadline_text = apply_window(e)
        facts = [fact('일시', f'<strong><time datetime="{iso(day, start)[:16]}+09:00">{ko_day(day)}</time></strong>{start}~{end}'), fact('장소', place),
                 fact('참가비', f'<strong>{esc(m["참가비"])}</strong>'),
                 fact('신청 마감', f'<strong><time datetime="{until}">{esc(deadline_text)}</time></strong>')]
        button = ''
        if m.get('신청'):
            button = f'<a class="btn btn-primary" href="{esc(m["신청"])}" target="_blank" rel="noopener" data-until="{until}" data-ga="apply-next">참가 신청하기<span class="sr-only"> (새 창)</span></a>\n    '
            if until != end_iso:
                button += f'<p class="side-note" hidden data-from="{until}" data-until="{end_iso}">신청이 마감되었습니다.</p>\n    '
        button += f'<p class="side-note" hidden data-from="{end_iso}"><span class="sent">행사 종료.</span> <span class="sent">기록은 정리해서 공지사항에 올립니다.</span></p>'
        ld = {'@context': 'https://schema.org', '@type': 'Event', 'name': f'제{n}회 BluePrint Indiez 포럼',
              'alternateName': f'제{n}회 블루프린트 인디즈(BPI) 포럼', 'description': plain(intro, 200) or m['제목'].rstrip(',·. '),
              'url': SITE['url'] + 'events/next/', 'startDate': iso(day, start), 'endDate': end_iso,
              'eventStatus': 'https://schema.org/EventScheduled', 'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
              'isAccessibleForFree': m['참가비'] == '무료',
              'location': {'@type': 'Place', 'name': ' '.join(filter(None, [m['장소'], m.get('장소 상세')])),
                           'address': {'@type': 'PostalAddress', 'streetAddress': m.get('주소', ''), 'addressCountry': 'KR'}},
              'image': [SITE['url'] + 'assets/img/og.png'],
              'organizer': {'@type': 'Organization', '@id': SITE['url'] + '#organization', 'name': 'BluePrint Indiez', 'url': SITE['url']},
              'inLanguage': 'ko'}
        jsonld = '<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False).replace('</', '<\\/') + '\n</script>'
        description = f'{day.year}년 {ko_day(day)}, {m["장소"]}에서 열리는 제{n}회 블루프린트 인디즈(BluePrint Indiez, BPI) 포럼. 참가비 {m["참가비"]}.'
        og_description = f'{dotted(day)} {WEEK_KO[day.weekday()]} {start}~{end} · {m["장소"]}. 참가비 {m["참가비"]}.'
    return {
        'head_title': esc(f'다음 행사 — {m["제목"].rstrip(",·. ")} 안내 · 블루프린트 인디즈(BluePrint Indiez, BPI)'),
        'description': esc(description), 'og_description': esc(og_description), 'jsonld': jsonld,
        'title': esc(m['제목']), 'subtitle': esc(m.get('부제', '')), 'lead': md(intro, '../../'), 'poster': poster,
        'facts': '\n      '.join(facts), 'button': button,
        'sections': '\n\n    '.join(blocks), 'exhibits': '\n          '.join(rows),
    }


def record_page(e, errors):
    meta, body = e['record']
    where, m = f'events/{e["id"]}/record.md', e['meta']
    for k in ('제목', '부제'):
        if not meta.get(k):
            errors.append(f'{where}: {k} 값이 없음')
    count = 0

    def figure(match, cls=''):
        nonlocal count
        alt, src, cap = match.groups()
        if not (e['folder'] / src).is_file():
            errors.append(f'{where}: 사진 {src}이 폴더에 없음')
        count += 1
        attrs = ' fetchpriority="high"' if cls == 'hero-photo' else ' loading="lazy" decoding="async"'
        label = cap or alt
        figcap = f'<figcaption>{inline(cap, "../../")}</figcaption>' if cap else ''
        cls_attr = f' class="{cls}"' if cls else ''
        return (f'<figure{cls_attr}><a class="photo-link" href="{esc(src)}" data-photo="{count}" aria-label="{esc(label)} 사진 확대">'
                f'<img src="{esc(src)}"{attrs} alt="{esc(alt)}"><span class="photo-expand" aria-hidden="true">↗</span></a>{figcap}</figure>')

    def split(text):
        words = [l for l in text.split('\n') if not IMAGE_LINE.fullmatch(l.strip())]
        photos = [IMAGE_LINE.fullmatch(l.strip()) for l in text.split('\n') if IMAGE_LINE.fullmatch(l.strip())]
        return '\n'.join(words).strip(), photos

    intro, secs = sections(body)
    lead, hero = split(intro)
    if len(hero) > 1:
        errors.append(f'{where}: 첫 ## 앞에는 머리 사진을 한 장만 둔다')
    hero_html = f'<div class="wrap">\n    {figure(hero[0], "hero-photo")}\n  </div>' if hero else ''

    nav, chapters = [], []
    for i, (title, text) in enumerate(secs, 1):
        words, photos = split(text)
        if not photos:
            errors.append(f'{where}: "{title}" 장에 사진이 없음')
        figs = [figure(p, 'wide' if j == 0 else '') for j, p in enumerate(photos)]
        lead_html = f'<div class="lead prose">{md(words, "../../")}</div>' if words else ''
        nav.append(f'<a href="#ch-{i}"><span>{i:02d}</span> {esc(title)}</a>')
        chapters.append(f'<section id="ch-{i}" class="band" aria-labelledby="ch-{i}-title">\n  <div class="wrap">\n'
                        f'    <div class="sec-head"><p class="kicker">{i:02d}</p><h2 id="ch-{i}-title" class="h2">{esc(title)}</h2>{lead_html}</div>\n'
                        f'    <div class="photo-grid">\n      ' + '\n      '.join(figs) + '\n    </div>\n  </div>\n</section>')
    last = len(secs) + 1
    nav.append(f'<a href="#closing"><span>{last:02d}</span> 마무리</a>')

    day = e['date']
    rows = [('일시', f'<time datetime="{iso(day, m["시작"])[:16]}+09:00">{day.year}년 {ko_day(day)}</time> {m["시작"]}~{m["끝"]}'),
            ('장소', esc(' '.join(filter(None, [m['장소'], m.get('장소 상세')])))),
            ('진행', esc(meta.get('진행', ''))), ('참가비', esc(m['참가비']))]
    og = SITE['url'] + f'events/{e["id"]}/' + hero[0][2] if hero else SITE['url'] + 'assets/img/og.png'
    return {
        'no': str(e['no']), 'nn': e['id'], 'head_title': esc(f'제{e["no"]}회 포럼 기록 · 블루프린트 인디즈(BluePrint Indiez, BPI)'),
        'description': esc(m['요약']), 'og_image': esc(og), 'title': esc(meta.get('제목')), 'subtitle': esc(meta.get('부제')),
        'lead': md(lead, '../../'), 'date_iso': day.isoformat(), 'date_meta': f'{dotted(day)} {WEEK_EN[day.weekday()]}',
        'hero_photo': hero_html,
        'overview': '\n        '.join(f'<tr><th scope="row">{k}</th><td>{v}</td></tr>' for k, v in rows if v),
        'chapter_nav': ''.join(nav), 'chapters': '\n\n'.join(chapters), 'last': f'{last:02d}',
        'closing_lead': esc(meta.get('마무리', '')), 'kakao': esc(SITE['kakao']), 'discord': esc(SITE['discord']),
    }


def mobile_parts(nxt, games):
    """좁은 화면에서만 보이는 것: 아래 막대의 큰 단추(dock_main)와 첫 화면 바로가기 묶음(home). {{root}}는 layout이 채운다"""
    R = '{{root}}'
    if nxt and nxt['tbd']:
        label = f'제{nxt["no"]}회 포럼'
        dock = f'<a class="dock-go" href="{R}events/next/index.html"><strong>다음 행사 보기</strong><small>{label} · 일정 미정</small></a>'
        card = (f'<section class="m-next" aria-labelledby="m-next-title">\n'
                f'        <p class="m-kicker">다음 행사</p>\n'
                f'        <h2 id="m-next-title">{label}</h2>\n'
                f'        <p class="m-when"><strong>일정 미정</strong>정해지면 공지사항과 카카오톡 공지방, 디스코드에서 알립니다.</p>\n'
                f'        <div class="m-act"><a class="m-btn" href="{R}events/next/index.html">자세히 보기</a></div>\n'
                f'      </section>')
    elif nxt:
        m, d = nxt['meta'], nxt['date']
        label, when = f'제{nxt["no"]}회 포럼', f'{d.month}월 {d.day}일 {WEEK_KO[d.weekday()]}요일'
        until, deadline_text = apply_window(nxt)
        later = f' hidden data-from="{until}"' if m.get('신청') else ''
        dock = f'<a class="dock-go" href="{R}events/next/index.html"{later}><strong>다음 행사 보기</strong><small>{label} · {when}</small></a>'
        apply = ''
        if m.get('신청'):
            dock = (f'<a class="dock-go" href="{esc(m["신청"])}" target="_blank" rel="noopener" data-until="{until}" data-ga="apply-dock"><strong>{label} 신청</strong>'
                    f'<small>{when} · {esc(deadline_text)}</small><span class="sr-only"> (새 창)</span></a>\n  ' + dock)
            apply = f'<a class="m-btn primary" href="{esc(m["신청"])}" target="_blank" rel="noopener" data-until="{until}" data-ga="apply-home">참가 신청<span class="sr-only"> (새 창)</span></a>'
        place = ' '.join(filter(None, [m['장소'], m.get('장소 상세')]))
        card = (f'<section class="m-next" aria-labelledby="m-next-title">\n'
                f'        <p class="m-kicker">다음 행사</p>\n'
                f'        <h2 id="m-next-title">{label}</h2>\n'
                f'        <p class="m-when"><strong>{when} {m["시작"]}~{m["끝"]}</strong>{esc(place)}</p>\n'
                f'        <div class="m-act">{apply}<a class="m-btn" href="{R}events/next/index.html">자세히 보기</a></div>\n'
                f'      </section>')
    else:
        dock = f'<a class="dock-go" href="{R}events/next/index.html"><strong>다음 행사 보기</strong><small>일정이 정해지면 알립니다</small></a>'
        card = (f'<section class="m-next" aria-labelledby="m-next-title">\n'
                f'        <p class="m-kicker">다음 행사</p>\n'
                f'        <h2 id="m-next-title">준비하고 있습니다</h2>\n'
                f'        <p class="m-when">일정이 정해지면 공지사항과 카카오톡 공지방, 디스코드에서 알립니다.</p>\n'
                f'        <div class="m-act"><a class="m-btn" href="{R}notice/index.html">공지사항 보기</a></div>\n'
                f'      </section>')
    tiles = ''.join(f'<li><a href="{R}games/{g["id"]}/index.html"><img src="{R}{esc(g.get("cover") or g.get("poster") or "assets/img/og.png")}" alt="" loading="lazy"><span>{esc(g["title"])}</span></a></li>'
                    for g in games)
    home = ('<div class="m-only">\n      ' + card + '\n'
            '      <section class="m-games" aria-labelledby="m-games-title">\n'
            f'        <div class="m-head"><h2 id="m-games-title">전시된 게임</h2><a href="#games">전체 보기</a></div>\n'
            f'        <ul class="m-row">{tiles}</ul>\n'
            '      </section>\n'
            f'      <nav class="m-links" aria-label="바로가기"><a href="{R}events/index.html">지난 행사</a><a href="{R}notice/index.html">공지사항</a></nav>\n'
            '      <button class="m-about" type="button" aria-expanded="false">BPI 소개 펼치기</button>\n'
            '    </div>')
    return dock, home


def event_card(e):
    m = e['meta']
    place = ' '.join(filter(None, [m['장소'], m.get('장소 상세')]))
    return (f'<article class="card archive-card">\n'
            f'      <div class="archive-date dark"><span class="eyebrow">FORUM {e["id"]}</span><time datetime="{e["date"].isoformat()}">{dotted(e["date"])}</time></div>\n'
            f'      <div class="archive-body">\n'
            f'        <p class="kicker">제{e["no"]}회 · {esc(place)}</p>\n'
            f'        <h3><a href="{e["id"]}/index.html">제{e["no"]}회 BluePrint Indiez 포럼</a></h3>\n'
            f'        <p>{esc(m["요약"])}</p>\n'
            f'        <a class="text-link" href="{e["id"]}/index.html">행사 기록 읽기 <span aria-hidden="true">→</span></a>\n'
            f'      </div>\n    </article>')


# ---------- 공지 ----------

def load_notices(errors):
    notices = []
    for folder in sorted((ROOT / 'notice').iterdir(), reverse=True):
        if not folder.is_dir() or folder.name.startswith('_'):
            continue
        where = f'notice/{folder.name}/notice.md'
        m = re.fullmatch(r'(\d{4}-\d{2}-\d{2})(?:-(\d+))?', folder.name)
        day = parse_day(m[1], where, errors) if m else None
        if not m:
            errors.append(f'notice/{folder.name}: 폴더 이름은 2026-12-02처럼 날짜로 적는다(같은 날 두 번째는 2026-12-02-2)')
        if not (folder / 'notice.md').is_file():
            errors.append(f'{where}: 파일이 없음')
            continue
        meta, body = front((folder / 'notice.md').read_text(encoding='utf-8'), where, errors)
        if not meta.get('제목'):
            errors.append(f'{where}: 제목 값이 없음')
        for src in re.findall(r'!\[[^\]]*\]\(([^)\s]+)', body):
            if not re.match(r'(https?:)?/', src) and not (folder / src).is_file():
                errors.append(f'{where}: 그림 {src}이 폴더에 없음')
        notices.append({'id': folder.name, 'date': day, 'title': meta.get('제목', ''), 'body': body, 'src': folder / 'notice.md',
                        'order': (m[1], int(m[2] or 1)) if m else ('', 0)})
    notices.sort(key=lambda n: n['order'], reverse=True)
    return notices


# ---------- 게임 ----------

GAME_REQUIRED = {'title', 'team', 'summary', 'events'}
GAME_KEYS = GAME_REQUIRED | {'genre', 'platforms', 'poster', 'cover', 'shots', 'video', 'links', 'developers'}


def load_game(folder, events, errors):
    gid = folder.name
    where = f'games/{gid}/game.json'
    if not re.fullmatch(r'[a-z0-9-]+', gid):
        errors.append(f'games/{gid}: 폴더 이름은 영문 소문자, 숫자, 붙임표만 쓴다')
    try:
        g = json.loads((folder / 'game.json').read_text(encoding='utf-8'))
    except (OSError, ValueError) as e:
        errors.append(f'{where}: 읽을 수 없음 ({e})')
        return None
    for k in sorted(GAME_REQUIRED):
        if not g.get(k):
            errors.append(f'{where}: {k} 값이 없음')
    for k in sorted(g.keys() - GAME_KEYS):
        errors.append(f'{where}: 모르는 값 {k}')
    for e in g.get('events', []):
        if e not in events:
            errors.append(f'{where}: 회차 {e}가 events/에 없음')
    # 그림 경로는 게임 폴더 기준으로 적고, 목록 데이터에는 사이트 루트 기준으로 바꿔 넣는다
    for d, k in [(g, 'poster'), (g, 'cover')] + [(s, 'src') for s in g.get('shots', [])]:
        if k in d:
            if not (folder / d[k]).is_file():
                errors.append(f'{where}: 그림 {d[k]}이 없음')
            d[k] = f'games/{gid}/{d[k]}'
    return {'id': gid, **g}


# ---------- 만들기 ----------

def main():
    errors, pages = [], {}   # pages: 사이트 루트 기준 경로 → 내용
    events = load_events(errors)
    games = [g for f in sorted((ROOT / 'games').iterdir()) if f.is_dir() and not f.name.startswith('_')
             if (g := load_game(f, events, errors))]
    notices = load_notices(errors)
    ids = {g['id'] for g in games}
    for e in events.values():
        for gid in [x.strip() for x in e['meta'].get('전시작', '').split(',') if x.strip()]:
            if gid not in ids:
                errors.append(f'events/{e["id"]}/event.md: 전시작 {gid}가 games/에 없음')
    if errors:   # 값이 빠진 채로 페이지를 그리지 않는다
        print('틀린 곳이 있어 아무 파일도 만들지 않았다.', *errors, sep='\n  ', file=sys.stderr)
        return 1
    tpl =lambda p: (ROOT / p).read_text(encoding='utf-8')
    stamp = lambda page, src: re.sub(r'<!-- (게임 상세|[^>]*) 양식\..*?-->', GENERATED.format(src=src), page, count=1, flags=re.S)

    # 게임: 가장 최근 회차가 먼저, 같으면 이름 순
    games.sort(key=lambda g: g['title'])
    games.sort(key=lambda g: max(g['events']) if g['events'] else '', reverse=True)
    page = stamp(tpl('games/_page.html'), 'games/_page.html, games/<id>/game.json')
    for g in games:
        image = g.get('cover') or g.get('poster') or 'assets/img/og.png'
        values = {'id': g['id'], 'title': g['title'], 'summary': g['summary'], 'image': SITE['url'] + image}
        out = re.sub(r'\{\{(\w+)\}\}', lambda m: m[0] if m[1] == 'jsonld' else html.escape(values[m[1]]), page)
        # 스크립트 없이 읽는 검색 로봇용 머리(game-page.js가 열리면 지우고 다시 그린다)와 VideoGame 구조화 데이터
        static = f'<div><h1>{esc(g["title"])}</h1><p class="lead">{esc(g["team"])} · {esc(g["summary"])}</p></div>'
        ld = {'@context': 'https://schema.org', '@type': 'VideoGame', 'name': g['title'], 'description': g['summary'],
              'url': f'{SITE["url"]}games/{g["id"]}/', 'image': SITE['url'] + image,
              'author': {'@type': 'Organization', 'name': g['team']}, 'inLanguage': 'ko'}
        if g.get('genre'):
            ld['genre'] = g['genre']
        if g.get('platforms'):
            ld['gamePlatform'] = g['platforms']
        out = out.replace('<div class="wrap hero-grid" id="game-head"></div>', f'<div class="wrap hero-grid" id="game-head">{static}</div>', 1)
        out = out.replace('{{jsonld}}', '<script type="application/ld+json">\n' + json.dumps(ld, ensure_ascii=False).replace('</', '<\\/') + '\n</script>', 1)
        pages[f'games/{g["id"]}/index.html'] = out
    bpi_events = {e['id']: {'name': f'제{e["no"]}회', 'date': dotted(e['date']) if e['date'] else '', 'url': event_url(e)} for e in events.values()}
    pages['assets/data/games.js'] = ('/* build.py가 만든 파일. 고치지 말고 games/<id>/game.json과 events/<NN>/event.md를 고친다 */\n'
                                     f'window.BPI_EVENTS = {json.dumps(bpi_events, ensure_ascii=False, indent=2)};\n'
                                     f'window.BPI_GAMES = {json.dumps(games, ensure_ascii=False, indent=2)};\n')

    # 다음 행사: 고정되지 않았고 날짜가 오늘이거나 뒤인 회차 가운데 가장 가까운 것
    today = dt.date.today()
    upcoming = sorted((e for e in events.values() if not e['frozen'] and e['date'] and e['date'] >= today), key=lambda e: e['date'])
    pending = sorted((e for e in events.values() if e['tbd']), key=lambda e: e['no'])
    nxt = upcoming[0] if upcoming else pending[0] if pending else None
    EXTRA['dock_main'], EXTRA['home'] = mobile_parts(nxt, games)
    if nxt:
        pages['events/next/index.html'] = fill(stamp(tpl('events/_next.html'), f'events/{nxt["id"]}/event.md'), next_page(nxt, games, errors))
    else:
        pages['events/next/index.html'] = stamp(tpl('events/_next_empty.html'), 'events/_next_empty.html')

    for e in events.values():
        if e['record'] and not e['frozen']:
            pages[f'events/{e["id"]}/index.html'] = fill(stamp(tpl('events/_record.html'), f'events/{e["id"]}/record.md'), record_page(e, errors))
    shown = sorted((e for e in events.values() if e['frozen'] or e['record']), key=lambda e: e['no'], reverse=True)
    pages['events/index.html'] = fill(stamp(tpl('events/_list.html'), 'events/_list.html, events/<NN>/event.md'),
                                      {'cards': '\n    '.join(event_card(e) for e in shown) or '<p class="lead">아직 기록이 없습니다.</p>'})

    # 공지
    rows = [f'<tr><th scope="row"><time datetime="{n["date"].isoformat()}">{dotted(n["date"])}</time></th><td><a href="{n["id"]}/index.html">{esc(n["title"])}</a></td></tr>'
            for n in notices if n['date']]
    pages['notice/index.html'] = fill(stamp(tpl('notice/_list.html'), 'notice/_list.html, notice/<날짜>/notice.md'),
                                      {'rows': '\n        '.join(rows) or '<tr><td colspan="2">아직 공지가 없습니다.</td></tr>'})
    notice_tpl = stamp(tpl('notice/_page.html'), 'notice/<날짜>/notice.md')
    for n in notices:
        if n['date']:
            pages[f'notice/{n["id"]}/index.html'] = fill(notice_tpl, {
                'title': esc(n['title']), 'description': esc(plain(n['body']) or n['title']), 'url': f'{SITE["url"]}notice/{n["id"]}/',
                'date_iso': n['date'].isoformat(), 'date': dotted(n['date']), 'body': md(n['body'], '../../')})

    if errors:
        print('틀린 곳이 있어 아무 파일도 만들지 않았다.', *errors, sep='\n  ', file=sys.stderr)
        return 1

    # 사이트맵: 날짜는 원본 파일을 마지막으로 고친 날
    mtime = lambda *ps: max(changed(p) for p in ps).isoformat()
    urls = [('', mtime(ROOT / 'index.html')),
            ('events/', mtime(*[e['folder'] / 'event.md' for e in shown]) if shown else today.isoformat()),
            ('events/next/', mtime(nxt['folder'] / 'event.md') if nxt else today.isoformat())]
    urls += [(f'events/{e["id"]}/', mtime(e['folder'] / ('index.html' if e['frozen'] else 'record.md'))) for e in shown]
    urls += [('privacy/', mtime(ROOT / 'privacy/index.html'))]
    urls += [('notice/', mtime(*[n['src'] for n in notices]) if notices else today.isoformat())]
    urls += [(f'notice/{n["id"]}/', mtime(n['src'])) for n in notices]
    urls += [(f'games/{g["id"]}/', mtime(ROOT / 'games' / g['id'] / 'game.json')) for g in games]
    pages['sitemap.xml'] = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                            + ''.join(f'  <url><loc>{SITE["url"]}{u}</loc><lastmod>{d}</lastmod></url>\n' for u, d in urls) + '</urlset>\n')

    # 검색·AI용 요약(llms.txt): 고정 소개는 _layout/llms.txt, 행사 줄은 event.md에서
    lines = []
    if nxt and nxt['tbd']:
        lines.append(f'- 다음 행사, 제{nxt["no"]}회 포럼: 일정 미정. 정해지면 공지사항과 카카오톡 공지방에서 알립니다.')
    elif nxt:
        e = nxt; m = e['meta']
        place = ' '.join(filter(None, [m['장소'], m.get('장소 상세')])) + (f'({m["주소"]})' if m.get('주소') else '')
        lines.append(f'- 다음 행사, 제{e["no"]}회 포럼: {e["date"].year}년 {ko_day(e["date"])} {m["시작"]}~{m["끝"]}, {place}. '
                     f'참가비 {m["참가비"]}, 신청 마감 {apply_window(e)[1]}.')
    for e in shown:
        lines.append(f'- 제{e["no"]}회 포럼: {e["date"].year}년 {ko_day(e["date"])}, {e["meta"]["장소"]}. {e["meta"]["요약"]}')
    pages['llms.txt'] = fill((ROOT / '_layout/llms.txt').read_text(encoding='utf-8'), {
        'kakao': SITE['kakao'], 'discord': SITE['discord'], 'email': SITE['email'], 'url': SITE['url'],
        'events': '\n'.join(lines),
        'records': '\n'.join(f'- [제{e["no"]}회 포럼 기록]({SITE["url"]}events/{e["id"]}/): {dotted(e["date"])} 포럼의 사진 기록' for e in shown)})

    # 네이버 서치어드바이저용 RSS: 공지 최신 20개
    rfc = lambda d: dt.datetime(d.year, d.month, d.day, 9, 0, tzinfo=dt.timezone(dt.timedelta(hours=9))).strftime('%a, %d %b %Y %H:%M:%S +0900')
    items = ''.join(
        f'  <item><title>{esc(n["title"])}</title><link>{SITE["url"]}notice/{n["id"]}/</link><guid>{SITE["url"]}notice/{n["id"]}/</guid>'
        f'<pubDate>{rfc(n["date"])}</pubDate><description>{esc(plain(n["body"], 300))}</description></item>\n'
        for n in notices[:20] if n['date'])
    pages['rss.xml'] = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n'
                        f'  <title>블루프린트 인디즈(BluePrint Indiez) 공지사항</title>\n  <link>{SITE["url"]}notice/</link>\n'
                        '  <description>부산·울산·경남 게임 커뮤니티 블루프린트 인디즈(BPI)의 행사 모집과 기록 공개 소식</description>\n'
                        '  <language>ko</language>\n' + items + '</channel>\n</rss>\n')

    # 손으로 쓰는 페이지는 상단바·바닥글 자리만 채운다
    for rel in ('index.html', '404.html', 'privacy/index.html'):
        pages[rel] = tpl(rel)

    written = 0
    for rel, text in pages.items():
        if rel.endswith('.html'):
            text = layout(text, rel)
        path = ROOT / rel
        if not path.is_file() or path.read_text(encoding='utf-8') != text:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8', newline='\n')
            written += 1
    print(f'게임 {len(games)}개, 행사 {len(events)}개, 공지 {len(notices)}개를 읽고 파일 {written}개를 새로 썼다.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
