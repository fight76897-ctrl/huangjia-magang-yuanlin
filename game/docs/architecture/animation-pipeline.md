# 人物動畫流程

## 來源與候選

目前男女模板見 [StudentM](../../art/characters/blender/StudentM.blend) 和 [StudentF](../../art/characters/blender/StudentF.blend)。先核對場景比例、綁定姿勢、骨名和衣櫃，再從副本製作候選。保留原始工程、手工修正和[角色製作說明](../characters/Character-build.md)。

Mixamo 的取得、授權、轉換和驗收方式見[來源與重定向](../characters/Mixamo.md)。相關工具位於 `tools/animation/`。只以實際取得並驗收的檔案判定接入狀態。

`../local/mixamo/` 是本機工作區。`characters/` 與 `animations/` 分開保存原始角色和片段，`previews/` 保存比較畫面，`converted/` 保存轉換候選，`license/` 和 `manifests/` 保存授權記錄與來源、設定、雜湊清單。禁止公開原始 FBX、未加工動畫、下載快取或帳號資料。

## 動作封裝

正式 Student 角色含 45 段動作，可用 `node tests/actors/character-delivery.mjs` 核對。早期 43 段的封裝批次中有 24 段整合 Mixamo，19 段保留原動作。每段接入 21 條身體旋轉軌、骨盆位移及 10 條手指控制軌。Blender 以 `Reference.` 前綴保留被取代的動作。`node tests/actors/external-motion.mjs` 用 Git 的 `4f657d0` 核對最早三段步態。`node tests/actors/semester-motion.mjs` 逐批核對本機已登記來源、烘焙檔、靜態模型與正式資產。`node tests/actors/motion-clips.mjs` 會記錄實際採樣的片段，無需原始 FBX。

依[來源流程](../characters/Mixamo.md)完成登記、重定向、驗證和封裝後，使用 Blender 執行 `tools/animation/student-library.py`，可將已核對的三個 Action 整合到 `../local/exports/student-actions/` 的兩套來源候選。正式替換前確認 `packing.json`、模型雜湊及可恢復的 Git 基準。替換後跑 `tests/actors/waist-source.py`、`node tests/actors/hand-closeup.mjs` 和 `node tests/actors/skin-tone.mjs`。手指和膚色修正於共用模板載入時建立，原始貼圖仍保留。

下列 `student-actions.py` 流程僅用於編輯自有動作基準。Slow Walk、Walk Start、Hard Stop 的上臂各增加 2 度外展，Fast Walk、Jog、Sprint 各增加 2.5 度。動作上的 `arm_clearance_deg` 記錄已套用角度。重新執行會覆蓋 `../local/exports/student-actions/` 的同名候選，請先確認手工修正可恢復。

```powershell
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/animation/student-actions.py
node tools/animation/pack-clips.mjs --student
```

`pack-clips.mjs` 保留原 GLB 的幾何、蒙皮、貼圖與非目標動作，按骨名取代所需軌道並重建動畫緩衝區。`--student` 輸出至 `../local/exports/student-actions/`。自有 FBX 往返測試完成後可用 `--fixture`，輸出只到 `../local/mixamo/converted/non-mixamo/`。兩種輸入都不含 Adobe 下載資料。

實際 FBX 經來源登記、Blender 重定向、Three.js 回讀和兩套衣櫃驗收後，執行 `python tools/animation/source_register.py --check` 與 `node tools/animation/pack-clips.mjs`。程式比對來源、校準檔與目標雜湊，再建立 `../local/mixamo/converted/hero-toon.glb` 和 `packing.json`。任何候選都不會自動取代正式人物。主代理在原工程確認可恢復版本後，才可更換 `src/actors/assets/hero-toon.glb` 試玩，發布前另核對散布條件。

[片段播放器](../../src/actors/animation/clip-player.js)為每人建立獨立混合器。待機採用片段實際秒數，移動以走過的距離和步幅換算週期。NPC 的步頻、呼吸和眨眼跟隨身份。地面接觸、車輛握把及跌倒由既有接觸與物理系統接手。

