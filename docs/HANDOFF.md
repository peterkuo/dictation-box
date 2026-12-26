# dictation-box 接手紀錄

## 專案狀態

- 版本：`v002 · Beta`（`version.js` 維持 `const RELEASE = 'v002';`）
- 狀態：已於 2026-12-26 完成 `docs/REVIEW.md`（原評分 82）全部 Top 3 與 5 項關鍵 Bug 修繕、重建 `offline.html`，並通過全套單元測試、`stability-lint`（0 error / 0 warn）與 `stability-smoke`（5/5 gates）。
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

- **v002 · Beta 修繕與驗證（2026-12-26，依 `docs/REVIEW.md`）**：
  - 手機首屏一屏化（`style.css`、`index.html`、`app.js`）：單列 `.topbar`（`#language` 不換行）、`.secondary-actions` 維持雙欄並排、`.control-strip` 緊湊單列、`#engineStatus` 語音正常時隱藏、`.preset-bar` 有題庫時折疊為「套用範例 ▾」；全面落實 44px 觸控熱區（R100）。
  - 防誤觸 Undo 與 Top Layer Toast（R098、R099）：`#toast` 改為 `popover="manual"` 並內建「復原」按鈕；清空題庫、套用範例、清空錯字本、移出錯字本皆支援 5 秒一鍵 Undo。
  - 核心邏輯修繕：`maskClue()` 對英文單字加上 `\b` 詞邊界防誤遮罩；`#q=` 分享連結暫存 `ownPrefs` 並在 `#dismissShared` 完整還原；錯字本不誤刪歷史紀錄、答對錯字本題目提供一鍵「移出錯字本」、區分「重考本場錯字」與「練習歷史錯字」文案與樣式；第一題停用 `#prevWord`；修正朗讀中暫停再恢復重唸當題並延長 TTS 逾時下限至 `5500ms`。
  - 18 語系整合與「？」危險區隔離：將 `app.js` 原本 3 語系 `uiText` 全部併入 `locales.js` 18 語系字典；`#helpDialog` 將 `#clearMistakes` 獨立移至 `.danger-zone` 與 `#testAudio` 分離。
  - 測試結果：`node --test tools/verify.mjs` 18/18 PASS、`stability-lint.mjs dictation-box` PASS（0 error, 0 warn）、`stability-smoke.mjs dictation-box` PASS（5/5 gates）。
- 自動測試與無頭煙霧測試（2026-12-25，v001）：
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
