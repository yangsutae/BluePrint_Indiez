"""관리 프로그램 서버. 관리.cmd가 켠다.

이 컴퓨터(127.0.0.1)에서만 열리고, 사이트 폴더 안의 정해진 파일만 쓴다.
  공지      notice/<날짜>/notice.md 와 그 폴더의 그림
  게임      games/<id>/game.json 과 games/<id>/img/의 그림
  다음 행사 events/<NN>/event.md 와 그 폴더의 그림(고정된 회차는 막는다)
지우면 _휴지통/으로 옮긴다. 저장할 때마다 build.py를 돌려 결과를 돌려준다.
"""
import datetime as dt
import functools
import json
import os
import re
import shutil
import subprocess
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build  # noqa: E402  md 변환과 정보 칸 읽기를 페이지 빌드와 같은 코드로 쓴다

TRASH = ROOT / '_휴지통'
GAME_ID = re.compile(r'[a-z0-9-]+')
NOTICE_ID = re.compile(r'\d{4}-\d{2}-\d{2}(-\d+)?')
EVENT_ID = re.compile(r'\d{2}')
FILE_NAME = re.compile(r'[A-Za-z0-9가-힣._-]+\.(jpg|jpeg|png|webp|gif|svg)', re.I)
MAX_UPLOAD = 20 * 1024 * 1024


class Refused(Exception):
    pass


def read(path):
    return path.read_text(encoding='utf-8') if path.is_file() else ''


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.replace('\r\n', '\n'), encoding='utf-8', newline='\n')


def run_build():
    r = subprocess.run([sys.executable, str(ROOT / 'build.py')], cwd=ROOT, capture_output=True,
                       encoding='utf-8', env={**os.environ, 'PYTHONIOENCODING': 'utf-8'})
    return {'ok': r.returncode == 0, 'log': (r.stdout + r.stderr).strip()}


def to_trash(folder, kind):
    TRASH.mkdir(exist_ok=True)
    stamp = dt.datetime.now().strftime('%Y%m%d-%H%M%S')
    shutil.move(str(folder), str(TRASH / f'{stamp}-{kind}-{folder.name}'))


def frozen(eid):
    return re.search(r'^고정:\s*예\s*$', read(ROOT / 'events' / eid / 'event.md'), re.M) is not None


def need(cond, message):
    if not cond:
        raise Refused(message)


# ---------- 읽기 ----------

def state():
    notices = []
    for f in sorted((ROOT / 'notice').iterdir(), reverse=True):
        if f.is_dir() and NOTICE_ID.fullmatch(f.name):
            meta, body = build.front(read(f / 'notice.md'), '', [])
            notices.append({'id': f.name, 'title': meta.get('제목', ''), 'body': body.strip()})
    games = []
    for f in sorted((ROOT / 'games').iterdir()):
        if f.is_dir() and not f.name.startswith('_'):
            try:
                games.append({'id': f.name, 'data': json.loads(read(f / 'game.json'))})
            except ValueError:
                games.append({'id': f.name, 'data': {}, 'broken': True})
    events = []
    for f in sorted((ROOT / 'events').iterdir()):
        if f.is_dir() and EVENT_ID.fullmatch(f.name):
            events.append({'id': f.name, 'frozen': frozen(f.name), 'text': read(f / 'event.md'),
                           'record': (f / 'record.md').is_file()})
    return {'notices': notices, 'games': games, 'events': events}


# ---------- 쓰기 ----------

def save_notice(p):
    title = ' '.join(str(p.get('title', '')).split())
    body = str(p.get('body', '')).strip()
    need(title, '제목을 적어 주세요.')
    nid = p.get('id')
    if nid:
        need(NOTICE_ID.fullmatch(nid) and (ROOT / 'notice' / nid).is_dir(), '없는 공지입니다.')
    else:
        day = str(p.get('date', ''))
        need(re.fullmatch(r'\d{4}-\d{2}-\d{2}', day), '날짜를 골라 주세요.')
        nid, n = day, 1
        while (ROOT / 'notice' / nid).exists():
            n += 1
            nid = f'{day}-{n}'
    write(ROOT / 'notice' / nid / 'notice.md', f'---\n제목: {title}\n---\n{body}\n')
    return nid


def clean(value):
    """빈 글자와 빈 목록은 뺀다(game.json에 없는 값은 상세 페이지에서 그 항목이 사라진다)."""
    if isinstance(value, dict):
        out = {k: clean(v) for k, v in value.items()}
        return {k: v for k, v in out.items() if v not in ('', [], {}, None)}
    if isinstance(value, list):
        return [v for v in (clean(x) for x in value) if v not in ('', [], {}, None)]
    return value.strip() if isinstance(value, str) else value


