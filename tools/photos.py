"""행사 사진을 기록 페이지에 맞게 줄여 번호를 붙인다. Pillow가 필요하다(pip install pillow).

    python tools/photos.py <원본 사진 폴더> events/03/photos

찍은 시각(사진 정보에 없으면 파일 이름) 순서로 01.jpg, 02.jpg …를 만든다. 긴 변 1600px, JPG 품질 82.
받는 폴더에 이미 번호 사진이 있으면 그다음 번호부터 붙이고, 원본 폴더는 건드리지 않는다.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

LONG_SIDE, QUALITY = 1600, 82
KINDS = {'.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff'}   # 아이폰 HEIC는 먼저 JPG로 바꿔 넣는다


def taken(path):
    try:
        with Image.open(path) as im:
            return im.getexif().get_ifd(0x8769).get(36867) or im.getexif().get(306) or ''
    except OSError:
        return ''


def main(src, dst):
    src, dst = Path(src), Path(dst)
    files = sorted((p for p in src.iterdir() if p.suffix.lower() in KINDS), key=lambda p: (taken(p), p.name))
    if not files:
        print(f'{src}에 사진이 없다.')
        return 1
    dst.mkdir(parents=True, exist_ok=True)
    start = max((int(m[1]) for p in dst.iterdir() if (m := re.fullmatch(r'(\d+)\.jpg', p.name))), default=0) + 1
    for n, path in enumerate(files, start):
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im).convert('RGB')
            im.thumbnail((LONG_SIDE, LONG_SIDE))
            im.save(dst / f'{n:02d}.jpg', quality=QUALITY, optimize=True)
        print(f'{path.name} → {n:02d}.jpg')
    print(f'{len(files)}장을 {dst}에 넣었다.')
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    sys.exit(main(*sys.argv[1:]))
