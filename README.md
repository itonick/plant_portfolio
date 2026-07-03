# 植物が育つポートフォリオサイト (Plant Growth Portfolio)

スクロールに連動して発光する植物(茎・枝・根・花)が3D空間で成長するポートフォリオサイト。
ページトップの虹色の液体金属のような「種」(3Dオーブ)が、スクロールとともに発芽し、
成長段階が各コンテンツセクションに対応します。

| 段階 | セクション | 進捗 p |
| --- | --- | --- |
| 00 種 SEED | Hero | 0.00〜 |
| 01 発芽 GERMINATION | About | 0.10〜 |
| 02 茎 STEM | Skills | 0.28〜 |
| 03 枝 BRANCH | Works | 0.50〜 |
| 04 蕾 BUD | Career | 0.74〜 |
| 05 開花 BLOOM | Contact | 0.90〜 |

## 技術構成

- [Vite](https://vite.dev/) + vanilla TypeScript(静的サイト)
- [three.js](https://threejs.org/) — 全面固定の WebGL キャンバス、カスタム GLSL シェーダー
- Google Fonts — Shippori Mincho / IBM Plex Mono
- 外部アセットなし(ビジュアルはすべてプロシージャル生成)

## 開発

```sh
npm install
npm run dev      # 開発サーバー
npm run build    # 型チェック + 本番ビルド (dist/)
npm run preview  # ビルドのプレビュー
```

## テーマ変数

URL クエリパラメータで調整できます:

| パラメータ | 値 | 既定 |
| --- | --- | --- |
| `style` | `filament`(線)/ `particle`(点群)/ `wire`(ワイヤ) | `filament` |
| `accent` | 16進カラー(`#` 省略可)。推奨: `6CFFA8` `7FE8FF` `C9A2FF` `FFE08A` | `6CFFA8` |
| `glow` | `0.2`〜`1.5` | `0.75` |

例: `/?style=particle&accent=7FE8FF&glow=1.1`

## 構成

```
index.html            コンテンツ6セクション + HUD マークアップ
src/style.css         デザイントークン・レイアウト・HUD
src/main.ts           スクロール平滑化 (0.07 exp)・HUD・セクション表出・rAF ループ
src/config.ts         テーマ変数 (plantStyle / accent / glow)
src/plant/genPlant.ts 決定論的な植物骨格生成 (mulberry32, seed=20260702)
src/plant/shaders.ts  GLSL (種オーブ / 成長線 / 粒子 / 花 / 胞子)
src/plant/engine.ts   three.js シーン構築・描画
```

## 実装メモ

- スクロール進捗 `p = scrollY / (scrollHeight − innerHeight)` を毎フレーム
  `disp += (target − disp) × 0.07` で平滑化し、成長・カメラ・HUD すべてを駆動
- セクション表出は rAF + `getBoundingClientRect()` 監視
  (iframe 環境で IntersectionObserver が発火しない事例があるため不使用)
- `prefers-reduced-motion` 時は自転・胞子・表出アニメを停止(スクロール連動の成長のみ)
- モバイル(幅 640px 未満)は pixelRatio 上限 1.25 / 胞子 60 点に削減
- 文言(YOUR NAME・経歴・実績・リンク)はプレースホルダーです。公開前に実データへ差し替えてください

デザインリファレンス: `design_handoff_plant_portfolio`(Handoff README / Plant Portfolio.html / Portfolio v2.dc.html)
