@echo off
chcp 65001 >nul
rem 관리 프로그램을 켜고 관리 화면을 브라우저로 연다. 이 컴퓨터에서만 열리고, 창을 닫으면 꺼진다
cd /d "%~dp0"
python admin\server.py || pause
