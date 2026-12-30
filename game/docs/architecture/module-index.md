# 功能索引

先從需求找入口，再用[依賴表](dependencies.md)確認會受影響的呼叫端。[工程概覽](overview.md)說明啟動流程，[資源製作](asset-pipeline.md)和[動畫流程](animation-pipeline.md)說明來源與輸出。

## 按需求尋找

| 需求 | 先看這裡 | 修改與驗證要點 |
| --- | --- | --- |
| 修改人物走路 | [步態](../../src/actors/animation/avatar-gait.js)、[控制器](../../src/physics/movement/motion.js) | 步長、相位與腳掌接地在前者。移動速度與地面狀態在後者。檢查慢行、跑步、樓梯及男女模板。 |
| 更換髮型 | [髮型表](../../src/actors/wardrobe/hair-styles.js)、[外觀](../../src/actors/wardrobe/character-look.js) | 對齊 GLB 節點和 `hairId`，保留 `migrateHair` 對舊存檔的對應。 |
| 增加路邊車輛 | [停車](../../src/vehicles/traffic/rides.js)、[車模](../../src/vehicles/traffic/fleet-models.js) | 從 `roadsideFleet()` 找停放點，檢查出入口、碰撞半徑、取還和重載。 |
| 調整好友賽車 | [賽道選單](../../src/gameplay/party/games/races.js)、[聯機賽程](../../src/gameplay/missions/friend-race.js)、[漂移與氮氣](../../src/vehicles/drift.js) | 檢查雙方邀請、起跑位置、排名、氮氣顯示和退出。漂移判定在[移動控制器](../../src/physics/movement/motion.js)。 |
| 調整派對遊戲 | [大廳](../../src/gameplay/party/party.js)、[遊戲清單](../../src/gameplay/party/games/index.js)、[動作與鏡頭](../../src/gameplay/party/stage.js) | [離線實機](../../tests/gameplay/party-play.mjs)檢查人數、開局、退出和觸控。[動作測試](../../tests/gameplay/party-combat.mjs)覆蓋衝撞、閃避及射擊重生。 |
| 修改好友彩頭 | [協議與結算](../../src/gameplay/party/stakes.js)、[錢包](../../src/gameplay/economy/commerce-wallet.js) | [雙端測試](../../tests/gameplay/party-stakes.mjs)確認雙方同意、實際餘額、取消、平局及重賽。 |
| 調整聯機聊天與語音 | [手機聊天](../../src/gameplay/social/chat.js)、[距離語音](../../src/gameplay/multiplayer/voice.js)、[遠端角色](../../src/gameplay/multiplayer/remote-players.js) | 以[雙人測試](../../tests/gameplay/multiplayer.mjs)檢查打字預覽、私信、開麥按鈕和退房。實際收音及跨裝置通話另測。 |
| 修改人物撞飛 | [接觸](../../src/physics/collision/life.js)、[反應](../../src/physics/impact/npc-flight.js)、[關節](../../src/physics/ragdoll/impact-rig.js) | 分別定位命中、`responseFor` 分級和關節約束。檢查低速接觸與起身。 |
| 修復衣服穿模 | [人物來源](../../art/characters/blender/)、[衣片](../../tools/blender/characters/tailor.py)、[服飾測試](../../tests/actors/garment-fit.mjs) | 先確認搭配與姿勢，區分權重、衣片幾何和可見層。保留手工修正。 |
| 增加校園回憶 | [觸發條件](../../src/narrative/memories/encounters.js)、[事件](../../src/narrative/events/medical-story.js) | 確認事件 ID、時段與前置記錄，檢查自由選擇、退出、重試及載入。 |
| 修改開場白 | [開場文字](../../index.html)、[開場控制](../../src/core/main.js) | `.welcome` 內改文案。`showWelcome()` 處理進入與略過，保留帶地點雜湊的直達入口。 |
| 增加任務、賽事或活動 | [任務總控](../../src/gameplay/missions/missions.js)、[外賣](../../src/gameplay/missions/delivery.js)、[賽道](../../src/gameplay/missions/race.js)、[定向越野](../../src/gameplay/missions/orienteering.js)、[手機頁](../../src/presentation/phone/phone-apps.js) | 同時只進行一個任務，經 `kit.begin` / `kit.clear` 登記。提供 `goal`、`bar`、`caught`、`cancel`，並檢查鍵鼠與觸控。測試 `tests/gameplay/missions-rules.mjs` |
| 調整四項球類 | [持拍對戰](../../src/gameplay/sports/court/racket-match.js)、[籃球](../../src/gameplay/sports/court/street-ball.js)、[球路](../../src/gameplay/sports/court/ball-flight.js) | 難度在各檔開頭的規則表。先跑 `tests/gameplay/court-rules.mjs`，再跑 `tests/gameplay/club-games.mjs` |
| 調整校園情侶 | [人選、動作與台詞](../../src/actors/npc/campus-couples.js)、[散步與亭子](../../src/actors/npc/campus-social.js) | 比例在 `castOf`，坐姿間距在 `cuddle`。測試 `tests/actors/campus-social-people.mjs` |
| 增加衣服花色 | [花色與搭配](../../src/actors/wardrobe/cloth-design.js)、[外觀](../../src/actors/wardrobe/character-look.js) | 在 `designNames` 末尾追加名稱，在 `clothDesign` 加對應分支。路人由 `outfitFor` 搭配。檢查遠近兩種模型及 `tests/actors/skin-tone.mjs` |
| 調整球場與操場的人 | [人員與時段](../../src/actors/npc/athletes.js)、[半場籃球](../../src/actors/npc/pickup-game.js) | 人數上限按畫質分級，雨天與深夜散場 |
| 調整握拍與牽手 | [握拍](../../src/actors/rig/racket-grip.js)、[手臂](../../src/actors/rig/arm-hold.js)、[手指](../../src/actors/rig/fingers.js) | 手腕彎曲上限在 `armHold`。測試 `tests/actors/pair-contact.mjs` |
| 更換房間配色與擺設 | [配色與地面](../../src/world/interiors/room-themes.js)、[擺設](../../src/world/interiors/room-decor.js) | 按樓、樓層和名稱分配，保留門、座位與互動點的位置 |
| 增加商店商品 | [商品表](../../src/gameplay/shopping/commerce-catalog.js)、[錢包](../../src/gameplay/economy/commerce-wallet.js) | 追加穩定 ID、分類和整數金額，檢查架位、結帳、餘額及物品持久化。 |
| 修改建築 | [建築組裝](../../src/world/buildings/architecture.js)、[校園座標](../../src/world/map/layout.js)、[校園考證](../campus/Campus-evidence.md) | 從專屬建築檔調整外觀。核對入口、樓層、道路與可行走區。 |
| 修改室內房型 | [房型註冊表](../../src/world/interiors/rooms/registry.js)、[樓層與尺寸](../../src/world/interiors/rooms/profile.js)、[宿舍範例](../../src/world/interiors/rooms/dorm.js) | 依順序選用 `builder(k,ctx)`，只有明確回傳 `false` 才繼續匹配。共用外殼與釋放仍在 [interior](../../src/world/interiors/interior.js)。用 `node tests/world/interior-snapshot.mjs` 與重構前的[原版快照](../../tests/world/interior-snapshot.json)比對，再跑 `npm run test:teaching` 及 `npm run test:offline`。 |
| 優化遊戲幀率 | [主循環](../../src/core/main.js)、[人流](../../src/actors/npc/crowds.js)、[角色陰影](../../src/presentation/lighting/character-shadows.js) | 在相同相機、天氣、人口及畫質下量測 `frame`、`resize` 和自動畫質，記錄裝置與解析度。 |

