# Shunde Explorer 03 / TOON

## 人物碰撞

`src/physics/collision/life.js` 對雙方的世界座標做掃掠檢查，以首次接觸的法線計算相對接近速度。`src/physics/impact/npc-flight.js` 負責反應分級與位置，`src/physics/ragdoll/impact-rig.js` 驅動 11 個剛體及關節，`src/physics/impact/knockdown.js` 和 `src/physics/impact/resident-impact.js` 對接主角、路人與定點人物。所有速度以 m/s 計，距離以米計。

| 接近速度 | 反應 |
| --- | --- |
| 0 至不足 1.5 | 輕推，沒有接近速度時不施力 |
| 1.5 至不足 3.5 | 踉蹌與後退 |
| 3.5 至不足 6.5 | 失衡摔倒 |
| 6.5 至不足 9 | 輕度騰空 |
| 9 至不足 13 | 騰空與翻滾 |
| 13 以上 | 強烈撞飛與滑行 |

滑板、自行車、電動車和汽車的衝量係數依次為 0.55、0.80、1.00、1.35。先按法線速度分級，再套用係數並限制最大衝量。一般步行、跑步碰撞最多摔倒。重力為 9.81 m/s²，物理步長為 1/120 秒，18 米外採簡化代理。室內狹窄處屈腿卸力，保留櫃檯、牆面和座位的位置。

```powershell
node tests/physics/impact-physics.mjs
node tests/physics/impact-play.mjs
node tests/physics/named-flight.mjs
node tests/physics/impact-video.mjs --final
```

前兩項包含速度及方向矩陣、主迴圈車撞人與玩家受撞案例。第三項檢查具名人物、保安、店員、室內接觸和場景切換。影片另存於 `local/renders/sculpt/impact`，不嵌入離線遊戲。錄影片段在固定的驗收場地重演，校園截圖另由主迴圈擷取。

`MGCollege.html` 可直接離線開啟。新版驗收圖與影片放在 `local/renders/sculpt/`。`../local/archive/2026-12-18/html/Shunde-Character-Validation.html` 為歷史記錄。舊頁與新模型的對照以解碼後 GLB 的 SHA-256 為準。

## 人物來源

`art/characters/references/TOON.png` 是委託人提供的 1536 × 1024 設計圖。`tools/blender/characters/portrait-atlas.py` 保留膚色及鼻部細節，移除眉眼和唇線，再轉成兩張 512 × 712 的面部貼圖。`tools/blender/characters/portrait.py` 依額頭、眼窩、顴骨、鼻樑、唇峰、下頜及後腦的剖面建模。`tools/blender/characters/auricle.py` 製作耳廓、耳甲腔與耳垂。`tools/blender/characters/toon.py` 生成髮底、髮束、髮尾權重和手部抓握形態。

`tools/blender/characters/features.py` 建立虹膜、眼白、瞳孔、高光、眼瞼、眉與唇部。眼球用球面片，`EyeL` 與 `EyeR` 轉動虹膜。`JawControl` 帶動下唇與下巴，`Jaw` 調整臉寬。`src/actors/wardrobe/hair-styles.js` 是 M01 至 M06、F01 至 F06 共用對照，生成器經 `tools/blender/characters/avatar-parts.mjs` 讀取。`UnderCap` 和 `ClearPack` 分別處理帽內收束和背包避讓。舊收藏未記錄性別時按首次載入時的模板遷移，並保留原收藏欄位。原稿未提供相機參數或深度，三維輪廓為多視角推算。

手臂與手掌以 MakeHuman HM08 的 CC0 幾何及形態資料為基礎，見 `tools/blender/characters/hm08.obj` 檔頭與 `tools/blender/characters/base`。`tools/blender/characters/couture.py` 和 `tools/blender/characters/tailor.py` 負責肢體、衣物及配件。`tools/blender/characters/avatar.py` 建立骨架與動畫關鍵幀。動作使用自製曲線、姿態混合、接觸約束及即時 IK，未引入外部動捕。遊戲使用 `src/actors/wardrobe/character-look.js` 的光照及 `src/actors/avatar/avatar-runtime.js` 的配件控制。通用 GLB 檢視器可能同時顯示多套衣服、兩個角色與 LOD，請用 Blender 專案或遊戲衣櫃檢視預設穿搭。Blender 兩個檔案共享同一套資源，分別預先顯示 A、B。切換材質預覽可查看面部貼圖。

