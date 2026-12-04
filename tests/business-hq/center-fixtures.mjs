export const centerCases = {
 'corporate-strategy': {
  kind:'decision_review',
  facts:{customer:'合成旅宿客群',offer:'香氛體驗',channel:'試點直營',evidence:'合成訪談摘要',constraint:'測試容量有限',
   market:'B2B2C',option_a:'先做試點',option_b:'直接擴大',fit_a:5,feasibility_a:4,fit_b:4,feasibility_b:1,revenue_model:'合成服務費目標'},
 },
 'operations-management': {
  kind:'delivery_review',
  facts:{process:'合成場地排程',capacity:12,workload:20,deadline:'2090-12-10',bottleneck:'場地時段不足',schedule_windows:'課程 | 2090-12-09T09:00 | 2090-12-09T11:00\n交付 | 2090-12-09T10:00 | 2090-12-09T11:30'},
 },
 'people-management': {
  kind:'partner_review',
  facts:{role:'合成供應商',deliverable:'樣品兩件',criteria:'兩件皆通過外觀驗收',responsibility:'由合作方交樣，HANA 審核'},
 },
 'research-development': {
  kind:'research_review',
  facts:{question:'核對技術版本原始來源',source:'https://www.firefox.com/en-US/firefox/128.0/releasenotes/',
   version:'128.0',limitation:'只證明發布說明包含版本標示',classification:'技術文件'},
 },
 'financial-management': {
  kind:'cost_scenario',
  facts:{currency:'TWD',revenue:10000,variable_cost:4000,fixed_cost:2400,contracted:15000,invoiced:12000,recognized:10000,received:8000,
   basis:'純合成試算，單一期間'},
 },
 'business-systemization': {
  kind:'sop_review',
  facts:{process:'合成發布備援',version:'1.0.0',trigger:'部署失敗',owner:'值班發布者',acceptance:'版本 SHA 相符',
   exception:'超過重試次數時交 HANA',dependency:'前置 CI 通過',schedule:'統一排程 08:00\n統一排程 08:00\n統一排程 20:00',evidence:'合成 Run 引用'},
 },
};
