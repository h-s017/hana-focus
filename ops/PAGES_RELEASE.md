# HANA FOCUS Pages 發布政策

正式分支為 `hana-focus-preview`。PR 使用完整的 OFFICE 整合工作流。正式分支更新後，Pages 工作流再次執行同一組驗證，使用該次執行的網站產物。手動備援須選擇正式分支並確認授權，驗證流程相同。正式部署在既有 `github-pages` 環境執行，部署前會重新核對正式分支 HEAD。

公開的 `version.json` 記載來源 SHA、驗證執行 ID 及產物時間。部署後比對正式網址回傳的 SHA 和執行 ID。Service Worker 快取依來源 SHA 更新。匿名瀏覽器驗收及截圖使用 GitHub Actions artifacts，發布摘要使用台北時間。公開專案的證據只收錄匿名畫面及合成資料。正式登入驗收需另有專用測試帳號。

## 敏感變更審核

PR #9 原始授權紀錄依原檔保存。持續發布自 PR #64 合併狀態建立審核基準。發行閘門僅允許目前清單中的一般網站呈現與驗證工具。資料、伺服器端程式、連線與權限模組、未知路徑等變更觸發獨立審核。HTML、CSS 及 CI 檔仍需在 PR 審查內容，特別是嵌入程式和新增權限。GitHub Pages 授權不涵蓋正式資料庫、Edge Functions、付款、外部通知、匿名公開私人資料或任何付費服務。

若正式分支已包含另行核准的敏感變更，維護者須核對核准範圍和確切 SHA，才可將 Repository Actions 變數 `HANA_PAGES_REVIEWED_BASELINE` 更新為獨立核准的提交。這需要 GitHub 管理權限及可稽核的獨立核准紀錄。此設定只更新網站發布閘門比較的基準。

## 授權回滾 PR

1. 取得對回滾版本和理由的明確授權。從最新正式分支建立乾淨的 `rollback/<name>` 分支。保留完整 Git 歷史。
2. 使用 `node scripts/prepare-pages-rollback.mjs <來源 Actions run ID> "<核准原因>"`。工具核對同儲存庫、正式分支、工作流來源、確切 SHA，以及部署和驗收成功的紀錄。回滾涵蓋一般網站呈現，並留下來源 SHA、執行 ID、理由和準備時間。
3. 審查 staged diff，提交後開 PR。完整 CI 通過及授權確認後合併。新的合併 SHA 會經過正式驗證和 Pages 發布，部署紀錄以新的執行 ID 保存。保留現行 CI 和正式資料庫。涉及 JS 整合、權限或後端變更的回滾需獨立審核。
