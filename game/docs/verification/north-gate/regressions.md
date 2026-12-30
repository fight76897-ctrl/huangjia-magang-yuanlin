# 北門廣場、中央保安亭與 15 項回歸修復

以正式版 v1.14（`009748d`）為基準，整合[門樓與廣場工程](README.md)。[第三輪原表](../phase3/tests.md)中失敗的 **15 個測試檔已全部通過**。以下按檔案去重，沒有將未跑的製作或歷史資料測試算成通過。

## 怎麼試玩

從北大門進入。門外是 57 米寬的拼石廣場，主拱中央是保安亭，右邊仍是原本的值勤崗。面對中央亭，往左或往右移約 3.6 米再往前走或開車。靠近哪一條車道，哪一側抬桿；離開後自動回落。中間安全島有碰撞，地圖導航會選擇通道。兩名玩家可同時走不同的車道。

**同機位對照：左 v1.14，右整合後。** 兩張均為晴天 10:30、相同視角、相同畫質及人群設定。

![北門廣場、中央亭與車道前後對比](release-front.jpg)

![中央保安亭與兩支獨立升降的車輛閘桿](release-booth.jpg)

![桌面遊戲畫面](release-play.jpg)

<img src="release-portrait.jpg" width="26%" alt="390×844 觸控直屏"> <img src="release-landscape.jpg" width="70%" alt="844×390 觸控橫屏">

## 15 項複測

在 `game/` 使用 Node 26、鎖檔依賴及本機 Chrome。`npm run test:regressions` 依次啟動以下檔案，任一失敗會回傳非零狀態，逐檔結果寫在 `local/test-output/phase3-regressions/results.json`。單跑用 `node tests/<路徑>`；`toon-actions` 使用 `--sample`，不重錄宣傳影片。

| `tests/` 下的檔案 | 本次 | 修復或檢查重點 |
| --- | --- | --- |
| `actors/campus-social-playwright.mjs` | 通過 | 用畫面上真正蒙皮的手部量接觸，保留接近距離檢查；握爪表面間距 1.12 mm。 |
| `actors/friend-scenes.mjs` | 通過 | 固定時鐘及隨機種子，逐段辨認結伴、停步及互動，修正兩人接觸時的對齊。 |
| `actors/motion-regression.mjs` | 通過 | 逐名驗證 45 個片段。鞋尖、後跟及台階落腳修正後，126 組案例維持 2 mm 穿透、0.1 mm 漂移限制。 |
| `actors/pet-contact.mjs` | 通過 | 依掌厚與比例調整撫摸及餵食位置；原測試不改，24,672 幀、193 次接觸判定。 |
| `actors/player-prop-contact.mjs` | 通過 | 依實際穿著檢查衣物、提籃、手機與飲料等，1,488 次檢查，最大穿入 2.94 mm。 |
| `actors/resident-prop-contact.mjs` | 通過 | 改正不同袖型和身材拿書、相機與其他道具的握點與手腕角度。 |
| `actors/skin-lighting.mjs` | 通過 | 正確載入 JSON，依可見皮膚區域取樣，目標差值最大 9.43，仍小於 10。 |
| `actors/toon-actions.mjs --sample` | 通過 | 同時檢查主動畫與疊加層；男女模板的急停各捕獲 25 幀。 |
| `actors/toon-ear-check.mjs` | 通過 | 在現有臉部網格定位兩側耳朵，驗證對稱、耳根覆蓋與輪廓，不再假定耳朵屬於領口。 |
| `actors/toon-expression.mjs` | 通過 | 首次準備模型時修正低頭與眨眼疊加造成的眼皮翻面；兩個模板均驗證，原始 GLB 未改。 |
| `gameplay/poses.mjs` | 通過 | 按實際步距檢查落腳相位、支撐及 19 個姿勢，覆蓋鍵盤與觸控。 |
| `integration/deep-audit.mjs` | 通過 | 逐幀檢查實際角色骨架，依反應時長檢查恢復幀及恢復後移動，另設 5 秒上限。兩組 16 m/s 樣本皆於第 286 幀恢復；未改碰撞或恢復時間。 |
| `integration/explore.mjs` | 通過 | 由現行快捷選單測試春風園天井搜尋、圖書館 6xx 米導航、45 處大堂、11 站、橋面、划船、相簿與日記重載。23 個照片索引全驗，本機解碼 23 張；乾淨檢出缺少私有的 `towerRise.jpg` 時僅該圖標為未測。舊導覽用 `--legacy-survey` 和 `GAME_URL`。 |
| `integration/motion-integration.mjs` | 通過 | 修正同一時戳重算時又起步，檢查連續旋轉、重複求解及縮放後支撐。 |
| `vehicles/mobility.mjs` | 通過 | 以目前的速度校準檢查步行與載具，鍵鼠與觸控各驗五種移動方式的中軸阻擋及左右通行；不改遊戲速度。 |

## 北門效能

在同一部 RTX 5060 電腦用 Chrome 159 比對。舊版從 Git 讀取 `009748d` 的實際來源並核對資產。固定鏡頭、種子、時刻、天氣和畫質，關閉人群、交通與自動畫質，暖機 72 幀後各取 150 個間隔。合批門拱、牆面、檐頂等靜態構件，兩支活動閘桿保持獨立。數字為瀏覽器回呼間隔，不等於真機耗時或整體幀率提升。

| 視窗與畫質 | 中位 ms，前 → 後 | P95 ms，前 → 後 | 繪製中位，前 → 後 | 增幅 |
| --- | ---: | ---: | ---: | ---: |
| 桌面 1440×900，2 | 5.4 → 4.9 | 7.1 → 6.9 | 388 → 399 | 2.84% |
| 直屏 390×844，1 | 4.2 → 3.3 | 7.2 → 3.6 | 188 → 198 | 5.32% |
| 橫屏 844×390，1 | 3.4 → 3.3 | 4.6 → 3.6 | 188 → 198 | 5.32% |

## 其他驗收

- 通過：`npm run docs:dependencies`、`npm run check:modules`、`npm run check:repo`、`npm run build`、`npm test`、`npm run test:offline`、`node tests/actors/character-delivery.mjs`、`node --test tests/integration/repo-tools.mjs`（21/21）。
- 通過：`node tests/world/north-gate.mjs`（10,716 處地面取樣）、`npm run test:field`（47 個室外地點與本機渲染參照）、`npm run test:interiors`（2,106 個情境，沒有重錄）。中央島正反向攔車、兩側車道雙向放行，另測鍵鼠及觸控各 44 條軌跡。
- 通過：`npm run test:minimap`、`node tests/presentation/hud.mjs`、`MOBILE_ENGINE=chromium` 下的 `node tests/integration/mobile-play.mjs`。巡覽曾遇到通知遮住「建筑与房间」；現於快捷選單開啟時暫隱通知，收起後可繼續點擊，已補回歸。
- 雙人道閘：`node tests/world/north-gate-sync.mjs` 在同機兩個分頁驗證九組開合與同時抬桿、回落。沿用玩家位置同步，不新增封包欄位。
- 未測：實體手機、iOS WebKit、跨裝置公網與實際麥克風。本次以原 15 項和受影響的模組為範圍，並非第三輪全部 226 檔的完整重跑。