雙人動作先對未加工的前後兩次混合器取樣插值，再做手掌接觸、視線和道具校正。切勿把已校正的顯示姿勢寫回取樣緩衝，遠距離降頻時會累加軀幹旋轉。撞擊保留 120 Hz 根位移及近景 11 剛體約束，落地後依胸部朝向接 `Get Up` 或 `Rise Prone`。可見背包、頭髮與衣物均參與垂直貼地檢查。

雙人姿勢的美術參考來自 PoseMy.Art 的牽手、並肩行走、短吻、朋友合影、問候、對話、手機、閱讀、飲食與籃球圖集。遊戲使用 Student 骨架和自製接觸目標，無須載入網站模型。用 `node tests/actors/pair-contact.mjs` 驗證三種配對與幀率，`node tests/actors/friend-scenes.mjs` 核對桌面、觸控畫面和座位。碰撞錄影見 `node tests/physics/impact-mixamo-play.mjs`。

## 運行與驗收

1. 從 [hero-toon.glb](../../src/actors/assets/hero-toon.glb) 追到 [avatar-runtime](../../src/actors/avatar/avatar-runtime.js) 的 `prepareAvatar`，核對骨序、權重、材質、動作名稱與循環。明確區分根運動和控制器的世界位移。
2. [主角](../../src/actors/player/people.js)和 [NPC](../../src/actors/animation/npc-motion.js) 共用相容骨架。步長與相位見 [avatar-gait](../../src/actors/animation/avatar-gait.js)，載具接觸見 [avatar-contacts](../../src/actors/rig/avatar-contacts.js)。檢查轉身、上下樓、切換載具與碰撞恢復。
3. 從根目錄執行以下回歸，對照實際模型的片段、骨骼、腳掌漂移、穿插和載具接觸。歷史比較只使用真實舊版。

```sh
node tests/actors/toon-rig.mjs
node tests/actors/avatar-motion.mjs
node tests/actors/crowds.mjs
node tests/actors/clip-player.mjs
node tests/actors/motion-clips.mjs
node tests/actors/motion-regression.mjs
node tests/actors/waist-motion.mjs
node tests/vehicles/vehicle-motion.mjs
node tests/physics/impact-physics.mjs
npm run build:offline
node tests/actors/character-delivery.mjs
npm run test:offline
```

換裝另看[服飾檢查](../../tests/actors/garment-fit.mjs)。建置時 [offline-game](../../tools/build/offline-game.mjs) 核對內嵌位元組和來源雜湊，交付依[發布步驟](release.md)進行。

腰側蒙皮由 [waist_fix.py](../../tools/blender/characters/waist_fix.py) 管理。`avatar.py --toon` 在生成新衣片後套用前後腰權重，現有 Student 工程已包含修正。使用 Blender 執行 `tests/actors/waist-source.py` 可核對兩份來源和 GLB 的頂點權重與手臂動畫。`node tests/actors/waist-motion.mjs --compare --render` 讀取提交 `35a98b4` 的真實舊蒙皮，在相同 IK 姿勢下比較上衣、手臂和牛仔褲，不需另建工作區。若缺少該版本歷史，可不帶參數檢查目前模型。

`student_waist_fit` 第三版把後腰帶剩餘大腿權重的最多 15% 轉到骨盆，側縫平滑收尾。現行來源已套用。`waist_fix.py -- --candidate` 僅用於遷移已知舊版的本機匯出，具備來源雜湊檢查。起步的落腳點按當前步速預估，上限為正常步行速度，支撐期完全載重後鎖地。`node tests/actors/waist-motion.mjs --transitions` 使用兩個模板、預設上衣與牛仔褲、雙肩包、四個起步相位，在 30、60、120 FPS 下檢查平地起步、加速、急停與衝刺。檢查衣褲、前臂、手部及骨盆最低位置，結果在 `local/test-output/phase2/waist/transitions.json`。

要重錄校園實機影片，將 `BEFORE_HTML` 指向改動前留存的實際離線頁，執行 `node tests/integration/campus-reel.mjs --before`。建置新版後執行 `node tests/integration/campus-reel.mjs`。輸出在 `local/renders/phase2/`。並排片左側是快照，右側是候選，另有騎車、換裝和碰撞。測試只在記憶體中的頁面加入固定時鐘與鏡頭。
