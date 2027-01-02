# LEXICON

[![test](https://github.com/fromyuma712-eng/lexicon/actions/workflows/test.yml/badge.svg)](https://github.com/fromyuma712-eng/lexicon/actions/workflows/test.yml)
[![word data: CC BY-SA 4.0](https://img.shields.io/badge/word%20data-CC%20BY--SA%204.0-blue.svg)](LICENSE-DATA.md)
![platform: web](https://img.shields.io/badge/platform-web-lightgrey.svg)

日本語 | [English](README.en.md)

英単語を覚えるための単一 HTML の学習アプリ。公開版は https://lexicon-8ot.pages.dev/ で動いている。外部のライブラリに依存せず、学習の記録は端末内に保存し、同期コードで繋いだ端末どうしだけが揃う。

![携帯の画面](docs/screen.png)

## 特徴

- **思い出してから答えを見る**：語義を出す前に想起の工程を挟む
- **間隔反復**：正解を重ねた語ほど出題間隔が伸び、忘れかけた頃に再び出る。知っていた語は1操作で外れる
- **4つの練習**：単語、文法（TOEIC Part 5 形式の自作問題）、聴解、速読
- **端末をまたぐ同期**：語ごとに新しい方の記録を採り、削除は時刻で覚える。併合は順序によらず同じ結果になる
- **オフラインで起動**：電波が弱いときは控えに切り替える

## 収録（6,108語・カード 6,719）

| デッキ | 枚数 |
| --- | ---: |
| TOEIC | 2,670 |
| 熟語・連語 | 205 |
| ACADEMIC | 1,059 |
| 英検2級 | 462 |
| 関関同立 | 424 |
| IT・開発 | 505 |
| 頻出基礎語 | 1,394 |

各カードは見出し語・品詞・意味・例句・例句の和訳を持つ。意味と例句は自作で、市販の単語帳の訳・例文・並びは使っていない。

## 必要なもの

使うだけなら現行のブラウザ。作り直すには Python 3。依存パッケージはない。

## 導入

```bash
git clone https://github.com/fromyuma712-eng/lexicon.git
cd lexicon
python3 build.py
```

`public/` を静的ホスティングに置けば、同期を除くすべてが動く。

## 使い方

開いたらデッキを選び、語を見て意味を思い出してから「答えを見る」を押し、出来具合を選ぶ。記録はブラウザのデータを消すと失われる。

## 同期サーバー（任意）

Cloudflare Pages Functions と D1 で動く。`wrangler.toml.example` を `wrangler.toml` に写して D1 の ID を入れ、`schema.sql` を適用し、Pages の秘密値 `SYNC_ADMIN_KEY` を設定してから配信する。同期コードそのものは保存せず、sha256 の値で置き場所を作る。新しい同期先を作れるのは管理鍵を持つ者だけで、本文の大きさは読み込みながら検査する。

## 開発

| 変えたいもの | 場所 |
|---|---|
| 画面 | `src/shell.html`、`src/ui/`、`src/styles/` |
| 出題と記録 | `src/core/`、`src/features/` |
| 語のデータ | `src/data/` |
| 同期 API | `functions/` |

```bash
python3 build.py
node test/smoke.mjs
```

CI は、`public/` が原本と一致することと、画面が例外なく開いて1枚を学習できることを確かめる。`test/sync_test.mjs` と `test/log_test.mjs` は、動かしているサーバーに対する結合試験である。

## 旧版

2026年10月時点の版は、タグ [`v1.0.0`](https://github.com/fromyuma712-eng/lexicon/tree/v1.0.0) に残している。

## 貢献

不具合の報告や提案は [Issues](../../issues) へお願いします。手順は [CONTRIBUTING.md](CONTRIBUTING.md)、脆弱性の報告は [SECURITY.md](SECURITY.md) を見てください。版ごとの変更は [CHANGELOG.md](CHANGELOG.md) にまとめています。

## AI の使用について

コードと意味・例句の大半は、生成 AI（Anthropic の Claude、OpenAI の ChatGPT／Codex）に書かせた。作者は学習方式の要求、デッキの構成、収録の可否と出典の線引きを決め、実機で使いながら直した。

## ライセンス

- **語表に基づくデータ**（`src/data/core.js`、`src/data/plus.js`、`src/data/bands.js` と、生成物の該当部分）：[CC BY-SA 4.0](LICENSE-DATA.md)。
- **それ以外のコードとデータ**：[LICENSE](LICENSE)。閲覧と学習のための利用は自由、再配布は認めない。
- 書体（Lexicon Serif は IBM Plex Serif の改変版、Archivo）は SIL Open Font License 1.1（`third_party/`）。画面の土台は Astro Structural（MIT、`src/LICENSE-astro-structural.txt`）。
