# 第三輪回歸逐檔紀錄

以 `game/tests/` 下檔案去重，含兩個本機補充檔 `world/residence-survey.mjs`（通過）與 `actors/toon-nose.mjs`（未測）。以完整複測結果計，命令變體、重跑與子斷言不重複計數。工程檢查與打包另列於第三輪報告。

共 226 檔：通過 183，失敗 15，未測 18，輔助 10。

> 後續複測：上面是第三輪交付時的原始統計。北門整合後，原先失敗的 15 個檔案已逐一修復或校正並通過。見[逐項說明及重跑方式](../north-gate/regressions.md)。未測項目不計入通過。

第二輪對照使用 `87e9114`：Node 測試自 Git 載入該版變更模組；瀏覽器測試在記憶體內載入同版來源，保留相同的 Chrome、素材與斷言。兩個原本不接受 JSON 的角色測試在兩版都補上相同的載入支援。未以新模型作歷史基準。

| `tests/` 相對路徑 | 結果 | 補充 |
| --- | --- | --- |
| `actors/actor-benchmark.mjs` | 通過 | 2026-12-18 歷史頁對照，非第二輪驗收鏡頭。 |
| `actors/actor-offline.mjs` | 通過 | 以 2026-12-18 的歷史頁寫入舊資料，再由本輪離線頁載入。 |
| `actors/avatar-motion.mjs` | 通過 |  |
| `actors/avatar-view.mjs` | 通過 |  |
| `actors/avatar.mjs` | 通過 |  |
| `actors/banquet-people.mjs` | 通過 |  |
| `actors/banquet-resume.mjs` | 通過 |  |
| `actors/campus-rhythm.mjs` | 通過 |  |
| `actors/campus-social-animals.mjs` | 通過 |  |
| `actors/campus-social-people.mjs` | 通過 |  |
| `actors/campus-social-playwright.mjs` | 失敗 | 第二輪同樣失敗。握爪聯合斷言未通過。距離 26.61 mm 在 40 mm 以內，測試還要求替代手模可見。 |
| `actors/campus-social-riders.mjs` | 通過 |  |
| `actors/cat-feeding.mjs` | 通過 |  |
| `actors/character-delivery.mjs` | 通過 | 檢查候選單檔與 4 個模型，不使用 `--published`。 |
| `actors/character-shadows.mjs` | 通過 | 修正測試進入點，保留原有深度及像素檢查。 |
| `actors/clip-inventory.mjs` | 通過 |  |
| `actors/clip-player.mjs` | 通過 |  |
| `actors/couple-impact.mjs` | 通過 |  |
| `actors/court-friends.mjs` | 通過 |  |
| `actors/crowds-capture.mjs` | 通過 | 修正測試進入點，十地點、四檔畫質。 |
| `actors/crowds.mjs` | 通過 |  |
| `actors/detention.mjs` | 通過 |  |
| `actors/external-motion.mjs` | 未測 | 驗證早期本機 Mixamo 轉換包與 Git 歷史骨架，非當前執行碼的獨立驗收。 |
| `actors/feline-rig.mjs` | 通過 |  |
| `actors/feline-showcase.mjs` | 通過 |  |
| `actors/friend-scenes.mjs` | 失敗 | 第二輪同樣失敗。走路情境取到 `kiss` 狀態。 |
| `actors/garment-bvh.py` | 輔助 | Blender 子程序 |
| `actors/garment-fit.mjs` | 未測 | 需外部 Blender 並與 Python 共用固定輸入輸出目錄；PATH 和 BLENDER 均未提供。 |
| `actors/hand-closeup.mjs` | 通過 |  |
| `actors/herd-showcase.mjs` | 通過 | 核實歷史 before 檔並唯讀指定路徑；兩張 before 輸出與歷史雜湊一致。 |
| `actors/keeper.mjs` | 通過 |  |
| `actors/motion-clips.mjs` | 通過 |  |
| `actors/motion-mesh.mjs` | 輔助 | 動作取樣共用工具 |
| `actors/motion-regression.mjs` | 失敗 | 第二輪同樣失敗。測試預期 43 個片段，實際 45 個。 |
| `actors/motion-scenes.mjs` | 輔助 | 共用測試場景 |
| `actors/motion-video.mjs` | 未測 | FFmpeg 製片及影片覆核流程，非獨立功能測試。 |
| `actors/named-people.mjs` | 通過 |  |
| `actors/named-probe.mjs` | 輔助 | 具名角色測試頁 |
| `actors/npc-evidence.mjs` | 未測 | 需既有歷史 before、final 證據及靜態快照；預期的 ../local/test-output/npc-qa/before 與 final 不在。 |
| `actors/npc-offline.mjs` | 通過 |  |
| `actors/npc-overdraw.mjs` | 未測 | 需 local/test-output/npc-qa/overdraw-after/src 等獨立快照；目錄不存在，不建立工程副本。 |
| `actors/npc-reactions.mjs` | 通過 |  |
| `actors/npc-report.mjs` | 未測 | 歷史證據報表生成器，依賴的 local/renders/sculpt/npc 資料集不存在。 |
| `actors/npc-social-play.mjs` | 通過 |  |
| `actors/pair-contact.mjs` | 通過 |  |
| `actors/pet-contact.mjs` | 失敗 | 第二輪同樣失敗。手部接觸偏差 0.010169 m。 |
| `actors/player-prop-contact.mjs` | 失敗 | 第二輪同樣失敗。服裝檢查 `skirt.visible` 未成立。 |
| `actors/pursuit-vehicle.mjs` | 通過 |  |
| `actors/pursuit.mjs` | 通過 |  |
| `actors/resident-prop-contact.mjs` | 失敗 | 第二輪同樣失敗。閱讀 1.5 秒時手與道具失去接觸。 |
| `actors/rhythm-rules.mjs` | 輔助 | 由 campus-rhythm 載入 |
| `actors/sculpt-stage.mjs` | 未測 | 舊版雕刻快照及新模型的對照出圖、轉台影片流程，不屬當前功能回歸。 |
| `actors/semester-motion.mjs` | 未測 | 需要歷史動作工程、原始 FBX、Blender 及匯出紀錄；本輪不進行動畫製作來源審計。 |
| `actors/skin-lighting.mjs` | 失敗 | 第二輪同樣失敗。允許載入 JSON 後，M-short 臉部顏色差值 72.39，門檻 10。 |
| `actors/skin-tone.mjs` | 通過 |  |
| `actors/swan-roam.mjs` | 通過 |  |
| `actors/swim-motion.mjs` | 通過 |  |
| `actors/toon-actions.mjs` | 失敗 | 第二輪同樣失敗。`--sample` 的 mixer 清單未捕獲 `Hard Stop`；GLB 仍含該動作，疊加層不在該清單中。 |
| `actors/toon-ear-check.mjs` | 失敗 | 第二輪同樣失敗。耳部連通分量預期 2，實際 0。 |
| `actors/toon-expression.mjs` | 失敗 | 第二輪同樣失敗。允許載入 JSON 後，男模板 2.6 秒的負 X 側翻面檢查 25，預期 0。 |
| `actors/toon-nose.mjs` | 未測 | 固定 04e399e8 歷史頭模的鼻部雕刻變更量比較，非目前角色功能驗收。 |
| `actors/toon-profile.mjs` | 未測 | 歷史側臉比對圖；所需 local/renders/toon/head-male.png 和 head-female.png 不存在。 |
| `actors/toon-report.mjs` | 未測 | 檢查 2026-12-18 封存的 Shunde-Character-Validation.html，並非目前遊戲。 |
| `actors/toon-rig.mjs` | 通過 |  |
| `actors/toon-stage.mjs` | 未測 | 需 local/renders/toon/head-male.png、head-female.png 配合 TOON.png 校準；兩張取樣圖缺失。 |
| `actors/toon-wardrobe.mjs` | 通過 |  |
| `actors/waist-bvh.py` | 輔助 | Blender 子程序 |
| `actors/waist-motion.mjs` | 未測 | 數值模式仍需啟動 Blender 的 waist-bvh.py；PATH 和 BLENDER 均未提供。 |
| `actors/waist-source.py` | 未測 | 需 Blender 載入 bpy 和可編輯 Student 工程，屬美術來源檢查。 |
| `actors/wild-behavior.mjs` | 通過 |  |
| `actors/wildcats.mjs` | 通過 |  |
| `gameplay/aim-shootout.mjs` | 通過 |  |
| `gameplay/album.mjs` | 通過 | 首輪測試頁載入逾時，隔離 Vite 快取和監看後以原限時複測。 |
| `gameplay/basketball.mjs` | 通過 |  |
| `gameplay/campus-arcade.mjs` | 通過 |  |
| `gameplay/campus-maps.mjs` | 通過 |  |
| `gameplay/campus-race.mjs` | 通過 |  |
| `gameplay/campus-rules.mjs` | 通過 |  |
| `gameplay/car-ball-physics.mjs` | 通過 |  |
| `gameplay/character-quests-play.mjs` | 通過 |  |
| `gameplay/classroom.mjs` | 通過 |  |
| `gameplay/club-games.mjs` | 通過 | 首次橫屏按鍵命中異常，觸控獨跑及完整雙端複測。 |
| `gameplay/commerce-offline.mjs` | 通過 | 分開測試新存檔與 `--legacy` 餘額。 |
| `gameplay/commerce-wallet.mjs` | 通過 |  |
| `gameplay/commerce.mjs` | 通過 | 初次暫存路徑含 #，改到工程的專用暫存目錄後重跑。 |
| `gameplay/court-rules.mjs` | 通過 |  |
| `gameplay/debris-budget.mjs` | 通過 |  |
| `gameplay/demolition.mjs` | 通過 |  |
| `gameplay/escape-play.mjs` | 通過 |  |
| `gameplay/exercise.mjs` | 通過 |  |
| `gameplay/fitness.mjs` | 通過 |  |
| `gameplay/guest-clock.mjs` | 通過 |  |
| `gameplay/main-story-play.mjs` | 通過 |  |
| `gameplay/medical-browser.mjs` | 通過 |  |
| `gameplay/medical-practice.mjs` | 通過 |  |
| `gameplay/missions-rules.mjs` | 通過 |  |
| `gameplay/multiplayer-bed.mjs` | 通過 |  |
| `gameplay/multiplayer.mjs` | 通過 | `--local-only`；同機兩頁，不使用外部訊號服務。 |
| `gameplay/order-epilogue.mjs` | 通過 |  |
| `gameplay/order-trails-play.mjs` | 通過 |  |
| `gameplay/order-trails.mjs` | 通過 |  |
| `gameplay/party-arenas.mjs` | 通過 |  |
| `gameplay/party-combat.mjs` | 通過 |  |
| `gameplay/party-play.mjs` | 通過 | 含 `--race-ai-only`；另測派對遊戲入口。 |
| `gameplay/party-rules.mjs` | 通過 |  |
| `gameplay/party-stakes.mjs` | 通過 |  |
| `gameplay/party-sync.mjs` | 通過 |  |
| `gameplay/party-teams.mjs` | 通過 |  |
| `gameplay/party-territory.mjs` | 通過 |  |
| `gameplay/party-tour-play.mjs` | 通過 |  |
| `gameplay/party-tour.mjs` | 通過 |  |
| `gameplay/phone-questions.mjs` | 通過 |  |
| `gameplay/phone-study.mjs` | 通過 |  |
| `gameplay/phone-water.mjs` | 通過 |  |
| `gameplay/photography.mjs` | 通過 |  |
| `gameplay/poses.mjs` | 失敗 | 第二輪同樣失敗。步態相位 4.13643，預期 π；在瀏覽器部分之前中止。 |
| `gameplay/progression-play.mjs` | 通過 |  |
| `gameplay/progression.mjs` | 通過 |  |
| `gameplay/room-sync.mjs` | 通過 |  |
| `gameplay/rotorcraft-controls.mjs` | 通過 |  |
| `gameplay/save-data.mjs` | 通過 |  |
| `gameplay/save-play.mjs` | 通過 |  |
| `gameplay/special-bystanders.mjs` | 通過 |  |
| `gameplay/special-entry.mjs` | 通過 |  |
| `gameplay/special-guards.mjs` | 通過 |  |
| `gameplay/special-jet.mjs` | 通過 |  |
| `gameplay/special-offline.mjs` | 通過 |  |
| `gameplay/special-projectiles.mjs` | 通過 |  |
| `gameplay/special-scenery.mjs` | 通過 |  |
| `gameplay/special-sections.mjs` | 通過 |  |
| `gameplay/street-events-play.mjs` | 通過 | 修正第一次成就覆蓋任務結語，驗證同屏與 15 XP。 |
| `gameplay/street-events.mjs` | 通過 |  |
| `gameplay/study.mjs` | 通過 |  |
| `gameplay/team-map-menu.mjs` | 通過 |  |
| `gameplay/today-play.mjs` | 通過 |  |
| `gameplay/today.mjs` | 通過 |  |
| `gameplay/weapon-showcase.mjs` | 未測 | 展示圖產生器，不製作素材。 |
| `gameplay/wrap-order.mjs` | 通過 |  |
| `gameplay/wrap-shop-fixture.mjs` | 輔助 | 改裝鋪瀏覽器測試工具 |
| `gameplay/wrap-shop-perf.mjs` | 通過 |  |
| `gameplay/wrap-shop-play.mjs` | 通過 |  |
| `integration/banquets.mjs` | 通過 |  |
| `integration/campus-life.mjs` | 通過 |  |
| `integration/campus-reel.mjs` | 未測 | 製作宣傳影片，不是獨立回歸。 |
| `integration/campus-sandbox.mjs` | 通過 |  |
| `integration/deep-audit.mjs` | 失敗 | 第二輪同樣失敗。16 m/s 的兩個方向在檢查時未恢復，2 對 0。 |
| `integration/detention.mjs` | 通過 |  |
| `integration/explore.mjs` | 失敗 | 第二輪同樣失敗。舊版探索最初等候載入超時。兩版相同條件重測都停在不可見的 `#directory`。現用 free-roam 與 offline-explorer 另列。 |
| `integration/free-roam.mjs` | 通過 |  |
| `integration/jing-lake.mjs` | 通過 |  |
| `integration/mobile-play.mjs` | 通過 |  |
| `integration/motion-integration.mjs` | 失敗 | 第二輪同樣失敗。同一時間戳重複推進轉身。 |
| `integration/offline-explorer.mjs` | 通過 |  |
| `integration/pet-rides.mjs` | 通過 |  |
| `integration/repo-tools.mjs` | 通過 | `node --test`，21 個子測試。 |
| `integration/semester.mjs` | 通過 |  |
| `integration/sports-grounds.mjs` | 通過 | 修正取景測試，保留圍欄及 12 個畫面的檢查。 |
| `narrative/banquets.mjs` | 通過 |  |
| `narrative/character-quests.mjs` | 通過 |  |
| `narrative/main-story.mjs` | 通過 |  |
| `narrative/medical-story.mjs` | 通過 |  |
| `narrative/npc-dialogue.mjs` | 通過 |  |
| `physics/impact-mixamo-play.mjs` | 通過 |  |
| `physics/impact-physics.mjs` | 通過 |  |
| `physics/impact-play.mjs` | 通過 |  |
| `physics/impact-video.mjs` | 未測 | FFmpeg 碰撞錄影與轉碼，未製片；實機碰撞已由 impact-play 與 impact-mixamo-play 驗證。 |
| `physics/lake-entry.mjs` | 通過 |  |
| `physics/named-flight.mjs` | 通過 |  |
| `presentation/audio-build.mjs` | 通過 |  |
| `presentation/audio-library.mjs` | 通過 |  |
| `presentation/audio-play.mjs` | 通過 | 錄音測試素材與 `--real`；含淡化、間隔、壓低音量、15 個琴鍵。 |
| `presentation/building-labels.mjs` | 通過 |  |
| `presentation/environment.mjs` | 通過 | 獨立複測並關閉測試頁自動刷新，保留標籤與音量斷言。 |
| `presentation/hud-helper.mjs` | 輔助 | HUD 操作共用函式 |
| `presentation/hud.mjs` | 通過 |  |
| `presentation/map-layers.mjs` | 通過 |  |
| `presentation/minimap-play.mjs` | 通過 |  |
| `presentation/minimap.mjs` | 通過 |  |
| `presentation/overview.mjs` | 通過 |  |
| `presentation/radio.mjs` | 通過 |  |
| `vehicles/driver-clearance.mjs` | 通過 |  |
| `vehicles/driving-play.mjs` | 通過 |  |
| `vehicles/driving.mjs` | 通過 |  |
| `vehicles/fleet-campus.mjs` | 通過 |  |
| `vehicles/fleet-game.mjs` | 通過 |  |
| `vehicles/fleet-persistence.mjs` | 通過 |  |
| `vehicles/mobility.mjs` | 失敗 | 第二輪同樣失敗。舊斷言步行速度 1.7，實際 2.0332。 |
| `vehicles/motion-vehicles.mjs` | 通過 |  |
| `vehicles/race-nitro.mjs` | 通過 |  |
| `vehicles/scooter-rider-contact.mjs` | 通過 |  |
| `vehicles/traffic.mjs` | 通過 |  |
| `vehicles/vehicle-motion.mjs` | 通過 |  |
| `vehicles/vehicle-showcase.mjs` | 通過 |  |
| `vehicles/wrap-render.mjs` | 通過 |  |
| `vehicles/wrap-style.mjs` | 通過 |  |
| `world/blender-framing.py` | 未測 | Blender 出圖檢查；本次未更換場景模型。 |
| `world/building-colors.mjs` | 通過 |  |
| `world/campus-checks.mjs` | 通過 | `residences` 與 `labels` 各一次，以下兩個補充檢查隨套件載入。 |
| `world/campus-crossings.mjs` | 通過 |  |
| `world/court-fencing.mjs` | 通過 |  |
| `world/court-surfaces.mjs` | 通過 |  |
| `world/field-geometry.js` | 輔助 | 由 field.mjs 執行 |
| `world/field.mjs` | 通過 |  |
| `world/food-street-performance.mjs` | 通過 | `--backend=default`；首次軟體後端矩陣詳見 [幀時間](food-street.md)，後續複測見第三輪報告。 |
| `world/garden-art.mjs` | 通過 |  |
| `world/geography.mjs` | 通過 |  |
| `world/ground-plants.mjs` | 通過 |  |
| `world/groundcover.mjs` | 通過 |  |
| `world/guide.mjs` | 通過 |  |
| `world/interior-snapshot.mjs` | 通過 |  |
| `world/landmark-labels.mjs` | 通過 | 由 `test:labels` 載入。 |
| `world/navigation-page.mjs` | 輔助 | 地圖測試頁 |
| `world/north-parking.mjs` | 通過 |  |
| `world/plan.mjs` | 通過 |  |
| `world/reconstruction.mjs` | 通過 |  |
| `world/residence-survey.mjs` | 通過 | 由 `test:residences` 載入。 |
| `world/rooftop.mjs` | 通過 |  |
| `world/room-directory.mjs` | 通過 |  |
| `world/room-life.mjs` | 通過 |  |
| `world/rooms-50.mjs` | 通過 | 桌面和直屏各 50 次，兩種資源計數各自比較。 |
| `world/stairwell.mjs` | 通過 |  |
| `world/teaching-interior-geometry.js` | 通過 |  |
| `world/teaching-orientation.mjs` | 通過 |  |
| `world/teaching.mjs` | 通過 |  |
| `world/track-fence.mjs` | 通過 |  |
| `world/walkway.mjs` | 通過 |  |
