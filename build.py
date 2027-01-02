# -*- coding: utf-8 -*-
"""LEXICON のビルド。src/ を結合して public/index.html（単一の HTML）を作る。標準ライブラリのみ。
  python3 build.py
"""
import os, shutil
ROOT = os.path.dirname(os.path.abspath(__file__))
S = lambda *p: os.path.join(ROOT, 'src', *p)
def rd(*p): return open(S(*p), encoding='utf-8').read()

DATA = ['toeic', 'acad', 'eiken2', 'kkdr', 'it', 'core', 'supp', 'plus', 'phrase', 'senses', 'grammar', 'reading', 'listening', 'bands']
CORE = ['store', 'glyphs', 'voice', 'srs', 'model', 'book', 'sync', 'revlog', 'home', 'goal']
UI = ['book', 'shell', 'list_settings', 'fan', 'home']
FEATURES = [f[:-3] for f in sorted(os.listdir(S('features')))] if os.path.isdir(S('features')) else []
CSS = ['fonts', 'base', 'book', 'home', 'faces']

# 骨組みを借りた元の許諾（MIT）。消さない
LICENSE = '<!-- 画面の骨組みの許諾（Astro Structural。消さずに残す）\n' + open(os.path.join(ROOT, 'src', 'LICENSE-astro-structural.txt'), encoding='utf-8').read().strip() + '\n-->'
# 外観は描く前に決める（明暗のちらつきを防ぐ）
THEME = open(os.path.join(ROOT, 'src', 'theme.js'), encoding='utf-8').read().strip()

def assemble():
    css = '\n'.join(rd('styles', n + '.css') for n in CSS)
    data = []
    for n in DATA:
        t = rd('data', n + '.js')
        data.append(t)
    js = '\n'.join(data)
    js += '\n' + '\n'.join(rd('core', n + '.js') for n in CORE)
    js += '\n' + '\n'.join(rd('features', n + '.js') for n in FEATURES)
    js += '\n' + '\n'.join(rd('ui', n + '.js') for n in UI)
    js += '\n' + rd('ui', 'boot.js')
    html = ('<!DOCTYPE html>\n%s\n<html lang="ja"><head><meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
            '<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#22303C">\n'
            '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">\n'
            '<meta name="apple-mobile-web-app-title" content="LEXICON"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png">\n'
            '<title>LEXICON — 語彙台帳</title>\n<style>\n%s\n</style>\n<script>%s</script></head>\n<body data-face="home">\n%s\n<script>\n%s\n</script></body></html>\n'
            % (LICENSE, css, THEME, rd('shell.html'), js))
    return html

if __name__ == '__main__':
    out = os.path.join(ROOT, 'public')
    os.makedirs(out, exist_ok=True)
    html = assemble()
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
    for name in os.listdir(S('pwa')):           # オフライン起動と像
        shutil.copyfile(S('pwa', name), os.path.join(out, name))
    print('lexicon %d KB' % (len(html) // 1024))
