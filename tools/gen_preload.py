#!/usr/bin/env python3
"""[bootbar] index.html의 modulepreload 목록을 만듦 — 프로그램 파일(js)을 '하나 받고 → 그 안의 import를 보고 → 다음'이 아니라 처음부터 한꺼번에 요청하게.
main.js에서 시작해 정적 import/export … from 을 따라가 쓰는 파일만 모음(동적 import()는 뺌 — 필요할 때 받음).
로딩 바의 파일 수(JS_N)도 같이 맞춤.

  python3 tools/gen_preload.py          # index.html 고침
  python3 tools/gen_preload.py --check  # 목록이 맞는지만 확인 (틀리면 종료 코드 1) — tools/tests/boot_bar.js가 부름

새 js 모듈을 추가하거나 import를 바꾸면 이걸 돌릴 것 (안 돌려도 게임은 돌지만 그 파일만 늦게 받음).
"""
import os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static', 'game')
JS = os.path.join(ROOT, 'js')
IMP = re.compile(r'''^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]''', re.M)

def strip_comments(src):
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    return re.sub(r'(?m)^\s*//.*$', '', src)

def crawl(start='main.js'):
    seen, order, stack = set(), [], [start]
    while stack:
        f = stack.pop(0)
        if f in seen: continue
        seen.add(f); order.append(f)
        src = strip_comments(open(os.path.join(JS, f), encoding='utf-8').read())
        for m in IMP.finditer(src):
            rel = m.group(1) or m.group(2)
            p = os.path.normpath(os.path.join(os.path.dirname(f), rel)).replace('\\', '/')
            if p not in seen: stack.append(p)
    return order

def build(index):
    files = crawl()
    lines = '\n'.join(f'  <link rel="modulepreload" href="js/{f}">' for f in files)
    block = f'<!-- modulepreload:start (tools/gen_preload.py가 만듦 — 손으로 고치지 말 것) -->\n{lines}\n  <!-- modulepreload:end -->'
    if '<!-- modulepreload:start' in index:
        out = re.sub(r'<!-- modulepreload:start.*?<!-- modulepreload:end -->', lambda m: block, index, flags=re.S)
    else:
        out = index.replace('</head>', '  ' + block + '\n</head>', 1)
    out = re.sub(r'var JS_N = \d+', f'var JS_N = {len(files)}', out)
    return out, files

if __name__ == '__main__':
    p = os.path.join(ROOT, 'index.html')
    cur = open(p, encoding='utf-8').read()
    new, files = build(cur)
    if '--check' in sys.argv:
        ok = new == cur
        print(f'modulepreload {len(files)} files:', 'ok' if ok else 'STALE — python3 tools/gen_preload.py 를 돌릴 것')
        sys.exit(0 if ok else 1)
    open(p, 'w', encoding='utf-8').write(new)
    print(f'index.html: modulepreload {len(files)} files')
