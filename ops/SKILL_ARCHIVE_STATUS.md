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

## 七大中心執行候選

六個新增中心提供規則式執行器，研發另依公開網域設定核對版本來源，營運沿用授權的 Focus 快照。業務中心保留公開資料與 CRM 審核。能力、獨立授權與歷史流程處置見 [七大中心清冊](../business-hq/CENTER_RELEASE.md)。上方七份 Skill 版本和來源雜湊沿用同一生成套件，正式接通以實際發布及各中心的驗收紀錄認定。
