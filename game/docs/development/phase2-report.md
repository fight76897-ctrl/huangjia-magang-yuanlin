# MGCollege 第二輪驗收報告

本輪在 `feat/gta-phase2` 完成。以 `main` 的 `25c68fa` 為起點，合入 #5 `2a689e0` 與 #6 `b44bcc0`，不合併回 `main`。只建置 `game/dist/index.html`，根目錄下載頁和 ZIP 仍是原版。沒有新增依賴、替換素材、重寫歷史或執行發布命令。

## 怎麼試玩

1. 在 `game/` 使用 Node 26 執行 `npm ci`、`npm run build`，瀏覽器直接開啟 `dist/index.html`。斷網可單人遊玩。手機點小地圖，桌面也可按 M，在「设目的地」選一個地方；藍色路線優先，抵達或清除後回到任務。F2 可隱藏介面。
2. 在網址結尾加 `#room303` 進宿舍，從房間工具休息存檔、換裝或看任務。其他樣板房：如意坊二樓小吃街、圖書館自習室（`#study`）、秋實堂四棟二樓局解實驗室（`#anatomy`）。按 O 或點天氣圖示，調整時段與天氣看燈光變化。
3. 10:00 去自習室窗邊找林知夏，或去北門值勤崗旁選「和王叔交谈」；14:00 去綜合館主球場（`#court`）找陈宇航。招呼、聊天、同行、合照會累積好感；這三人各有一段 40 分解鎖的小事件。
4. 手機「马岗外卖」完成一單普通配送，按 J 或由手機開日記，進「主线」。六章沿用累計 1、3、5、7、9、11 單的門檻。可從日記等待收餐時段，關掉回覆後也可續談。第六章在 19:00 至次日 06:00 前取錄音筆，15:00 至 18:00 到秋實堂一棟五樓數字語音室交餐，雨天延至 21:00。飯局、社團及校貓可獨立遊玩。
5. 11:45 去春華堂或秋實堂看下課人流，18:24 去如意坊南側逛糖水夜檔。室外步行、無其他互動時累計約 70 至 120 秒首次抽取隨機事件，拼傘只在下雨時出現。追捕時可進室內藏身 6 秒（樓梯間除外）、回宿舍真正換裝，或在寬度不超過 4 米的步道上以超過每秒 1 米的速度步行，與保安保持超過 16 米達 4 秒。

## 分步交付

| 步驟 | 提交 | 重點檔案與驗收 |
| --- | --- | --- |
| 0 | `a545d2c` | 保存原版與合併後對照，記錄環境及既有失敗。只在工作分支合併。 |
| 1 | `c81b8eb` | `package.json`、`missions.js`、`routes.js`、`room-decor.js`。共用地面箭頭，修正車邊合法起點；同種子 Fisher–Yates 洗牌後穩定排序。先比對再重錄，無特殊引擎參數連跑三次一致。 |
| 2 | `31af810` | `minimap.js`、`minimap.css`。圖標讓位、觸控聯機欄與任務卡排版，測旋轉、貼邊、尋路、到達、取消、F2。 |
| 3 | `ad9f1dd` | `rooms/lived-in.js`、`activities.js`、`room-life.js`、`indoor-life.js`、`environment.js`、`main.js`。先做 303，再做另三間，靜態合批、天候照明、室內人物、環境音、各三個互動點和 300 ms 門轉場。 |
| 4 | `7cc3dbf` | `affinity.js`、`narrative/dialogue/`、`named-social.js`、`npc-reactions.js`。24 位具名角色、三份對話圖共 28 個可達節點，23 種路人身分各 8 句，碰撞記憶及圍觀。 |
| 5 | `db1357b` | `main-story.md`、`order-book.js`、`main-story.js`、`order-trails.js`、`order-camera.js`、`delivery.js`。三幕六章、線索日記、找物、競速、跟隨、實拍、夜巡、可跳過鏡頭及三結局。 |
| 6 | `22559d0` | `campus-rules.js`、`encounters.js`、`street-events.js`、`campus-rhythm.js`、`multiplayer.js`、`remote-players.js`。追捕星級、三種脫身、單車、趕考、拼傘、校貓、錯送、三處聚點、兩處下課人流及聯機修正。 |
| 7 | `e759515` | 功能索引、依賴核對、驗收圖；修正日記誤記、聯機欄、橫屏通知、上車鏡頭、吊燈視線與實驗桌互動，控制下課人群成本。報告另以文件提交附上。 |

