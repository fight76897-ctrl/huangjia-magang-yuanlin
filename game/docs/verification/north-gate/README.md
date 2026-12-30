# 北大門與門前廣場

> [最終整合與 15 項回歸複測](regressions.md)以正式版 v1.14 為對照，含追加合批後的效能與雙人道閘驗證。下文保留早期獨立製作的畫面與量測。

以 `87e9114` 為改前基準。前三張遊戲對照圖均為**左：改前，右：改後**，同機位、10:30 晴天；為了看清鋪地和建築，固定關閉人群與交通。

![北門正面](front.jpg)

![廣場俯視](forecourt.jpg)

![拱門望向門外](outward.jpg)

**門禁近景**：左圖從校內望向門外，兩桿水平；右圖從廣場望向校內，右側閘桿抬起。中央小亭、右側值勤崗是兩個獨立模型。

![中央亭、紅白墩與道閘](checkpoint.jpg)

![直屏與橫屏的遊戲初始視角](play.jpg)

## 取材與範圍

- 依據使用者提供的北門中軸全景、斜側近景、拱下崗亭與兩個方向的 DJI 航拍。採用實拍的磚紅壁柱、金色菱飾、扇形拱窗、白色卷草、檐口層次及深色崗亭。保留遊戲既有校名筆跡、照壁與地圖配準。原照片僅供本機比對，不隨遊戲重發。
- 廣場寬 57 米，自門樓中線至校界約 46.75 米。灰色拼石、四隅菱形收邊、樹池與棕櫚按照片和遊戲尺度推定，並非精密測繪。瀝青只畫至門內，校內珠江大道仍在。保留原始測繪資料、玩家出生點、車位 ID、值勤崗位置和三座拱門；兩側門扇收至洞壁。
- [中央小亭](../../../src/world/buildings/gate-checkpoint.js)位於主拱下約 `(1.885, 4.90)`，有灰銀裙板、滑窗、值班桌、空調外機和辨識柱。兩支車閘各長約 4.34 米，閘桿繞各自機座旋轉。每排 7 個紅白墩，外側另留行人通道。中央島、亭身、機座和兩道分隔墩設實體碰撞；自動升降桿不是硬牆，避免通行時卡車。沒有變更右側保安任務、存檔鍵或聯機協定。
- 遊戲中用 `#north` 到正門、`#guard` 到右側值勤崗、`#screen` 到照壁。從廣場向左或右移約 3.6 米再前行，該側道閘自動升起，離開後緩降。反向也可通過；中軸正對實體亭，導航會繞行。大地圖和小地圖共用同一塊廣場範圍。普通第三人稱在正面接近時稍微側移，直屏採用相反側，保留原有操控方向。

## Blender 與遊戲

![Blender 正面渲染](blender.jpg)

本機可編輯檔為 `art/campus/blender/Shunde-North-Gate-Checkpoint.blend`，獨立於 `Shunde-Campus.blend`。檔內有正面、斜側、拱門向外、俯視、崗亭近景及車道正面六個鏡頭，十張貼圖均已打包。`03 | Portal stonework` 使用四個鏡像實例，共用 130 件構件（含 38 條曲線）的門柱母件。`08 | Context only` 為獨立檢視時的示意地坪及背景樹木，合入完整校園時可隱藏。`10 | Center booth and vehicle barriers` 收納中央門禁；`NorthGate_Barrier_East` 和 `NorthGate_Barrier_West` 的原點是各自轉軸，預設落桿。鏡頭 `05 Center checkpoint` 和 `06 Barrier lanes` 可直接檢視。

本機交接 SHA-256：

| 檔案 | SHA-256 |
| --- | --- |
| `Shunde-Campus.blend`（原檔未改） | `CD701CB07ED376560E67E10E201C332D76ED4CC4E9CAF7D13EDB53B413B52A92` |
| `north-gate-detail.json`（製作端 CRLF） | `F14776AE00A87DCAFEA0B13845CC0DEDAFE87B476BE12526D2017002B69813EE` |
| `north-gate-detail.json`（倉庫 LF） | `87A5CA499E60EECF12828CE9964A7ABFE23AE07B78634DEA1B595EB342A95DBB` |
| `NorthGate.glb`（製作中間檔） | `0EC482BB21F8E5DBEB4997B543ABCE0CAB8B03741882760954E45F46B9F39C42` |
| `Shunde-North-Gate-Checkpoint.blend` | `1F8B88E5D30D9CF873D36A495465220E55D548E0B80E81CD7317A92727056A93` |

