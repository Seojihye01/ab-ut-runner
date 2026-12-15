// A/B 런너 설정 — STUDY-001 / EXP-001 (ut-plan-ab.md, deployment-and-consent-ab.md)
// 전송 주소는 기준선과 같은 Apps Script 웹 앱. Code.gs 를 apps-script/Code.gs 로 바꿔 새 버전 배포하면
// A/B 기록(variant_id A·B)은 같은 스프레드시트의 'events_ab' 탭으로 들어간다(SETUP.md).
window.UT_CONFIG = {
  STUDY_ID: "STUDY-001",
  EXPERIMENT_ID: "EXP-001",
  PROTOTYPE_VERSION: "ab-ut-runner-1.5 (2026-12-15: 1.4 + A 탭 이동 중 지나간 섹션 제외)",
  SHEET_ENDPOINT: "https://script.google.com/macros/s/AKfycbzXdbCxjBCED0lbvwrtqDTzKWo8ATx_WPIdjygoWolOoCNuNnycWEZMOGlFJXjqc1Vj6w/exec",
  INTRO_TEXT: "사용성 테스트입니다. 화면 이동과 응답은 가명으로 기록되어 결과 분석에만 쓰입니다.",
};
