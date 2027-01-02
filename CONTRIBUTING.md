# 貢献の手引き

個人で保守しているため、返信には時間がかかることがあります。日本語と英語のどちらでも受け付けます。

## 不具合の報告と提案
[Issues](../../issues) の雛形を使ってください。権利や個人情報のある画像・本文・データは添付しないでください。

## 変更の提案（Pull Request）
1. 大きな変更は、先に Issue で相談してください。
2. 次の試験を通してください。
   ```bash
   python3 build.py && node test/smoke.mjs
   ```
3. コミットの件名は [Conventional Commits](https://www.conventionalcommits.org/ja/)（`feat:` `fix:` `docs:` など）に合わせてください。

取り込んだ変更は、対象のファイルと同じ利用条件（[README のライセンス](README.md#ライセンス)）で公開します。