由 `game/` 執行，`blender` 可換成 Blender 5.3 的可執行檔路徑。第一步重建受版本控制的雕飾資料，普通離線建置不用執行。`assemble` 遇到既有檔案會停止；在 `assemble` 和 `verify` 的操作名之後加 `--candidate` 可改在本機測試輸出目錄建立及複核新檔。

```text
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/blender/campus/north_gate.py -- details
node tools/export/model.mjs --north-gate
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/blender/campus/north_gate.py -- assemble
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/blender/campus/north_gate.py -- verify
```

[門樓](../../../src/world/buildings/north-gate.js)在遊戲中將四個門柱的浮雕合成一次繪製。[廣場](../../../src/world/buildings/gate-square.js)的鋪石、樹木均程序生成。獨立 GLB 為 Blender 製作中間檔，沒有將整份模型加入單檔 HTML。

## 獨立製作時的驗收（整合前）

`node tests/world/north-gate.mjs` 覆蓋 10,716 個鋪地取樣、門洞材質、雙向尋路、獨立升降、離開回落、聯機玩家感應、騎手折返及 Blender 網格完整性。`npm run test:field` 使用實際三角形與射線驗證表層、亭身、分隔墩、拱門和照壁；`npm run test:minimap` 檢查點選、路線和觸控。

另以本機 Chrome 測試桌面、390×844 直屏及 844×390 橫屏。鍵盤及觸控兩組各驗 44 條軌跡，包含步行、滑板、單車、小電驢和汽車。主拱附近另用 Three.js 的有向包圍盒檢查轉向時的車角。從校內外正對中央島持續給油，車身均停在島前；左右車道各雙向通行，六條汽車軌跡均未觀察到穿入門禁模型。兩端按玩家位置各自更新閘桿，同機雙視窗以本機轉送測試九組開合，未新增網路訊息。實體手機、跨機與外網未測。

Node 26 下執行 `npm ci`、`npm run docs:dependencies`、`npm run check:modules`、`npm run check:repo`、`npm run build`、`npm test`、`npm run test:offline` 均通過。依賴文件曾遇到一次寫入錯誤，單獨重跑成功。`dist/index.html` 為 58,457,260 位元組，已核對四個既有內嵌模型及授權聲明，未更新根目錄發行檔。車流、車隊存取、載具動作、碰撞、追捕、右側值勤崗、訂單線索、HUD 和 Chromium 手機操作回歸亦通過。

`node tests/vehicles/mobility.mjs` 失敗於第 31 行，尚未進入遊戲：舊斷言預期反向步速 1.7，控制器值為 2.0332。與 `87e9114` 比對，該測試及 `motion.js` 均未改動。未為這項測試變更全校速度。其後的舊直行案例也假定中軸沒有門禁，現另測兩側通行與中央實體碰撞。

Chrome 固定正面鏡頭，畫質與視窗分組不變，暖機 72 幀，改前改後各 150 個間隔。正常場景的騎手路線及人群位置不同，因此只以相同的空場組對比；這是瀏覽器回呼間隔，不是實體手機或 GPU 耗時。測量包括整座門樓、廣場、兩座亭與道閘。其後只調整中央島碰撞和局部車角檢查，不改渲染網格。

| 視窗 | 幀間隔中位 ms | P95 ms | 繪製次數中位 |
| --- | --- | --- | --- |
| 桌面 1440×900，畫質 2 | 3.6 → 4.0 | 4.9 → 5.3 | 388 → 414 |
| 直屏 390×844，畫質 1 | 3.3 → 3.3 | 3.5 → 3.9 | 188 → 212 |
| 橫屏 844×390，畫質 1 | 3.3 → 3.3 | 3.6 → 3.5 | 188 → 212 |
