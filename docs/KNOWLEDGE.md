# dictation-box 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `dictation-box` 專案專屬知識（壓縮後維持 ≤ 150 行，不抄錄全域共通規範）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 台灣家長與班級群組最剛需的國英聽寫自測工具：貼上本週圈詞或英文單字，自動慢速唸兩遍＋可調倒數讓孩子紙筆手寫，考完超大楷體答案格一鍵圈錯複考，並用 `#q=...` 網址一鍵分享給全班 LINE 群組。

### 🏛️ 不可動憲法原則
1. **紙筆優先**：聽寫期間只提供節拍、倒數與遮罩後的例句提示，絕不在聽寫中爆雷答案，也不逼孩子在螢幕打字替代手寫。
2. **極簡教具感**：遵循 `TASTE.md` 無印生宣紙質感，零卡通插畫、零滿屏 emoji、零廣告與零外部 CDN，100% 離線可用。
3. **破音字防混淆**：支援「詞語｜例句或提示」格式，朗讀詞語後補唸例句，畫面提示自動遮罩目標詞語。
4. **無語音必降級**：裝置無可用本機語音引擎時，自動切換為視覺脈動＋短促 WebAudio 提示音的無聲節拍模式，絕不使用無聲音訊防休眠。
5. **零上傳隱私**：題庫與錯字本只存本機 `localStorage`，分享網址只用 URL Hash（`#q=...`），不進統計與後端。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`：「台灣家長與班級群組最剛需的聽寫自測工具。家長貼上本週圈詞或英文單字（支援『詞語｜例句或提示』避免破音字與同音字混淆），系統用本機 Web Speech API 自動慢速唸兩次＋可調倒數等待秒數讓孩子拿原本紙筆手寫；考完展開超大楷體答案格，點錯的題目一鍵收進『錯字複考組』；支援 URL Hash（#q=...）一鍵分享考題給全班 LINE 群組；離線無語音引擎時優雅降級為無聲節拍提示模式。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-25`｜本機語音引擎差異｜Web Speech API (`speechSynthesis`) 仰賴作業系統內建聲線；iOS Safari／macOS／Windows 多半有 `zh-TW` 與 `en-US`，部分精簡版 Android 或 Linux 無頭瀏覽器可能回傳空清單 `voices.length === 0`，因此程式在啟動與每次 `voiceschanged` 後自動偵測並降級為無聲節拍提示模式。｜日後若需跨平台統一真人聲線，需另行討論離線語音包大小（通常數十 MB）或雲端 TTS 隱私成本。
- `2026-12-25`｜`RELEASE` 與 `Beta` 標記分離｜`sw.js`、`offline.mjs`、`verify.mjs`、`directory-queue.mjs` 均以嚴格 regex `/^const RELEASE = 'v\d{3,}';$/` 解析 `version.js`，因此 `version.js` 必須保持純 `'v001'`，而 `· Beta` 顯示在 `index.html` 頁首與問號版號區。｜轉正時移除 `· Beta` 文字並升版至 `v002`（須先過 Persona QA）。
- `2026-12-25`｜標楷體字型跨平台差異｜答案格採純系統字體堆疊 `'BiauKai', 'DFKai-SB', 'TW-Kai', 'Kaiti TC', 'STKaiti', serif`（零外部字型 CDN）；macOS/iOS 顯示 BiauKai、Windows 顯示標楷體，其餘系統退回 serif。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-25`｜URL Hash 採 UTF-8 Base64URL JSON｜避免中文直接 URL encode 在 LINE 聊天室內斷連結或超長；同時保留純文字逐行降級解碼與 16,000 字元上限防濫用。
- `2026-12-25`｜外來分享考題不覆寫本機題庫｜從 `#q=...` 開啟時僅載入至暫存編輯區並顯示提示列，使用者需主動按「存為我的題庫」才會寫入 `ownRawText`，避免老師發的連結蓋掉家長原本準備的考題。
- `2026-12-25`｜WebAudio 資源回收與螢幕常亮｜僅於轉場／起寫／倒數最後 3 秒／圈錯播放 45–200ms 短促音，頁面隱藏時 `audioCtx.suspend()` 回收；聽寫中只用 Screen Wake Lock API，不支援則忽略。
- `2026-12-25`｜`tools/publish.mjs` 投遞箱相容｜當 `WEBAPP_DIRECTORY_QUEUE === '1'` 或 `WEBAPP_SYNC_PARENT` 存在時跳過內層 `syncDirectory()`，避免與 `publish-app.mjs --publish --queue` 重複鎖 `webApps`。 `[promote:global]`

### 踩坑與解法（防重踩）
- `2026-12-25`｜`verify.mjs` 離線檢查白名單｜R042 的 `moreApps`（`https://peterkuo.github.io/webApps/`）與 `feedback`（`https://peterkuo.github.io/webApps/feedback/?...`）皆須精確剝離後再檢查其餘零外部 `href`/`src`。

### 🚫 故意不做／已否決方案（Anti-Patterns）
- `2026-12-25`｜不做螢幕手寫／鍵盤打字作答框｜核心場景是讓台灣小學生拿原本紙筆作業本寫字，螢幕作答反而違背護眼與練習筆順初衷。
- `2026-12-25`｜不使用無聲音訊循環防休眠｜違反 `webapp-kit` `design.md` 明確規定，耗電且影響藍牙設備。
- `2026-12-25`｜不在 `version.js` 寫 `v001-beta`｜會破壞 `sw.js`、`directory-queue.mjs` 與歷史封存工具的版號數值解析。
- `2026-12-25`｜不嵌入外部楷體 WebFont CDN｜體積龐大且破壞 Zero CDN Drift 與單檔離線 `offline.html`。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
