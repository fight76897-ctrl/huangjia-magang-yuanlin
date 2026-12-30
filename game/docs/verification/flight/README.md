# 飛行操作、局內案件和水面回饋

基準為北門版 v1.15（`c5b6ab3`）。普通漫遊的存檔鍵、聯機協定及碰撞傷害均未改動。模擬局維持單人限定，以下場景與案件均屬虛構，請勿模仿。

## 操作

| 情境 | 鍵鼠 | 觸控 |
| --- | --- | --- |
| 無人機、直升機 | `WASD` 移動，空格上升，左或右 `Shift` 下降，按住 `B` 加速 | 搖桿、拖曳視角、升降與加速按鈕 |
| 攝影 | 無人機保留 `E` / `Q` 升降；用 `P` 拍照。普通攝影仍可用空格拍照 | 快門、升降和加速圖示 |
| 著陸與離機 | 在開闊平地上方停穩，按住 `Shift` 或按 `F` 自動降落。自動下降時再按 `F` 取消。落地後 `F` 下機，靠近 `F` 登機，空格再起飛 | 「降落」「取消」「下机」「登机」隨狀態切換 |
| 本局案件 | `K` 打開案件簿，切換或放棄進行中的案件須再確認 | 點案件簿或目前進度 |
| 暫停 | `Esc` 暫停，再按可繼續。重開與退出須確認，預設焦點在「继续游戏」 | 點左上角暫停，可展開安全提示與免責聲明 |

失物核查：步行 24 米後停下核對 2 秒。低空巡查：離地 10 至 40 米飛行 120 米。平安著陸：離地至少 8 米保持 2 秒，再完成著陸。飛行案件使用輪底離地高度，瞬移與換載具不算距離。結案只記在本局，重開清空。

## 現場驗證

- 桌面與模擬觸控：在北門接案、上升、自動降落與取消、手動下降、下機、再登機及起飛。檢查停機位置、操作區重疊、離機後碰撞、確認預設焦點與重開復原。水面、樓頂、矮牆與停車位不得著陸。
- 斷橋：在虹橋中段模擬橋面消失，驗證橋的破壞狀態保留、人物回到附近乾地且可移動、取消退出後本局仍繼續。另用步行、載具做 32 組回岸檢查。
- 水面：傳入同一水面接觸點，檢查噴濺、波紋與消退三個階段的繪製及像素差。另以彈體測試核對水位與完整橋面。落水只產生水花與既有錄音，不留地坑或火焰，不觸發人物受擊。手機的水花槽位與水滴數各減半。
- [桌面改前](before.jpg) · [桌面改後](after.jpg) · [直屏著陸](landed.jpg) · [下機](parked.jpg) · [橫屏](landscape.jpg) · [案件](cases.jpg) · [暫停與聲明](pause.jpg) · [水花與波紋](water.jpg)

## 效能

同機 Chrome 159，讀取未改動的 v1.15 正式 HTML 和本次候選單檔。同為北門初始位置、相同種子、預設日間與人群設定，進入單人模擬後保持靜止，不發射。暖機 71 幀，核對相機矩陣與繪圖緩衝區尺寸，量測 150 個 WebGL 主畫面提交間隔。下表為中位 / P95。間隔非 GPU 純耗時，未測實體手機、iOS 或跨裝置連線。

| 視窗 | 毫秒，前 → 後 | 主畫面繪製次數，前 → 後 |
| --- | --- | --- |
| 桌面 1280×760 | 6.8 / 8.6 → 5.2 / 6.3 | 481 / 481 → 481 / 485 |
| 直屏 390×844 | 4.1 / 5.3 → 3.3 / 4.1 | 184 / 184 → 184 / 184 |
| 橫屏 844×390 | 3.5 / 4.3 → 3.4 / 4.4 | 263 / 263 → 263 / 263 |

## 重跑

在 `game/` 使用 Node 26 和本機 Chrome。`npm run build` 只產生 `dist/index.html`。本次通過 `npm run check:repo`、`npm test`、`npm run test:offline` 及下列專項。

```text
node tests/gameplay/flight-landing.mjs
node tests/gameplay/special-cases.mjs --ui
node tests/gameplay/round-play.mjs
node tests/gameplay/photography.mjs
node tests/presentation/overview.mjs
node tests/gameplay/special-jet.mjs
node tests/gameplay/rotorcraft-controls.mjs
node tests/gameplay/demolition.mjs
node tests/gameplay/special-entry.mjs
node tests/gameplay/special-offline.mjs
node tests/gameplay/special-scenery.mjs
node tests/gameplay/special-projectiles.mjs
node tests/gameplay/special-guards.mjs
node tests/gameplay/special-sections.mjs
node tests/gameplay/special-bystanders.mjs
```