## 對照與測試

Windows、Node 26.13.1、Chrome。下表的「合併後」是僅合入 #5、#6 的基準，與本輪功能完成後區分。檢查、測試和建置均由 `game/` 執行。

| 指令 | 原版 main | 合併後 | 第二輪 |
| --- | --- | --- | --- |
| `npm ci`、`npm run check:repo`、`npm run build` | 通過 | 通過 | 通過 |
| 單檔大小（bytes） | 58,260,854 | 58,272,646 | 58,359,611 |
| `npm test`、`npm run test:teaching`、`npm run test:offline` | 通過 | 通過 | 通過 |
| `node tests/presentation/hud.mjs` | 失敗 | 通過 | 通過 |
| `minimap.mjs`、`minimap-play.mjs`、`interior-snapshot.mjs` | 未測：當時尚無 | 通過 | 通過，已整合為 `test:minimap`、`test:interiors` |

- **原版失敗**：觸控電腦的 Chrome 在 `hasTouch:false` 仍報 10 點觸控，原 HUD 第 32 行把它判作鍵鼠。合併版已有純鍵鼠測試設定。合併後首次重裝遇到舊開發伺服器鎖檔，釋放後重跑通過。未重現雲端的 25 秒漫遊載入或 30 秒教學入口逾時，未調大原測試逾時。
- **通過**：`npm run docs:dependencies`、`npm run check:modules`、`node --test tests/integration/repo-tools.mjs`（21 項，首次因 Windows 建立連結權限受限，取得權限後原樣重跑），以及 CI 的地圖、骨架、步態、動畫、成對接觸、載具、碰撞、人群、圍欄、湖岸和校園活動測試。
- **室內通過**：45 站、247 層、2,106 個快照案例。洗牌影響 42 站 1,156 例，四房升級影響 17 站 657 例，僅網格或實例數變動，非視覺等價證明。先列差異、確認範圍，再移除舊 JSON 重錄。走道最初 8 個阻擋點已修正，`node tests/world/room-directory.mjs --geometry` 重測 1,045 例、8,391 錨點零問題。`room-life`、教室、環境、四房光照和門轉場通過。
- **人物與劇情通過**：`npc-dialogue`、`npc-social-play`、`npc-reactions`、`named-people`、`named-flight`、`couple-impact`、`main-story`、`main-story-play`、`order-trails`、`order-trails-play`、`order-epilogue`、攝影、飯局規則與離線整合、`banquet-resume`。64 種選擇逐章重載，結局分布「明早再听」32、「六人合播」16、「一人耳机」16。17 個瀏覽器情境涵蓋換班、晴雨、觸控和三種結局。並行時一次取餐輪詢逾時，改為核對實際更新幀後全組重跑通過。飯局測試原固定 `v1.02`，改驗來源頁、離線中繼資料及標題一致，保留原有劇情及聲音斷言。
- **街頭與聯機通過**：`missions-rules`、`campus-rules`、`pursuit`、`escape-play`、`street-events`、`street-events-play`、`campus-rhythm`、`campus-sandbox`、`multiplayer`、`multiplayer-bed`、`room-sync`、`MOBILE_ENGINE=chromium` 的 `mobile-play`。同機兩頁測到好友上車讓位、跨房隱藏、換裝、床姿、同步天氣及退房。額外同步查核 29 項、載客與版面查核 71 項通過；監看的 167 個共用資源換房時未被釋放。

- **收尾複驗通過**：觸控電腦的聯機欄取消衝突的底部定位。橫屏通知避開操作列；收起手機立刻上車時清掉殘留的手機鏡頭，再驗後視轉向。局解的圖譜與複習卡互動點移到桌邊，三個點以實際行走、鍵盤 E 和觸控點按各驗一遍，六次都開啟正確內容。自習室兩盞吊燈移離招牌視線。最後兩次調整的室內快照均一致，未重錄。

## 效能

同機、同時段、同天氣、同畫質、固定人物與人群密度 1。時間為瀏覽器相鄰動畫回呼的間隔中位數，含排程等待，不等於 GPU 耗時。室外以合併後如意坊 10:30 晴天為基準，固定轉鏡、暖機後取 180 個間隔，前後位置、相機、朝向及設定逐項一致。

