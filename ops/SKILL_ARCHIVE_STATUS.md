# HQ Skill 版本與封存清冊

正式來源：business-hq/skills/*/SKILL.md；生成套件由 scripts/build-business-skills.mjs 產出。禁止手改生成套件作為來源。舊版生成內容由 Git 歷史保存，不另維護第二份可執行版本。

| Skill | 現行版本 | 執行狀態 |
| --- | --- | --- |
| corporate-strategy | 1.1.0 | 保留資源，未接通獨立 HQ 執行器 |
| operations-management | 1.0.0 | 保留資源，未接通 |
| sales-marketing | 1.1.0 | 已接通 HQ 執行器 |
| people-management | 1.0.0 | 保留資源，未接通 |
| research-development | 1.1.0 | 保留資源，未接通 |
| financial-management | 1.1.0 | 保留資源，未接通 |
| business-systemization | 1.0.0 | 保留資源，未接通 |

未接通不代表無用途：現行 registry/catalogue 及測試依賴七份資源，不刪除、不虛報獨立執行。另有排程角色與私人插件，不在此 registry 的可用性判定範圍。

舊 Social Editor 六頁固定課綱及歷史素材保留為手動診斷／封存參考；本 PR 移除其每日定時觸發，合併後生效。正式每日內容以 HQ 排程及私人資料庫為準。不得將歷史文稿或舊狀態視為新產出。
