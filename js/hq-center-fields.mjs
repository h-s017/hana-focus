// Shared contract for the authenticated composer and deterministic executors.
export const centerFields = {
 'corporate-strategy': {
  customer:'客群', offer:'價值主張', channel:'通路與市場定位', evidence:'決策證據與競爭現況', constraint:'資源限制',
  market:['市場分類','B2B','B2G','B2C','B2B2C'], option_a:'策略選項 A', option_b:'策略選項 B',
  fit_a:['A 適配分數','score'], feasibility_a:['A 可行分數','score'],
  fit_b:['B 適配分數','score'], feasibility_b:['B 可行分數','score'],
  revenue_model:'收入結構與經營目標', board_handoff_run_id:'原決策交接執行 ID', board_reference:'AI BOARD 回傳來源編號', board_result:'AI BOARD 實際回傳摘要',
 },
 'operations-management': {
  process:'營運流程／專案', capacity:['可用產能（小時）','number'], workload:['待交付工時','number'],
  deadline:['交付期限（台北）','date'], bottleneck:'瓶頸或風險', inventory:'庫存及採購摘要',
  scheduling:'已授權的預約、場地及日曆摘要',
  schedule_windows:'時段（每行：標籤 | 台北開始 YYYY-MM-DDTHH:mm | 台北結束）',
 },
 'people-management': {
  role:'合作角色', deliverable:'交付項目', criteria:'驗收標準', responsibility:'責任分工',
  conditions:'合作條件及限制', risk:'履約風險與追蹤方式',
 },
 'research-development': {
  question:'研究問題', source:'公開技術來源 HTTPS 網址', version:'來源頁面上的版本標示',
  limitation:'研究限制與適用情境', classification:['來源類別','官方規定','業界標準','研究結果','技術文件'],
  version_note:'配方或產品版本差異（選填）',
 },
 'financial-management': {
  currency:['幣別','TWD','USD','JPY','EUR'], revenue:['試算收入','amount'],
  variable_cost:['變動成本','amount'], fixed_cost:['固定成本','amount'],
  contracted:['已簽約金額','amount'], invoiced:['已開立發票金額','amount'],
  recognized:['已認列收入','amount'], received:['已實際收款金額','amount'],
  basis:'試算依據或資料期間',
 },
 'business-systemization': {
  process:'SOP 流程名稱', version:'SOP 版本', trigger:'觸發條件', owner:'負責角色', acceptance:'驗收條件',
  exception:'例外及重試條件', dependency:'前置任務', schedule:'既有排程識別與時段（每行一筆）', evidence:'本次驗收證據或 GitHub Run',
 },
};

export const optionalCenterFields = new Set([
 'board_handoff_run_id','board_reference','board_result','inventory','scheduling','schedule_windows','conditions','risk','version_note',
 'contracted','invoiced','recognized','received','basis','dependency','schedule','evidence',
]);