| 視窗 | 幀間隔中位 ms，基準 → 首輪 | p95 ms，基準 → 首輪 | draw calls 中位，基準 → 首輪 | 終版複測 ms / calls |
| --- | --- | --- | --- | --- |
| 桌面 1280×800，畫質 2 | 14.3 → 13.9 | 24.9 → 23.3 | 463 → 462 | 15.1 / 462 |
| 直屏 390×844，畫質 1 | 5.8 → 7.0 | 8.7 → 16.1 | 378 → 378 | 7.8 / 378 |
| 橫屏 844×390，畫質 1 | 11.9 → 17.1 | 38.6 → 44.5 | 542 → 543 | 12.8 / 543 |

終版獨立複測的 p95 依序為 25.6、16.9、44.8 ms。三種視窗均與各自基準逐項核對相機位置與方向、角色位置、時間、天氣、密度和畫質。

室內為步驟 3 獨立配對，正午晴、每間 90 個間隔，桌面 960×540 畫質 2、直屏 390×844 畫質 1。四房手機 draw calls 最大增幅 **1.98%**，低於 20% 限制。

| 場景 | 直屏 ms | 直屏 calls | 桌面 ms | 桌面 calls |
| --- | --- | --- | --- | --- |
| 303 宿舍 | 18 → 20 | 194 → 196 | 31 → 31 | 209 → 211 |
| 如意坊二樓小吃街 | 31 → 16 | 240 → 240 | 32 → 54.5 | 322 → 322 |
| 圖書館自習室 | 28.5 → 16 | 101 → 103 | 29.5 → 29.5 | 184 → 186 |
| 局解實驗室 | 16 → 16 | 108 → 108 | 29.5 → 16 | 142 → 142 |

移開遮擋招牌的吊燈後，自習室另行同機位複測為桌面 30 ms / 186 calls、直屏 21.5 ms / 103 calls。表格保留最初整組比較，不以較快單次結果覆蓋原數據。

## 決策與限制

- 自訂目的地不寫存檔，任務仍獨立計時。好感從舊招呼、聊天、同行、合照折算 2、3、5、8 分，階段起點 0、10、40、80。保留 `smu:delivery:1` 和 `smu:encounters:v2`，新增的 `order:*`、`trail:*`、`base:*`、`named:<id>:affinity` 及對話旗標只有布林或有限數字。交餐與回覆分開保存，重載不重複發錢。舊 `unsigned:*` 旗標、原六章文字、飯局及鎖檔保留。
- 第六章 `later` 為「明早再听」；`listen` 且 `clue1` 至 `clue5` 至少三條為「六人合播」，少於三條為「一人耳机」。安全駕駛獎也能設 `unsigned:favor`，不再因此誤記第二章回覆。
- 追捕門檻、禁駕、原 28 米 8 秒規則保留。街頭邀請共享原排程，讓位給任務、飯局和聯機好友；個人插曲及街頭角色不作網路玩家。畫質 1、晴天、正常密度下每處額外兩名下課角色。原地單幀開關新增群組，光影社 448 → 535、秋實堂 371 → 428，非整段遊戲平均。
- **已知問題**：小吃街偶有長幀，桌面 p95 從 2,377 到 2,696 ms，單獨複測中位回到 32 ms，仍有長幀。戶外直屏複測中位比基準多 2.0 ms，不能由繪製次數接近推論全遊戲提速。聯機同乘時乘客視角的頭頂名牌偶有重疊。測試有使用指定時段、角色位置、進度和連續小步，並非從零全程手動遊玩。
- **未測**：實體手機及 iOS WebKit（本機缺該引擎）、跨裝置公網與實際麥克風（僅同機 Chrome 和本機中繼）；無 GPU 雲端環境未取得。沒有執行 `release:offline`，未發布新版 HTML 或 ZIP。

## 驗收資料

共 [29 張 JPG](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/tree/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/verification/phase2)，每步 2 至 4 張，最大 253,970 bytes。`00-desktop`、`00-portrait` 和 `07-landscape-before` 對應 `07` 的同視角終版。四房對照圖左為改前、右為改後；`06-class`、`06-stall` 為整合前同一聚點模組的代表畫面，正式接線另經桌面及觸控回歸。

[宿舍前後](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/verification/phase2/03-dorm303.jpg) · [逐房變更清單](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/development/phase2-rooms.md) · [三幕大綱](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/narrative/main-story.md) · [決策](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/development/decisions.md) · [功能索引](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/blob/e7595158fd6ba8de8fe888d6e3b0d8209bc2ad75/game/docs/architecture/module-index.md)