def save_game(p):
    gid = str(p.get('id', ''))
    need(GAME_ID.fullmatch(gid), 'id는 영문 소문자, 숫자, 붙임표(-)만 씁니다.')
    folder = ROOT / 'games' / gid
    if p.get('new'):
        need(not folder.exists(), f'{gid}는 이미 있는 id입니다.')
    else:
        need(folder.is_dir(), '없는 게임입니다.')
    data = clean(p.get('data') or {})
    for k, message in (('title', '이름을 적어 주세요.'), ('team', '팀을 적어 주세요.'), ('summary', '한 줄 소개를 적어 주세요.'),
                       ('events', '전시 회차를 하나 이상 골라 주세요.')):
        need(data.get(k), message)
    (folder / 'img').mkdir(parents=True, exist_ok=True)
    write(folder / 'game.json', json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    return gid


def save_event(p):
    eid = str(p.get('id', ''))
    need(EVENT_ID.fullmatch(eid), '회차 폴더는 두 자리 숫자입니다.')
    need(not frozen(eid), '고정된 지난 행사는 고칠 수 없습니다.')
    folder = ROOT / 'events' / eid
    if p.get('new'):
        need(not folder.exists(), f'제{int(eid)}회는 이미 있습니다.')
        text = read(ROOT / 'events/_template/event.md')
        text = re.sub(r'^회차:.*$', f'회차: {int(eid)}', text, count=1, flags=re.M)
        text = re.sub(r'^제목:.*$', f'제목: 제{int(eid)}회 포럼,', text, count=1, flags=re.M)
    else:
        need((folder / 'event.md').is_file(), '없는 회차입니다.')
        text = str(p.get('text', ''))
    write(folder / 'event.md', text)
    return eid


def remove(kind, item):
    if kind == 'notice':
        need(NOTICE_ID.fullmatch(item) and (ROOT / 'notice' / item).is_dir(), '없는 공지입니다.')
        to_trash(ROOT / 'notice' / item, 'notice')
    elif kind == 'game':
        need(GAME_ID.fullmatch(item) and (ROOT / 'games' / item).is_dir(), '없는 게임입니다.')
        to_trash(ROOT / 'games' / item, 'game')
    else:
        raise Refused('지울 수 없는 항목입니다.')


def upload_target(to):
    """올릴 자리: games/<id>/img/<파일>, notice/<날짜>/<파일>, events/<NN>/<파일>. 폴더는 이미 있어야 한다."""
    parts = to.split('/')
    ok = (len(parts) == 4 and parts[0] == 'games' and GAME_ID.fullmatch(parts[1]) and parts[2] == 'img') \
        or (len(parts) == 3 and parts[0] == 'notice' and NOTICE_ID.fullmatch(parts[1])) \
        or (len(parts) == 3 and parts[0] == 'events' and EVENT_ID.fullmatch(parts[1]) and not frozen(parts[1]))
    need(ok and FILE_NAME.fullmatch(parts[-1]), '그림 파일 이름은 영문, 한글, 숫자와 . _ -만 쓰고 jpg, png, webp, gif, svg여야 합니다.')
    path = ROOT.joinpath(*parts)
    need(path.parent.is_dir(), '먼저 저장한 뒤 그림을 올려 주세요.')
    return path


# ---------- 서버 ----------

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/state':
            return self.reply(200, state())
        if self.path in ('/', '/admin'):
            self.send_response(302)
            self.send_header('Location', '/admin/')
            return self.end_headers()
        return super().do_GET()

    def do_POST(self):
        # 다른 웹사이트가 이 서버로 몰래 보내는 요청을 막는다: 브라우저는 다른 출처에서 이 머리글을 붙이지 못한다
        if self.headers.get('X-BPI') != '1' or self.headers.get('Host') != f'127.0.0.1:{self.server.server_port}':
            return self.reply(403, {'error': '관리 화면에서만 쓸 수 있습니다.'})
        url = urlparse(self.path)
        size = int(self.headers.get('Content-Length') or 0)
        if size > MAX_UPLOAD:
            return self.reply(413, {'error': '파일이 20MB보다 큽니다.'})
        raw = self.rfile.read(size)
        try:
            if url.path == '/api/upload':
                path = upload_target(parse_qs(url.query).get('to', [''])[0])
                path.write_bytes(raw)
                return self.reply(200, {'path': path.relative_to(ROOT).as_posix()})
            p = json.loads(raw or b'{}')
            if url.path == '/api/preview':
                return self.reply(200, {'html': build.md(str(p.get('md', '')), '/')})
            if url.path == '/api/build':
                return self.reply(200, {'build': run_build()})
            actions = {'/api/notice': save_notice, '/api/game': save_game, '/api/event': save_event,
                       '/api/delete': lambda p: remove(p.get('kind'), str(p.get('id', '')))}
            if url.path not in actions:
                return self.reply(404, {'error': '없는 요청입니다.'})
            item = actions[url.path](p)
            return self.reply(200, {'id': item, 'build': run_build()})
        except Refused as e:
            return self.reply(400, {'error': str(e)})
        except ValueError:
            return self.reply(400, {'error': '요청 내용을 읽을 수 없습니다.'})


def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(ROOT)))
    url = f'http://127.0.0.1:{server.server_port}/admin/'
    print(f'관리 화면: {url}\n이 창을 닫으면 관리 프로그램이 꺼집니다.', flush=True)
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    server.serve_forever()


if __name__ == '__main__':
    main()
