# dictation-box 接手紀錄

## 專案狀態

- 版本：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`）
- 狀態：核心功能、18 語系字典、離線單檔 `offline.html`、Service Worker 雙快取隔離、專屬幾何教具圖示已實作完成；準備進行發布前驗收、本機提交、GitHub 公開倉與 Pages 發布、投遞箱排入公開目錄。
- 目標對象與裝置：台灣國小一～六年級與陪讀家長／老師；全裝置支援（行動裝置直握優先，桌面支援鍵盤快捷鍵）。

## 施工前查核與適用條件

- 查核日期：2026-12-25
- 已讀規範：`webapp-kit/AGENTS.md`、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/KNOWLEDGE.md`。
- 產品差異與歸類：
  - R053 分享歸類：**帶參數分享型工具**（`#q=...` 分享給全班 LINE 群組），分享按鈕配置於主頁準備區與考後結算區。
  - R042 署名與版號：頂列純文字不可點擊 `v001 · Beta by TaiOne`；「？」底部含 `moreApps`（另開公開清單）與 `feedback`（另開意見許願箱）。
  - Beta 標記：已標記 `v001 · Beta`；日後轉正前須通過 5 角色黑盒假人驗貨（`PERSONA-QA.md`）。
  - 無聲音訊禁令：遵守（僅用短促提示音＋`visibilitychange` 回收＋選用 Screen Wake Lock）。

## 檔案分工、資料保存、版本與快取機制

- `index.html` / `style.css` / `app.js` / `locales.js`：主介面、田字格＋四線三格樣式、聽寫引擎與 18 語系。
- `sw.js` / `site.js` / `download.js` / `versions.js` / `version.js`：雙快取隔離（瀏覽器自動查版、安裝版手動更新）、GoatCounter 統計隔離、離線單檔下載與歷史版本。
- `localStorage` 鍵：`dictation-box.language`、`dictation-box.data`（含 `schemaVersion: 1`，所有讀寫包在 `try/catch`）。
- 分享格式：URL Hash `#q=<utf8-base64url-json>`（支援純文字逐行降級）。

## 單檔離線版產生與驗收、授權和素材來源

- 指令：`node tools/offline.mjs`（已內建於 `prepare-preview.mjs`）。
- 圖示：`tools/icons.mjs` 原創生成 180/192/512 PNG（暖白紙卡＋墨綠田字格＋朱砂圈記＋聲波弧）。
- 授權：MIT License（`© 2026 TaiOne`），零外部執行期 CDN，詳見 `docs/RIGHTS.md`。

## 預覽、測試與發布指令

```sh
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

- 公開目錄投遞：於 `webapp-kit` 執行 `node tools/publish-app.mjs dictation-box --publish --queue`（配合 `WEBAPP_LOCK_TOKEN`）。

## GitHub 儲存庫、分支、Pages 來源、正式網址

- 儲存庫：`https://github.com/peterkuo/dictation-box`（Public，預設分支 `main`）
- 首次發布提交：`8f36389e4c63a0594fe3dc9d7bc2444809015733`（`v001 · Beta`）
- Pages 來源：`main` 根目錄 `/`（`https_enforced: true`, `public: true`）
- 正式網址：`https://peterkuo.github.io/dictation-box/`
- Pages 建置狀態：`status=built`（`commit: 8f36389e4c63a0594fe3dc9d7bc2444809015733`，`updated_at: 2026-12-25T10:41:54Z`，無錯誤）
- 公開目錄投遞箱：`directory_queue` `id: 36`（`status: pending`，等待 `webApps` PR 窗口 `flush` 合併上線）
- 本機測試清單：`catalog.local` 已登記 `dictation-box`（「國英聽寫考官」）
- 線上 HTTP 查核備註：本機 CLI 環境直連 `peterkuo.github.io` 發生逾時（`gh api` 正常），故實際瀏覽器開啟與 HTTP 200 留待外網／實機確認。

## 已測項目與結果、實機待測項目

- 自動測試與無頭煙霧測試（2026-12-25）：
  - `node --test tools/verify.mjs`：18/18 PASS（含題庫解析、破音字遮罩、URL `#q=` 往返、18 語系、離線單檔白名單、SW 雙快取、R042、GoatCounter 隔離、歷史版本封存、無孤兒控件）。
  - `node tools/stability-lint.mjs dictation-box --strict`：PASS（0 error, 0 warn）。
  - `node tools/knowledge-check.mjs dictation-box`：PASS（0 error, 0 warn）。
  - `node tools/stability-smoke.mjs dictation-box`：PASS（5/5 gates）。
  - 專屬無頭瀏覽器 E2E（桌面 `1280x800` 與手機 `390x844`）：7/7 核心流程 PASS、0 `console.error` / 0 `pageerror`、`de` 與 `ar` RTL 零水平溢位、破音字例句遮罩正常、田字格＋四線三格渲染正常、圈錯複考正常、`#q=` 分享不覆寫本機題庫正常、`file://offline.html` 直開互動正常。
- 實機待測項目：
  - iPhone / iPad Safari 實際語音聲線（`zh-TW` 美佳/Meijia 等）與靜音鍵行為。
  - Android Chrome 無語音包時的自動無聲節拍降級體驗。
  - LINE 聊天室貼上 `#q=...` 網址的實際點擊與開啟。
  - 主畫面獨立視窗安裝與「？」手動更新。

## 已知限制與下一步

- 部分非中英文語系（如 `ja`～`th`）在 Beta 版已補齊主要導覽、按鈕與公開清單名稱，部分細部考場提示文句仍先沿用英文備援（轉正前可補全 18 語系母語潤飾）。
- 下一步：待使用者試用回饋後執行 Persona QA 畢業考並評估轉正 `v002`。
