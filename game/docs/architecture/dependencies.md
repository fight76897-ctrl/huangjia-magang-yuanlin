# 依賴與檢查

[模組索引](module-index.md)列出各功能入口。下表的上游指本模組直接讀取的專案模組，下游指直接引用本模組的呼叫端。只統計 `src/` 內檔案，排除對本模組的引用。以[逐檔清單](dependencies.json)為準。

| 模組 | 上游 | 下游 |
| --- | --- | --- |
| core | actors、gameplay、narrative、physics、presentation、shared、vehicles、world | `index.html` 載入 |
| world | shared、actors、gameplay、presentation、vehicles | actors、core、gameplay、narrative、physics、presentation、shared、vehicles |
| actors | world、physics、vehicles、shared、gameplay、narrative | core、gameplay、narrative、physics、presentation、vehicles、world |
| vehicles | world、actors、physics、gameplay | actors、core、gameplay、physics、presentation、world |
| physics | world、actors、vehicles | actors、core、gameplay、vehicles |
| gameplay | actors、vehicles、world、shared、narrative、physics、presentation | actors、core、narrative、presentation、vehicles、world |
| narrative | actors、gameplay、world | actors、core、gameplay、presentation |
| presentation | world、vehicles、shared、actors、gameplay、narrative | core、gameplay、world |
| shared | world 的地面與邊界資料 | actors、core、gameplay、presentation、world |

例如 `actors` 的步態讀取 `physics/movement/motion.js`，而 `physics/collision/life.js` 會建立行人。判斷初始化循環時要追蹤實際檔案和匯入方向。

## 更新流程

1. 從倉庫根目錄進入 `game/` 後執行 `npm run check:modules`。它與 `npm run check:repo` 共用[檢查器](../../tools/validation/check-repo.mjs)，只讀取檔案和 Git 狀態。
2. 依錯誤的檔名和行號修正大小寫、失效匯入或資源。出現 `circular import` 時，沿報出的回路檢查初始化順序，可將確實共用的資料拆到沒有反向引用的檔案。
3. 有增刪檔案、匯入或資源時，執行 `npm run docs:dependencies` 重建 `dependencies.json`，檢查差異後再執行 `npm run check:repo`。若模組之間的關係變動，一併更新上表。
4. 執行 `node --test tests/integration/repo-tools.mjs`、相關功能測試及[離線驗收](release.md)。

檢查器使用 Vite 的 JavaScript 語法樹。靜態匯入、再匯出和字面量動態匯入都核對檔名，只有同步匯入與再匯出參與初始化循環檢查。執行資源包含 `new URL`、`?inline`、`import.meta.glob`、CSS 和入口 HTML。工具與測試另外檢查相對匯入及 `/src/` 開頭的瀏覽器匯入。生成的 JSON 只列 `src/` 的直接依賴，不含套件、測試和文件。

`world/map/survey.js` 的 `residence-sketch.png` 是本機測繪輸入。清單保留該引用，乾淨副本可缺少原圖，安裝 `tests/world/residence-survey.mjs` 時則必須提供原圖。現行航拍使用 `presentation/camera/overview.js`。

由字串拼出的路徑、注入測試頁的程式碼、歷史快照、Python 與 Blender 外部參照仍需按實際流程驗收。移動檔案後，搜尋舊路徑並執行會用到它的建置、瀏覽器或匯出工具。
