# 醫學題庫

按 `U` 打開手機的「医学题库」，可選單科、混合或錯題練習。手機沿用日記的原有題目與記錄，另載入 44 道附教材出處的原創練習，包括組織學與胚胎學。手機練習不授予解剖隨堂考的回憶物件。

從 `J` 打開「校园日记」再選「医学题库」。觸控裝置從快捷選單進日記。秋實堂四棟二樓局解實驗室的畢老師會先開啟原版解剖隨堂考，按「回题库」可切換練習。取得粉筆回憶後再找畢老師會直接進題庫。日記題庫底部保留「解剖随堂考 · 6 题」及「找毕老师」。

年級列和科目列顯示已掌握題數與總題數。可以選單科、混合或錯題重練，每輪 6、12、24 題，預設 6 題。題量不足時顯示實際數量。答題後可展開來源，沒有解析時顯示「原文未附解析」。原版 30 題保留五科原順序，沒有年級證據的題只屬原版及全部年級。相同題目有多個已核實年級時，各年級共用一份進度。

## 檔案導航

| 位置 | 責任 |
| --- | --- |
| [手機題庫](../../src/presentation/phone/medical-app.js) 和 [補充練習](../../src/gameplay/study/phone-questions.js) | 手機練習、錯題重做和各題知識來源。補充練習與公眾號原題分開保存 |
| [medical-cards.js](../../src/gameplay/study/medical-cards.js) | 原版題文、固定 ID、原順序、增量載入、`medicalNotebook` 和舊版 `practiceSet` 介面 |
| [medical-bank.js](../../src/gameplay/study/medical-bank.js) | 舊索引映射、進度、抽題、選項次序、判分、查看成績 |
| [medical-practice.js](../../src/gameplay/study/medical-practice.js) 和 [樣式](../../src/gameplay/study/medical-cards.css) | 篩選、隨堂考、練習、來源和返回路徑。模組透過 Vite 一併載入 CSS |
| [UI 呼叫端](../../src/presentation/ui/ui.js) | `notebook.open(back)` 及 `notebook.quiz('anatomy', back)` |
| [匯入器](../../tools/study/import-hmaide.mjs) | 本機資料驗證、去重、審核、統計與寫入 |
| [樣板](../../data/medical/hmaide-import.json) 和 [正式增量](../../data/medical/hmaide-delta.json) | 樣板沿用開發包格式。遊戲僅靜態匯入正式增量，無微信請求 |
| [來源索引](../../data/medical/hmaide-sources.json) 和 [審核清單](../../data/medical/hmaide-review.json) | 每篇文章或授權附件的定位、狀態、對應題號和待核對原因。兩檔均不打入遊戲 |

## 匯入原題

本次检索范围、分年级统计及仍需取得的原文和附件见[微信原题核对记录](../../data/medical/README.md)。

開發包樣板的 `sourceVerified` 為 `false`，`questions`、`sources`、`review` 都是空陣列。初始大一及大二的生理學、生物化學、病理學、病理生理學和解剖學均為零篇、零題、零重複、零待核對、零新增。未提供可逐篇列出的未讀項目。此統計限於交給匯入器的資料。

將合法取得並校對的 JSON 留在 `local/handover/`。在專案根目錄執行下列命令。第一行檢查空樣板，第二行預覽本機批次，第三行才會更新增量、索引及審核清單。非空候選題的繁簡比對使用系統 PATH 中的 ICU `uconv`，遊戲本身無此依賴。

```powershell
node tools/study/import-hmaide.mjs
node tools/study/import-hmaide.mjs local/handover/hmaide.json
node tools/study/import-hmaide.mjs local/handover/hmaide.json --write
```

1. 保留樣板 `schema`、`mode`、`accountQuery`。核對公眾號後才把 `sourceVerified` 設為 `true`。每題 `source.account` 填公眾號名，顯示名與微信號不同時另填 `source.accountId` 為 `hmaide`。`source.usageScope` 只在確定允許遊戲再利用時填 `game`。只有閱讀權時填 `read`，並在 `sources` 記錄索引。尚未讀取的來源填 `status` 為 `unread`，附 `year`、`subject` 以便分組。
2. 每題填穩定 `id`、數字 `year` 1 或 2、`semester`、`subject`、`type` 為 `single`、`prompt`、`options`、`correctId`、`explanation`、`source`。試卷未標學期或未附解析時對應欄位用空字串。可加 `major`、`scope`。選項保留原順序與數量，各有獨立的 `id` 和 `text`，選項文字不含排版字母。ID 用英數開頭，可含 `.`、`_`、`-`。匯入器為新題加 `hmaide-` 前綴。`optionCount` 可填原始選項數，`fixedOrder` 可手動指定固定順序。
3. `source` 另填 `title`、`urlOrAttachment`、`date`、`locator`、`yearEvidence`、`answerEvidence`。文章限微信原文 `/s/…` 或含 `__biz`、`mid`、`idx` 的 `/s`，保留必要的文章識別，去掉分享追蹤參數。獲授權的本機附件用 `attachment:` 加不含私人資訊的檔案識別。發布日採 `YYYY-MM-DD`，未知留空。題號或頁碼、答案出處及年級依據須明確。課表對照要註明核實得到的「大一」或「大二」及對照位置，僅憑入學屆別或學科無法確認年級。
4. 逐題檢查原圖、否定詞、數值、單位、上下標與答案表。掃描題填 `ocr` 為 `true`，人工核對後填 `ocrVerified` 為 `true`。若提供 `ocrConfidence`，本工具暫以 0.95 為審核門檻。可用 `incomplete`、`imageMissing`、`requiresImage`、`answerConflict`、`explanationConflict`、`medicalConcern` 或 `reviewRequired` 標示疑點。亦可把待查項目放入 `review`，同批同 ID 先擱置。完成核對後從本機批次的 `review` 移除，帶回相同 ID、文章定位及題號重跑。原始附件、未授權題文和個人資料留在本機。
5. 預覽輸出的 `total` 和 `byYear` 按批次統計來源、原始題量、重複、待核對、新增和未讀項目，`bank` 為合計可玩題量。比對時將繁簡、全半形、空白、標點和題號正規化，按題幹和無序選項比對，正解按選項內容對照。原文保持不變。同題只合併來源，衝突列待核對，既有題及 ID 保留。`--write` 只改內容有變的檔案。交由整合者核對後再建置。

## 進度與驗收

沿用 `smu:encounters:v2`。每題作答立即更新 `med:<id>` 的 `1` 或 `-1`，答對即移出錯題。舊 `med:<零基序號>`、`med:<科目代碼>:<科內零基序號>` 和連字號形式按原順序映射，已存在的穩定鍵優先。查看成績才增加 `med:rounds`。原版解剖隨堂考至少四題正確且查看成績後寫入 `med:anatomy-pass`，日記回憶及學生會招募加六沿用此鍵。練習不修改 4102 正式考試、補考、掛科、支教或自習紀錄。

```powershell
node --test tests/gameplay/medical-practice.mjs
node tests/gameplay/medical-browser.mjs
```

[資料測試](../../tests/gameplay/medical-practice.mjs) 只用原版題文和記憶體內的測試來源欄位。[瀏覽器回歸](../../tests/gameplay/medical-browser.mjs) 啟動獨立 Vite 測試伺服器，走實際日記、畢老師、錯題及重載路徑，輸出到 `local/test-output/medical-practice/`。完整離線驗收由整合者按[發布說明](release.md)執行。
