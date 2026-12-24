# 開發環境

使用 Node.js 26 和 npm。從 Git 倉庫根目錄進入 `game/` 啟動開發伺服器。

```sh
cd game
npm ci
npm run dev
```

後續命令均在 `game/` 執行。瀏覽器測試使用 Playwright 和本機 Chrome，需支援 WebGL 2。錄影另需 FFmpeg 與 FFprobe。建置遊戲無須重新生成地圖或模型。

`npm run build` 產生 `game/dist/index.html`。正式更新請依照[發布步驟](../architecture/release.md)。下載遊玩可直接使用 [MGCollege.html（v1.10 Release）](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/releases/download/v1.10/MGCollege.html)。