v1.02 之後的主角在同一流程上加了四個檔案。`likeness.py` 把基礎頭型拉到設計圖的正面與側面，`face_plate.py` 從設計圖取出乾淨的半臉膚色，`signature.py` 逐綹繪製兩人的頭髮，`figure.py` 調整肩、胸、腰、臀與腿的比例。`skin_paint.py` 把臉、耳、頸畫在同一張皮膚上，並在 GLB 的 `extras.tone` 寫入供手臂和衣領取用的膚色。`tests/actors/skin-tone.mjs` 量測臉、頸、手臂的色差。

## 重新建置

實測環境為 Windows、Node 26、Blender 5.3.1、Python、NumPy、Pillow、SciPy、Chrome、FFmpeg 與 FFprobe。遊戲執行不需安裝開發工具。已有 GLB、WebP 與 PNG 時只需安裝鎖定的 npm 套件並執行建置。若要重造角色，依下列順序執行。

```powershell
npm.cmd ci
python tools/blender/characters/portrait-atlas.py
blender -b --factory-startup --python-exit-code 1 -P tools/blender/characters/avatar.py -- --toon
npm.cmd run build
```

[Vite 配置](../../tools/build/vite.config.js) 內嵌程式、圖片與授權聲明，將三個 GLB 以 gzip 壓縮，再用 Base64 封裝。宿舍夜景以原始 GLB 嵌入。正式單檔必須小於 100,000,000 位元組。建置後執行 `node tests/actors/character-delivery.mjs` 比對兩份輸出和四個模型，並驗證權重、骨序、舊存檔遷移與帽子切換。不要省略 `--toon`。`tools/blender/characters/textiles.py` 只在需要重新生成布料等圖集時執行。

## 驗證與錄影

以下命令包含歷史錄影工具，部分僅在原開發機提供。`npm run build` 只建立候選頁，`npm run release:offline` 通過離線測試後才更新正式頁和 ZIP。使用 `node tests/actors/character-delivery.mjs --published` 可額外核對發布產物。

歷史對照需將原始 `Shunde-Explorer.html` 放在測試副本，與本次新頁分開。`tests/actors/sculpt-stage.mjs` 另從 `BEFORE_GLB` 或 `../local/test-output/sculpt-original/src/actors/assets/hero-toon.glb` 讀取修改前人模。`tests/actors/garment-fit.mjs` 使用 `BLENDER` 或本機建模路徑執行 BVH 檢查。相交三角形數包含正常接觸與隱藏重疊，需配合各姿勢的近景圖判讀。測量效能期間應讓其他錄影程序先結束。

```powershell
node tests/world/geography.mjs
node tests/actors/toon-rig.mjs
node tests/actors/toon-ear-check.mjs
node tests/actors/character-delivery.mjs
node tests/actors/sculpt-stage.mjs
node tests/actors/garment-fit.mjs
node tests/actors/motion-regression.mjs
node tests/vehicles/motion-vehicles.mjs
node tests/actors/npc-offline.mjs
node tests/actors/avatar-motion.mjs
node tests/vehicles/vehicle-motion.mjs
node tests/vehicles/vehicle-showcase.mjs
node tools/export/avatar-video.mjs --portraits
node tests/actors/toon-stage.mjs
node tests/actors/toon-expression.mjs
node tests/actors/toon-actions.mjs --final
node tests/actors/toon-wardrobe.mjs
node tests/actors/character-shadows.mjs
node tests/actors/crowds-capture.mjs
node tests/actors/named-people.mjs
node tests/actors/actor-offline.mjs --movie
node tests/gameplay/commerce-offline.mjs
node tests/integration/offline-explorer.mjs
node tests/actors/actor-benchmark.mjs
node tools/validation/toon-report.mjs
node tests/actors/toon-report.mjs
```

主角動作片在固定步長的展示場拍攝，逐幀輸出至 60 FPS。面部影片用同一個模型分別渲染 A、B，鏡頭在左右 90° 之間移動。校園近照使用測試鏡頭進入原遊戲世界。攝影機探針只在測試時注入。片源幀率與遊戲實測幀率分開記錄。
