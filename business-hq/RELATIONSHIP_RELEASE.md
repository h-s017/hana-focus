# HANA FOCUS 人物情報 V1.0

人物情報位於既有 HANA FOCUS 首頁與 Business HQ 的「人才與合作」中心。使用 HANA WORK 登入及原有 Supabase 專案，沿用 `hana-automation`、HQ 模型提供者、Focus 專案與任務、商機和事件紀錄。

## 入口與資料流程

- 入口為 `/#relationship-intelligence`，`/workspace.html#relationship-intelligence` 同樣可用。網站部署來源是 GitHub Pages 的 `hana-focus-preview`。
- 可先保存文字及最多八個附件，每件 4 MiB。逐件上傳保留原始內容，失敗後可以重試或補齊。支援 UTF-8 TXT、JPG、PNG、WebP、PDF 與 DOCX。舊版 DOC 可保存及下載，分析需先轉成 DOCX 或 PDF。
- 主檔以人工選擇資料歸屬，提示同名及允許人工合併。人物與企業可多對多任職。合併保留來源主檔的封存及操作紀錄，保留主檔使用自己的欄位和合併後的角色。
- 首次分析前在登入後的人物情報介面輸入核定戰略。可從已核准的企業策略執行紀錄帶入摘要。每個分析保存使用的戰略版本、模型名稱、規則版本、完成時間、證據與人工覆核。報告保留歷史版本，人工確認的事實可提供給下一次分析。
- 文字與 DOCX 在服務端擷取後遮蔽常見聯絡和識別資訊。圖片與 PDF 的原檔辨識需逐次核准，轉錄後再遮蔽。原件及報告只在私人工作區查閱，附件連結有效期 60 秒。公開網址查證沿用 HQ 允許清單，填寫企業名稱以核對來源。一般網址也可作為人工提供的文字來源。
- 機會評分針對具體合作機會。可在報告中調整權重試算。無足夠證據的有權重維度會使總分顯示尚無法評估。人工覆核的決策及修正另存於報告版本。
- 待辦需選取現有 HANA WORK 專案並由本人確認。銷售商機要求公開企業名稱與 HTTPS 官網，復用既有網域去重及商機表。生產及其餘中心以既有 Focus 任務和事件交接可分享摘要。資料來源與分析留在人中心。
- 過了台北時間保存期限後，來源文字、附件和分析暫停存取，可延長期限或永久刪除。刪除原始紀錄先透過 Storage API 刪除附件，再清除來源、私人報告、承諾及其存取紀錄。已由其他中心保存的獨立任務與商機由該中心處理。

## API 與 Migration

- 所有使用者操作經 `POST /functions/v1/hana-automation`。JSON 操作用 `ri_*`，附件接收同一路徑的 `multipart/form-data`。
- 主要操作為 `ri_list`、`ri_save`、`ri_detail`、`ri_confirm`、`ri_run`、`ri_attachment`、`ri_review`、`ri_commitment`、`ri_handoff`、`ri_strategy`、`ri_brief`。其他主檔操作、關聯、歷史、封存、合併及刪除與同一 Auth 閘門整合。
- Migration 為 `supabase/migrations/20261204205447_relationship_intelligence.sql`。建立人、企業、任職、來源、附件、分析任務、報告、覆核、承諾、戰略、交接及稽核。新增專用私人 bucket，撤銷客戶端直接資料表及 RPC 存取，並以 restrictive Storage policies 封閉匿名和已登入客戶端的直接讀寫。
- 晨晚時段或週五回顧可從已存在的 HQ 統一排程呼叫 `POST /functions/v1/hana-automation/relationship-brief`，週報加查詢參數 `period=weekly`。此入口以獨立伺服器憑證驗證，回傳變更統計與到期項目 ID。台北時間 08:00 和 20:00 時段各開放一小時，週報另要求週五。正式排程必須由已有排程的管理者接上此入口。

## 驗收及正式發布條件

- 隔離驗證使用全新合成資料、真實 PostgreSQL、Supabase GoTrue、PostgREST、Storage API 及 Chromium。關係分析、OCR 和惡意指令測試使用可控模型回應驗證結構及安全契約。
- 確認正式 Migration、Edge Function、GitHub Pages 敏感變更與模型使用權限。切換環境前驗證 Supabase 目標 ref `ihmvziqisputjnjkuhvm`，並建立受保護的資料庫快照及必要的私人檔案備份。正式 Migration 歷史與本機提交檔名有既存差異，只審核並套用本次 Migration。
- 模型使用既有 `OPENAI_API_KEY` 與 `HANA_HQ_ANALYSIS_MODEL`，新增服務端開關 `HANA_HQ_RELATIONSHIP_AI_ENABLED`。需確認已授權的資料範圍、費用及測試帳號。沿用 `HANA_HQ_SOURCE_HOSTS` 的公開來源設定。
- 排程接通時透過既有安全設定提供 `HANA_HQ_RELATIONSHIP_BRIEF_OWNER_ID` 與至少 32 字元的 `HANA_HQ_RELATIONSHIP_BRIEF_TOKEN`，排程帶入 `x-hana-relationship-brief`。所有憑證只放使用服務的安全設定。
- 依 [既有 Pages 發布政策](../ops/PAGES_RELEASE.md) 核對敏感變更及正式提交。Pages 上線後比對 `version.json`，並用已授權的專用帳號抽驗登入、多附件、真實模型報告、人工交接、手機與晨間簡報。
- 回復先關閉人物情報 AI、撤下人物情報簡報呼叫段並回復前一版 Edge Function。已核准的 Pages 回滾 PR 依原流程發布，保留新增表及私人附件。如需移除 Migration，先取得資料清理核准並驗證備份，再移除 RPC、Storage 限制及空 bucket 和資料表。已同步至 Focus 或銷售的獨立紀錄須各自審查。

## 目前限制

- 首頁索引最多讀取 501 筆人物、企業和來源，介面可在載入範圍內查找。索引匯出同樣受此範圍限制。來源詳情可獨立匯出。
- 圖片及 PDF 的原檔辨識需授權給模型，逐頁可用性仍需以正式模型驗收。Chrome 行動裝置模式能測試多檔選擇，正式實機驗收另外執行。
- 權重試算存在目前頁面，未變更原始報告。保存期限到期後停止讀取來源，永久刪除需人工操作。