## 模組責任

表中資源相對於模組根目錄。上下游按檔案直接引用彙整，反向關係見[依賴表](dependencies.md)。命令由專案根目錄執行，`.mjs` 可用 `node` 直接啟動。

| 模組與功能 | 入口和主要資源 | 修改方式與保護接口 | 對應測試 |
| --- | --- | --- | --- |
| `core` 啟動、輸入、模擬時間與主循環 | [main.js](../../src/core/main.js)、根目錄 `index.html`、瀏覽器設定 | 在 `boot` / `frame` 接入系統，保留初始化次序、`openStop`、鍵鼠及觸控事件。 | [自由探索](../../tests/integration/free-roam.mjs)、[離線](../../tests/integration/offline-explorer.mjs) |
| `world` 地圖、建築、室內、水域、植被與道路 | [layout](../../src/world/map/layout.js)、[architecture](../../src/world/buildings/architecture.js)、[interior](../../src/world/interiors/interior.js)、`map/*.json`、`map/photos/`、`buildings/chunfeng-ao.json` | 按場景位置改專屬建模檔。保留 `ground`、`walkable`、`sites` 入口與路徑座標。 | [地理](../../tests/world/geography.mjs)、[重建](../../tests/world/reconstruction.mjs) |
| `actors` 主角、NPC、動物、換裝與動畫 | [people](../../src/actors/player/people.js)、[avatar-runtime](../../src/actors/avatar/avatar-runtime.js)、[crowds](../../src/actors/npc/crowds.js)、`assets/*.glb`、`assets/textiles/` | 在 `animation` 改動作，在 `wardrobe` 改外觀。保留 `prepareAvatar`、`student`、`crowdStudent` 和相容骨序。 | [骨架](../../tests/actors/toon-rig.mjs)、[步態](../../tests/actors/avatar-motion.mjs)、[人流](../../tests/actors/crowds.mjs) |
| `vehicles` 騎行、滑板、車船及交通 | [rides](../../src/vehicles/traffic/rides.js)、[traffic](../../src/vehicles/traffic/traffic.js)、`traffic/fleet-models.js`、`scooter/board-scooter.js` | 在各載具檔改模型或操控。保留 `parking`、`surfaceAt`、載具 ID、停車存檔與手腳接觸點。 | [動作](../../tests/vehicles/vehicle-motion.mjs)、[停車存檔](../../tests/vehicles/fleet-persistence.mjs) |
| `physics` 移動、碰撞、倒地與起身 | [motion](../../src/physics/movement/motion.js)、[life](../../src/physics/collision/life.js)、`impact/npc-flight.js`、`ragdoll/impact-rig.js` | 分開調控制器、碰撞和約束。保留 `controller`、`impact`、`contactImpact`、固定步長與恢復判定。 | [碰撞](../../tests/physics/impact-physics.mjs)、[具名角色](../../tests/physics/named-flight.mjs) |
| `gameplay` 購物、宿舍、學習、運動、攝影與社交 | [commerce](../../src/gameplay/shopping/commerce.js)、[study](../../src/gameplay/study/study.js)、`shopping/commerce-catalog.js` 和活動同名 CSS | 從活動檔調互動，保持物品 ID、`wallet`、離開活動與恢復控制的流程。 | [錢包](../../tests/gameplay/commerce-wallet.mjs)、[自習](../../tests/gameplay/study.mjs)、[攝影](../../tests/gameplay/photography.mjs) |
| `narrative` 人物背景、事件、校園回憶 | [profiles](../../src/narrative/characters/named-profiles.js)、[memories](../../src/narrative/memories/encounters.js)、`events/medical-story.js` 和 CSS | 分開修改人物設定、`routine` 與 `available` 條件。保留 `memories()`、存檔鍵及事件選擇順序的自由度。 | [校園事件](../../tests/narrative/medical-story.mjs)、[具名角色](../../tests/actors/named-people.mjs) |
| `presentation` UI、航拍、光照與天氣 | [ui](../../src/presentation/ui/ui.js)、[overview](../../src/presentation/camera/overview.js)、`ui/style.css`、`lighting/`、`weather/` | 在對應視圖和樣式檔調整。保留 `interfaceFor`、`overview`、觸控選單與存檔讀寫。 | [HUD](../../tests/presentation/hud.mjs)、[航拍](../../tests/presentation/overview.mjs)、[環境](../../tests/presentation/environment.mjs) |
| `shared` 跨功能與匯出工具共用的繪製、放置和材質 | [draw](../../src/shared/utils/draw.js)、[photo-surfaces](../../src/shared/materials/photo-surfaces.js)、`utils/static-mesh.js`、`utils/placement.js` | 先查所有呼叫端。保留 `kit`、`vec`、`bake`、`applyOcclusion` 與座標約定。 | [庭園](../../tests/world/garden-art.mjs)、[店員與匯出](../../tests/actors/keeper.mjs) |
