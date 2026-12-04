export const sampleCenters = {
 'corporate-strategy':{kind:'decision_review',facts:{
  market:'To B',customer:'合成旅宿客群',offer:'合成香氛體驗',channel:'企業團體方案',
  evidence:'合成客戶訪談 5 份',constraint:'限一名講師及 NT$20,000',
  options:'企業包班｜5｜4｜1\n常設櫃位｜3｜2｜4',
 }},
 'operations-management':{kind:'delivery_review',facts:{
  process:'合成專案交付',capacity:10,deadline:'2026-12-20',bottleneck:'包裝資源不足',
  work_items:'設計｜7｜2026-12-08\n包裝｜6｜2026-12-10\n檢查｜8｜2026-12-31',
 }},
 'people-management':{kind:'partner_review',facts:{
  partner:'合成包裝供應商',role:'包裝交付',deliverable:'60 份合成包材',
  criteria:'完整封裝\n抽樣驗收',responsibility:'供應商製作\nHANA 驗收',terms:'先確認樣品。交付變更需回報。',
 }},
 'research-development':{kind:'research_review',facts:{
  question:'核對 FDA 香氛化妝品公開頁面的資料日期',publisher:'FDA',
  source:'https://www.fda.gov/cosmetics/cosmetic-ingredients/fragrances-cosmetics',
  version:'02/28/2022',source_kind:'官方規定',limitation:'頁面為美國主管機關的公開說明。須另核對原始法條、適用地區與品類。',
 }},
 'financial-management':{kind:'cost_scenario',facts:{
  currency:'TWD',revenue:10000,variable_cost:4500,fixed_cost:2000,basis:'合成情境、金額為台幣',
  units:100,target_margin:40,contracted:12000,invoiced:10000,recognized:9000,received:6000,
 }},
 'business-systemization':{kind:'sop_review',facts:{
  process:'合成稿件驗收',trigger:'內部草稿提交',owner:'專案經理',
  steps:'收件\n核對證據\n交付審核',acceptance:'有來源\n紀錄決策',exception:'缺來源退回，補全後重試一次。',
 }},
};
