// UT 기록 수집 — 기준선 ut-app/apps-script/Code.gs 에 A/B 탭 나누기만 더한 판 (2026-12-15 연구자 "시트 events_ab로 따로 탭 만들어서 진행하자").
// 기준선 웹앱 행(variant_id BASELINE)은 지금처럼 'events' 탭, A/B 런너 행(variant_id A·B)은 'events_ab' 탭 끝에 덧붙인다.
// 읽기용 키·읽기 기능 없음 (gates.md §11). 탭은 첫 기록이 들어올 때 자동으로 만들어진다.

const SHEET_FOR = { BASELINE: "events", A: "events_ab", B: "events_ab", C: "events_ab" };
const STUDY_ID = "STUDY-001";
const HEADERS = ["seq", "study_id", "participant_id", "session_id", "task_id", "experiment_id", "variant_id", "prototype_version",
  "event_name", "event_ts", "elapsed_ms", "screen_id", "target_id", "data_origin", "consent_state", "extra"];
const MAX_ROWS_PER_POST = 2000;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    const groups = {};
    (body.rows || []).slice(0, MAX_ROWS_PER_POST)
      .filter(r => r && r.study_id === STUDY_ID && r.consent_state === "granted" && /^P\d{2,3}$/.test(String(r.participant_id)))
      .forEach(r => {
        const name = SHEET_FOR[String(r.variant_id)] || "events";
        (groups[name] = groups[name] || []).push(HEADERS.map(h => h === "extra" ? JSON.stringify(r.extra || {}) : (r[h] === null || r[h] === undefined ? "" : String(r[h]))));
      });
    let n = 0;
    Object.keys(groups).forEach(name => { const rows = groups[name], sh = getSheet_(name); sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows); n += rows.length; });
    return json_({ ok: true, rows: n });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return json_({ ok: true, note: "UT collector is running (events + events_ab)" }); }   // 동작 확인용. 데이터는 돌려주지 않는다.

function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat("@");
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// 설치 직후 한 번 실행해도 됨: 두 탭과 헤더를 만든다 (편집기에서 setup 선택 → 실행)
function setup() { getSheet_("events"); getSheet_("events_ab"); }
