CREATE TABLE IF NOT EXISTS sync (
  path TEXT PRIMARY KEY,   -- 'sync/<sha256>.json'（旧 Vercel Blob と同じ名）
  doc  TEXT NOT NULL,
  ver  INTEGER NOT NULL DEFAULT 0
);

-- 学習記録（追記のみ。2026-11-24）。1 回の採点・出題＝1 行。(owner,id) の一意で同じ行を何度送っても 1 行になる
CREATE TABLE IF NOT EXISTS rev (
  seq   INTEGER PRIMARY KEY AUTOINCREMENT,   -- サーバー採番。端末は「ここまで受け取った」位置に使う
  owner TEXT NOT NULL,                        -- 同期先の置き場所名（sha256）。コードそのものは持たない
  id    TEXT NOT NULL,                        -- 端末ID＋端末内連番（端末が付ける）
  t     INTEGER NOT NULL,                     -- 時刻 ms
  w     TEXT NOT NULL,                        -- カード id（デッキ:語）
  k     INTEGER NOT NULL,                     -- 種別 0 開示／1 先に答える問い／2 頁末の確認／3 操作（★・メモ）
  ok    INTEGER,                              -- 客観の正誤 1/0（無ければ NULL）
  ms    INTEGER,                              -- 開くまでの時間 ms
  j     INTEGER,                              -- 主観の段階 0/1/2
  UNIQUE(owner, id)
);
CREATE INDEX IF NOT EXISTS rev_owner_seq ON rev(owner, seq);
CREATE INDEX IF NOT EXISTS rev_owner_t ON rev(owner, t);
