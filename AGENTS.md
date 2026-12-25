# dictation-box 專案規則

此為獨立的 GitHub Pages Web App（公開倉 `peterkuo/dictation-box`，預設分支 `main`）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。用繁體中文（台灣）溝通。

- 每次施工先按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（先讀第一、二層且絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 狀態；預設嚴格隔離不讀其他專案。
- 寫入前透過 `../webapp-kit/tools/lock.mjs` 取得專案鎖；收尾或移交時釋放鎖。
- 發布階段：`v001 · Beta`（`version.js` 維持純 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`）。轉正（移除 `Beta` 標記）前須通過 `webapp-kit/docs/PERSONA-QA.md` 5 角色黑盒假人驗貨畢業考。

## 本專案特有需求

- **核心流程**：貼上題庫（支援 `詞語｜例句或提示`）→ 自動慢速唸兩遍＋可調倒數秒數（紙筆手寫）→ 超大標楷體田字格／英文四線三格對答案 → 一鍵紅筆圈錯收進錯字複考組 → URL Hash（`#q=...`）一鍵分享。
- **破音字遮罩**：例句中出現目標詞語時，聽寫階段必須自動遮罩為底線空格（不爆雷答案）。
- **優雅降級**：偵測無可用 Web Speech API 語音引擎時，自動切換為無聲節拍提示模式（視覺脈動環＋短促 WebAudio 提示音），絕不使用持續無聲音訊防休眠。
- **隱私底線**：題庫與錯字本只存 `localStorage`，分享內容只編碼在 `#q=...` URL 片段，絕不送往伺服器或統計。
- **R053 分享歸類**：屬帶參數分享型工具，分享按鈕同時配置於主頁（準備區）與考後結算高動機處。
- **投遞箱同步**：`tools/publish.mjs` 偵測 `WEBAPP_DIRECTORY_QUEUE === '1'` 時略過內層 `syncDirectory()`，配合 `publish-app.mjs dictation-box --publish --queue` 原子排入公開目錄佇列。
