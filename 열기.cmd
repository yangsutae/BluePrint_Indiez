@echo off
chcp 65001 >nul
rem 이 폴더를 로컬 서버로 띄우고 기본 브라우저로 연다. 포트는 비어 있는 것을 고른다. 고친 파일이 바로 보이게 브라우저가 저장해 두지 않도록 한다
cd /d "%~dp0"
rem 게임, 행사, 공지의 원본(json, md)으로 페이지를 먼저 만든다. 틀린 곳이 있으면 알리고 멈춘다
python build.py || (pause & exit /b 1)
echo 이 창을 닫으면 서버가 꺼집니다.
python -c "import functools, http.server as h, webbrowser; B = h.SimpleHTTPRequestHandler; H = type('H', (B,), {'end_headers': lambda self: (self.send_header('Cache-Control', 'no-store'), B.end_headers(self))[1]}); s = h.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory='.')); url = f'http://127.0.0.1:{s.server_port}/'; print(url, flush=True); webbrowser.open(url); s.serve_forever()" || pause
