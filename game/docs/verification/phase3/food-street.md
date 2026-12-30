# 第三輪 1A：如意坊二樓小吃街幀間隔

2026-12-30。第二輪的秒級停頓能重現，但不能直接解讀成玩家端每隔十多幀停兩秒。舊量測同時強制 Chrome 用 SwiftShader，並用 Playwright `clock.setFixedTime()` 固定日期。後者也替換了 `requestAnimationFrame` 和 `performance.now`。保留同一個時鐘，只把測試步進改由安裝時鐘前保存的瀏覽器回呼驅動，就消除了這輪桌面的 7 次秒級停頓。沒有改動遊戲渲染、模型、人口、畫質或超時，也沒有覆蓋舊基準。

## 實測結果

每列 90 個過場外間隔，單位 ms；「秒級」為 ≥1,000 ms 筆數。渲染指 `renderer.render()` 在主執行緒佔用的壁鐘時間，不是顯卡完成時間。

| 後端／視口 | 驅動 | 間隔 p50 | 間隔 p95 | 平均間隔 | 最大間隔 | 步進 p95 | 渲染 p95 | 渲染外 JS p95 | 秒級 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SwiftShader 桌面 | 舊 | 41.75 | 2570.4 | 256.4 | 2867.6 | 2541.5 | 2538.1 | 13.6 | 7 |
| SwiftShader 桌面 | 只換回呼 | 284.6 | 298.8 | 279.3 | 300.6 | 13.8 | 12.2 | 2.0 | 0 |
| SwiftShader 桌面 | 原生 | 279.7 | 297.4 | 273.5 | 312.6 | 10.2 | 9.1 | 1.5 | 0 |
| SwiftShader 直屏 | 舊 | 32.3 | 492.5 | 91.9 | 1565.6 | 474.2 | 442.1 | 12.8 | 1 |
| SwiftShader 直屏 | 只換回呼 | 96.35 | 102.1 | 94.7 | 230.8 | 6.9 | 5.8 | 1.3 | 0 |
| RTX 5060 桌面 | 原生 | 5.1 | 6.5 | 5.2 | 10.6 | 5.5 | 4.2 | 1.4 | 0 |
| RTX 5060 直屏 | 原生 | 3.5 | 4.7 | 3.7 | 12.6 | 3.9 | 3.1 | 1.0 | 0 |

舊排程桌面第 55 筆（零起算）實際間隔 2,570.4，其中渲染 2,538.1、渲染外 JS 3.4、步進外 28.9；頁面時鐘同筆為 2,571。這是真實等待，並非時鐘讀值憑空多了兩秒。切回原生排程後，軟體渲染桌面步進外時間 p95 仍有 288.6 ms。平均間隔未下降，**修正的是量測方式，不是遊戲吞吐量**。沒有充分證據需要修改 `src/core/main.js` 或其他渲染檔。

本輪 7 組共 630 個間隔，過場混入 0，逐組重算 p95 並核對 PNG 雜湊。同一視口的 SwiftShader 各組相機位置、逐幀繪製次數、三角形數及末幀 RGBA 相同。桌面繪製次數／三角形中位數為 322／1,044,988；直屏為 240／838,216。不同後端不做逐像素相等要求。

**執行範圍**：語法檢查及 `--backend=default` 雙視口通過。`--clock=compare` 按要求在第 5 組完成後停止，已有 5 份獨立有效明細，未產生全套報告或結尾來源檢查，未完成 SwiftShader 直屏 `native`。`--live` 僅供選用，未跑。未測手機真機或實際顯示幀率。原始資料在 `local/test-output/phase3-food/`：顯卡 `2026-12-30T13-56-26-180Z`、軟體 `2026-12-30T13-57-23-366Z`、首次追蹤 `trace-1798638610136` 和 `trace-1798638759361`。

## 可重跑測試

從 `game/` 執行。每次獨立執行，避免並行爭用；使用已安裝的 Chrome、專案鎖定的依賴及正式來源。無需舊暫存腳本、開發伺服器或現有離線包。

