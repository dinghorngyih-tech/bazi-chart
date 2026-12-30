# AGENTS.md — 雲端代理協作與 Git 安全規則

## 1. Git 分支保護規則（強制）
- **禁止直接修改、提交（commit）或推送（push）到 `main` 分支。**
- 開始任何任務前，必須先從最新的 `main` 建立並切換到新分支（例如本次 `feat/init-static-site`，或依任務使用 `feat/<名稱>`、`fix/<名稱>`、`chore/<名稱>`）。
- 嚴禁執行 `git push --force`、`git reset --hard` 等具破壞性的 Git 指令（除非使用者明確要求）。

## 2. 靜態網頁架構與安全檢查清單（提交前必做）
- **純前端與 Local-First 原則**：採用純前端 HTML / CSS / JS，適合直接透過 GitHub Pages 部署；維持最小外部依賴，不引入不必要的外部套件或後端服務。
- **狀態儲存規範（若需儲存狀態）**：
  - 將讀寫邏輯獨立放在 `storage.js`。
  - 資料結構須包含 `schemaVersion`、`revision` 與 `updatedAt` 欄位。
  - 實作讀取時的安全驗證（型別／欄位／版本檢查）與損壞或版本不符時的降級處理。
- **前端安全防護**：
  - 避免使用未跳脫的 `innerHTML`、`outerHTML`、`document.write`、`eval()`（優先使用 `textContent` 與安全的 DOM API）。
  - 確認未意外包含任何機密資訊（API Key、Token、密碼、`.env`、憑證檔或個人隱私資料）。
- **品質檢查**：
  - 確認靜態網頁可正常開啟運作、無語法錯誤或明顯 Console Error。
  - 確認未修改或刪除與本次任務無關的檔案。

## 3. 回報格式與「OK／可以」放行暗號規則
- 完成開發與安全檢查後，**必須先停下來等待使用者審查**，並依以下格式輸出：
  1. **目前分支與修改摘要**（確認目前分支非 `main`，列出新增／變更檔案清單與功能摘要）
  2. **安全檢查結果**（逐項核對上述安全檢查清單，含 XSS／危險 API、機密資訊、`storage.js` 驗證）
  3. **完整 Diff**（本次所有變更的完整 `git diff` 內容）
- **只有在收到使用者明確回覆放行暗號「`OK`」或「`可以`」後，才能執行後續 Git 上線流程。**
- 收到「`OK`」或「`可以`」後，請直接接續執行以下完整流程，不再額外詢問：
  1. `git add`、`git commit` 與 `git push -u origin <當前新分支>`
  2. 透過 `gh pr create` 建立指向 `main` 的 Pull Request
  3. 透過 `gh pr merge --merge --delete-branch` 合併回 `main` 並刪除遠端功能分支
  4. 切回 `main` 並執行 `git pull origin main` 同步最新狀態，最後回報 PR 連結、Merge Commit 與正式版網站連結
- 若使用者提出修改意見，須先調整並重新輸出上述三項內容，再次等待「`OK`」或「`可以`」放行。
