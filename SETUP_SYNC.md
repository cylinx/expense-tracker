# 個人雲端記帳本 v3 — Google Sheets 跨裝置同步設定指南

完成一次設定後，您就可以在 **iPhone 與 Mac** 雙裝置即時記帳同步：
- 資料直接儲存在您的 **Google 試算表**（`Expenses` 與 `Categories` 兩個工作表會自動建立）
- 支援 **樂觀更新 + 離線暫存**：手機按「加入記錄」立即顯示，沒網路也會先存本機，恢復連線後自動上傳
- 可直接把既有的 `2026_expense.json` 一鍵匯入 Google 試算表

---

## 步驟 1：建立 Google 試算表並貼上後端腳本

1. 到 [Google 試算表](https://sheets.new) 建立一個新的試算表（例如命名為 `2026 個人記帳本`）。
2. 點選上方選單 **擴充功能（Extensions）** → **Apps Script**。
3. 清空編輯器原本的程式碼，將本資料夾中的 `apps-script/Code.gs` 內容**完整貼上**。
4. 找到第 20 行：
   ```js
   const API_TOKEN = 'CHANGE_ME_2026_EXPENSE_SECRET';
   ```
   改成您自己專屬的密碼（例如 `'MyExpense2026!Secret'`），按 `⌘ + S` 儲存。

---

## 步驟 2：部署為網頁應用程式（Web App）

1. 點選 Apps Script 右上角 **部署（Deploy）** → **新增部署作業（New deployment）**。
2. 左側齒輪類型選擇 **網頁應用程式（Web app）**。
3. 設定如下：
   - **說明**：`Expense Tracker Sync`
   - **執行身分（Execute as）**：**我（Me）**
   - **誰可以存取（Who has access）**：**所有人（Anyone）**
     > 🔒 所有讀寫請求皆會驗證您的 `API_TOKEN`，沒有正確密碼會直接被拒絕。
4. 點選 **部署（Deploy）** → 完成 Google 帳號授權（若出現「Google 尚未驗證這個應用程式」，點「進階」→「前往未命名專案（不安全）」即可）。
5. 複製產生的 **網頁應用程式網址**（結尾為 `/exec`）。

---

## 步驟 3：Mac 端連線並匯入既有的 `2026_expense.json`

1. 用瀏覽器開啟本資料夾的 `index.html`（或部署到 GitHub Pages / Cloudflare Pages 後開啟網址）。
2. 點右上角 **「⚙️ 雲端設定」**，貼上 **Web App 網址** 與 **API 金鑰**，點擊 **「測試並儲存連線」**。
3. 滑到最下方 **「🛡️ 資料匯入與備份」** → 點擊 **「📤 匯入檔案 (.json / .csv)」** → 選擇原本的 `2026_expense.json`。
4. 約 1～2 秒就會把近千筆歷史資料批次寫入 Google 試算表的 `Expenses` 分頁（並自動去重）。

---

## 步驟 4：讓 iPhone 像原生 App 一樣隨時記帳

因為 iPhone 無法直接透過「檔案 App」以完整 PWA 模式執行本機 `.html`，建議將 `index.html` 放到免費靜態網頁空間（擇一，約 1 分鐘）：

- **方式 A（最快免設定）：GitHub Pages / Cloudflare Pages**
  - 把 `Tools/expense-tracker` 推到 GitHub Repo，開啟 GitHub Pages（或連到 Cloudflare Pages），取得專屬 `https://...` 網址。
  - *(註：網頁本身不含任何帳目資料或金鑰，公開 repo 也完全安全，真正資料都在您的 Google 試算表並受 `API_TOKEN` 保護。)*
- **方式 B（拖拉即上線）：Netlify Drop**
  - 打開 [app.netlify.com/drop](https://app.netlify.com/drop)，把 `expense-tracker` 資料夾拖進去即可拿到 `https://...` 網址。

### 加到 iPhone 主畫面 & 快速同步設定
1. 在 **iPhone Safari** 打開您的記帳本網址。
2. 點下方 **分享圖示** → **「加入主畫面」**，之後點桌面圖示就會以全螢幕 App 開啟。
3. 在 Mac 的「⚙️ 雲端設定」點 **「📋 複製設定碼」** → 回到 iPhone 開啟記帳本點「⚙️ 雲端設定」→ 點 **「📥 貼上設定碼填入」** → **「測試並儲存連線」**（免手打長網址！）。

> 💡 **Mac 也能變成獨立 App**：在 Mac Safari 打開同一個網址 → 上方選單「檔案」→「加入 Dock」，Mac 跟 iPhone 兩邊都像原生 App！

> 💡 若日後修改了 `Code.gs`，請在 Apps Script 點「部署 → 管理部署作業 → 編輯（鉛筆圖示）→ 版本選『建立新版本』→ 部署」，網址不會變動。