```powershell
node --check tests/world/food-street-performance.mjs
node tests/world/food-street-performance.mjs --backend=default
# 以下為選用。SwiftShader 成本較高，只需交叉驗證時可限定桌面。
node tests/world/food-street-performance.mjs --clock=compare --view=desktop
node tests/world/food-street-performance.mjs --backend=default --live
```

預設為雙視口、SwiftShader、原生計時。可加 `--view=desktop` 或 `--view=mobile` 單跑。`--clock=compare` 對每個視口依序跑 `legacy`（舊驅動）、`restored`（只改回呼）、`native`（只固定日曆日期）。`--backend=default` 交由 Chrome 選擇後端，請查 `env.backend`，不保證是獨立顯卡。`--live` 在取樣時以原生回呼時間戳驅動原本的 `frame(now)`，保留遊戲的時間步長限制；進房和走動仍採固定步進以對齊鏡頭。

所有頁面均由 Vite `write:false` 在記憶體內建置，Playwright 攔截供頁。僅在 `local/temp/phase3-food/` 放暫存，在 `local/test-output/phase3-food/<時間戳>/` 存 `report.json`、每組明細和進場、行走、末幀 PNG。測試不更新本文及[證據 JSON](food-street.json)。後者含歷史樣本、探針追蹤、正式逐幀矩陣、執行環境與原檔 SHA-256；每組 `columns` 對應 `rows`，時間單位 ms，摘要依序為 p50、p95、最大、平均。p95 取 90 筆由小到大的第 86 筆。原始檔未取整，交接矩陣保留三位小數。

## 量測邊界

- 場景為地點 24、2F、正午晴天，固定種子、服裝、視角、畫質和人口設定。桌面 960 × 540、畫質 2、抗鋸齒、8 名 NPC；直屏 390 × 844、畫質 1、無抗鋸齒、6 名 NPC。直屏是同一部電腦的觸控模擬。
- 入口直接呼叫真實 `enter`。啟動頁尚未隱藏時 `doorway()` 會提前返回，不能假設真的播放過進門動畫。首幀後等字型、紋理、原有預熱和至少 700 ms，再進場 24 幀、前進 18 幀、轉向後穩定 60 幀。逐幀驗載入層、對話框、故事鏡頭、畫布動畫與透明度、場景和相機；偵測異常整組報錯，不挑掉慢幀。
- 每組連續 91 次回呼產生 90 個間隔。`intervalMs[i]` 是原生單調時鐘記錄的第 i 到 i+1 次回呼起點之差，與第 i 次的 `stepMs` 對齊。`clockIntervalMs` 另存頁面當前計時器讀值。`renderMs` 包含 Three.js 呼叫 WebGL 時可能的同步等待；`jsMs = stepMs - renderMs`，`outsideStepMs = intervalMs - stepMs`（含測試檢查及等待）。都不是純 GPU 執行時間，各列百分位不可相加。取樣中不讀像素、不強制 GPU 同步。
- `legacy` 是保留問題的診斷對照。原生驅動任一間隔達 1,000 ms 即報錯；另報 500 ms 以上次數。畫面空白、控制無反應、NPC／鏡頭／畫質漂移、非正常渲染或來源變動也會報錯。三組固定步進比對末幀 RGBA、平均繪製次數及三角形數。這是秒級卡頓警戒，不是流暢度合格線。

## 原始證據

第二輪 `phase2-rooms/{before-all,after-all,after-ruyi2f}` 的桌面 p95 分別為 2,377、2,696、2,620 ms；直屏為 498、575、505 ms。舊程式把回呼前的間隔與當前步進寫在同一索引，因此要用 `intervalMs[i]` 對 `cpuMs[i-1]`。例如 `after-all` 桌面索引 79 是 2,696 ms，前一步 2,680 ms，而本步 336 ms。三組桌面秒級事件都在索引 10、21、32、43、55、67、79（從 0 起）。

額外 WebGL 探針僅用於定位，未混入正式表。舊排程下 7 次秒級事件分布於 `uniformMatrix4fv`、`uniform3f`、`bindTexture` 和 `drawElements`，例如一次 `uniform3f` 呼叫佔 2,978 ms。符合大量繪製命令累積後在不同提交點等待的現象；未取 GPU 時間戳，不能據此認定某個 uniform、材質、陰影或 NPC 是根因。
