# HQ Skill 版本與封存清冊

正式來源：business-hq/skills/*/SKILL.md；生成套件由 scripts/build-business-skills.mjs 產出。禁止手改生成套件作為來源。舊版生成內容由 Git 歷史保存，不另維護第二份可執行版本。

| Skill | 現行版本 | 執行狀態 |
| --- | --- | --- |
| corporate-strategy | 1.1.0 | 規則式方案比較、90 日計畫、AI BOARD 人工交接與同一使用者回填 |
| operations-management | 1.0.0 | 工作量、期限與衝突檢查。HANA WORK 專案唯讀，日曆按帳號檢查原 OAuth 授權 |
| sales-marketing | 1.1.0 | 公開來源、交通部旅宿登記、CRM 去重、提案及私人 Social Editor 文稿驗收。搜尋及模型按正式設定顯示 |
| people-management | 1.0.0 | 合作夥伴、責任、履約檢查點與驗收草稿 |
| research-development | 1.1.0 | 查核授權公開頁面、發布者與指定版次文字，保留分類及限制 |
| financial-management | 1.1.0 | 成本、貢獻毛利、損益、報價及收款差額試算。四種金額各自保存 |
| business-systemization | 1.0.0 | SOP、步驟相依、驗收與人工例外交接草稿 |

執行能力由登入後的 `hq_catalog` 回報。以 `hq_run_detail` 核對已保存的 Skill 雜湊、工具紀錄與人工審核。整合驗收產物為 `hq-seven-center-integration.json` 和 `hq-real-browser.json`，正式部署須另依發布政策核准。

舊 Social Editor 六頁固定課綱及歷史素材保留為手動診斷／封存參考；本 PR 移除其每日定時觸發，合併後生效。正式每日內容以 HQ 排程及私人資料庫為準。不得將歷史文稿或舊狀態視為新產出。

## 原始文件與生成套件 SHA-256

| Skill | 版本 | SHA-256 |
| --- | --- | --- |
| corporate-strategy | 1.1.0 | `d2b3331f30e4f690faa24af5eaa2efbc04e22645e22042f99f24f8b6e60e3131` |
| operations-management | 1.0.0 | `b463bdbb91866dae24dda7e48811ccc01f81c33e2bad9b054eff696d8708e840` |
| sales-marketing | 1.1.0 | `7da117bcfa087336de51efba2b71ae733c617f3ab12cca4d5b23e625c79a7a1e` |
| people-management | 1.0.0 | `691ee548d3be0afa35bcf332425839d5615d47f3c0cb75ab00ea16d914e5c166` |
| research-development | 1.1.0 | `470b68d295cef5a2391b5a687a618e9ef5d210701d6f7b44cc16bc15330fa2d7` |
| financial-management | 1.1.0 | `9472e36945e00e200f45da9c063640d5540761d7767094ec1687341e2cc77c9b` |
| business-systemization | 1.0.0 | `605946a2b750bb63bca7a1d80751820b33d402d01b98a2e411013d4198f9496e` |

HANA ART DIRECTOR 與 HANA AI BOARD 保留既有插件或角色資源。此清冊僅判定七份 HQ 生成套件的執行器接通狀態。

## 封存流程

- `office-release-readiness.yml` 的 PR #9 單次檢查由持續發布閘門接替。原始授權及工作流歷史保留於 Git。
- `pwa-validate.yml` 的靜態檢查納入整合驗證。
- 六頁 Social Editor 歷史資料與診斷程式保留。手動診斷產物留在 Actions，取消來源檔 push 觸發及自動提交。既有 HQ 每日 08:00、20:00 排程配置未增加。
- PR #56 與 #58 的交通部旅宿來源讀取併入按需公開研究。私人文稿驗收沿用正式 Social Editor 的資料來源及 owner 隔離。PR #59 的財務分類、#61 的日曆唯讀界線及 #62 的人工交接沿用現在的 API 與權限。五個歷史分支、舊資料表設計、背景工作者及排程仍可從 Git 歷史查閱。
