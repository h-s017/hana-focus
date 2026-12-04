export const relationshipStatuses = ['待整理','待分析','待驗證','優先發展','商機驗證','合作洽談','正式合作','持續合作','一般聯絡','暫停投入','合作結束','封存'];
export const relationshipRoles = ['潛在企業客戶','既有客戶','品牌合作夥伴','原料供應商','代工合作夥伴','通路合作夥伴','技術合作夥伴','設計合作夥伴','顧問','商務媒合者','轉介紹窗口','投資或融資相關窗口','政府及公共機構窗口','外包人才','產業人脈','媒體及曝光合作','一般聯絡人','尚未分類'];
export const interactionKinds = ['初次認識','聯絡紀錄','LINE 對話','名片','會議準備','會議紀錄','商務提案','報價','合作承諾','引薦','訂單','合作結果','後續追蹤','公開資料'];
export const commitmentKinds = ['口頭合作構想','明確合作承諾','已簽訂合作','已交付成果','已產生訂單','已確認營收'];
export const commitmentStatuses = ['尚未確認','已確認','執行中','已完成','已延期','已取消','尚待驗收'];
export const contactFields = {alias:'對外使用名稱',industry:'產業',expertise:'專業領域',origin:'關係來源',website:'公開網站',authorized_contact:'經授權聯絡方式',verification:'待驗證事項'};
export const organizationFields = {brand:'品牌',industry:'產業',website:'官方網站',services:'主要服務',business_model:'公開商業模式',needs:'合作需求',outcomes:'既有合作成果',source:'資料來源',verified_on:'查證日期'};
export const centerLabels = {production:'產｜生產',sales:'銷｜銷售',people:'人｜人才與關係',research:'發｜研發',finance:'財｜財務',information:'資｜資訊'};
export const reportSections = {
  summary:'人物及企業摘要', origin:'關係來源', business_model:'已知商業模式與背景能力',
  purpose:'明確表達的合作目的', resources:'已驗證及待驗證資源', strategy_fit:'戰略契合度',
  opportunity:'具體合作機會', exchange:'雙方價值交換', risk:'合作條件與利益衝突',
  confirmed:'使用者確認事項與原文事實', inference:'合理推論', unknowns:'待查證事項與矛盾',
  suggested_status:'建議關係狀態', next_step:'最小驗證步驟與停止條件', investment_limit:'建議投入上限',
  draft:'對外回覆草稿', followup:'建議追蹤日期', changes:'歷史分析變化',
  disclosure:'資訊揭露範圍',
};
export const meetingSections = {background:'人物及企業背景',history:'歷次接觸重點與未完成事項',
  terms:'尚未確認的合作條件',objectives:'建議會議目標',questions:'建議提問',
  disclosure:'可公開及應保留的 HANA 資訊',acceptance:'建議驗收成果'};
export const meetingAfterSections = {objectives_progress:'原定會議目標比對',decisions:'會議決議',
  commitments:'承諾草稿與驗收條件',tasks:'待辦建議'};
export const dimensions = {strategy: ['HANA 戰略契合度',25], evidence:['商業資源可驗證程度',20],
  outcomes:['預期商務成果',20], reciprocity:['雙方互惠程度',15], efficiency:['投入效率',10], execution:['執行可行性',10]};
export const evidenceLabels = {E1:'使用者確認',E2:'原始資料記載',E3:'經查證的公開資訊',E4:'對方自行陳述',E5:'合理推論',E6:'待查證'};
