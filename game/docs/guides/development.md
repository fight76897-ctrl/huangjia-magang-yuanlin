# 開發環境

使用 Node.js 26 和 npm。從 Git 倉庫根目錄進入 `game/` 啟動開發伺服器。

```sh
cd game
npm ci
npm run dev
```

後續命令均在 `game/` 執行。瀏覽器測試使用 Playwright 和本機 Chrome，需支援 WebGL 2。錄影另需 FFmpeg 與 FFprobe。建置遊戲無須重新生成地圖或模型。

`npm run build` 產生 `game/dist/index.html`。正式更新請依照[發布步驟](../architecture/release.md)。遊玩時建議[下載遊戲 ZIP](https://github.com/fight76897-ctrl/huangjia-magang-yuanlin/raw/refs/heads/main/MGCollege.zip)，解壓縮後用瀏覽器開啟 `MGCollege.html`。
