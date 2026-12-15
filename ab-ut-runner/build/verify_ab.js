// A/B 런너 점검 — node ab-ut-runner/build/verify_ab.js  (실패 0 이면 exit 0)
// 1) 성공 경로·판정이 ut-plan-ab.md §4 대로인지  2) 시안 차이가 실험당 하나뿐인지(§9: 문구·정보·흐름 동일)
// 3) 기록 형식이 ut-event-schema 와 맞는지  4) 질문·지시문이 p3-ab-design.md §3 목록과 맞는지  5) 파일·화면 이미지
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), PROJ = path.join(ROOT, "..");
const L = require(path.join(ROOT, "logic.js")), Q = require(path.join(ROOT, "questions.js"));
const schema = JSON.parse(fs.readFileSync(path.join(PROJ, ".ai-ux/data/schemas/ut-event-schema.json"), "utf8"));
let fail = 0, pass = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("  ✗ " + msg); } };
const sec = t => console.log("■ " + t);
const rec = () => { const ev = []; return { ev, emit: (n, f) => ev.push({ event_name: n, ...f }) }; };

sec("배정");
ok(L.assign("P01").group === "A" && L.assign("P02").group === "B" && L.assign("P03").group === "A" && L.assign("P10").group === "B", "P 번호 홀수 A · 짝수 B");
ok(L.assign("P02", "A").group === "A" && L.assign("P02", "A").source === "url", "?g= 로 지정 가능(파일럿)");

sec("T1-A 앵커 스크롤: 7개 정보가 화면 높이 5% 이상 보이면 성공, 도달 방법 기록");
{ const r = rec(), run = new L.T1Run("A", r.emit); run.start(0);
  run.sectionVisible(0, 0.04, 10); ok(!run.seen["SEC-01"], "4% 노출은 확인 아님");
  run.sectionVisible(0, 0.05, 20); ok(run.seen["SEC-01"] === "scroll", "5% 노출 = 스크롤로 확인");
  run.tabTap(3, 100); ok(!run.seen["SEC-04"], "A: 탭만으로는 확인 아님(노출 판정)");
  run.scroll(500); run.sectionVisible(1, 0.3, 200); run.sectionVisible(2, 0.3, 300); run.sectionVisible(3, 0.6, 400);
  ok(!run.seen["SEC-02"] && !run.seen["SEC-03"] && run.seen["SEC-04"] === "tab", "탭 이동 중 지나간 섹션은 안 셈, 누른 섹션은 tab");
  ok(run.c.anchor_scroll_px === 500 && run.c.scroll_px === 0, "탭으로 생긴 자동 스크롤은 anchor_scroll_px 로 따로");
  ok(run.tabSettled() === 3, "이동 멈춤"); run.sectionVisible(4, 0.1, 900, "after_tab"); ok(run.seen["SEC-05"] === "after_tab", "멈춘 뒤 화면에 보이는 섹션 after_tab");
  run.tabTap(6, 1000); [1, 2, 3, 4, 5].forEach((i, k) => run.sectionVisible(i, 0.5, 1100 + k)); run.tabSettled(); ok(!run.seen["SEC-02"] && !run.done, "끝 탭 한 번으로는 성공 안 됨(지나간 섹션 제외)");
  [1, 2, 5].forEach((i, k) => run.sectionVisible(i, 0.2, 5000 + k)); ok(!run.done, "6개면 아직");
  run.sectionVisible(6, 0.06, 6000);
  ok(run.done && run.done.result === "task_success" && run.done.success_rule === "all_sections_visible_5pct", "7개 → 성공");
  const s = r.ev.find(e => e.event_name === "task_success"); ok(s && /SEC-04:tab/.test(s.extra.seen_methods) && /SEC-05:after_tab/.test(s.extra.seen_methods) && /SEC-01:scroll/.test(s.extra.seen_methods), "성공 기록에 섹션별 도달 방법"); }

sec("T1-B 탭 내용 전환: 7개 탭을 누르면 성공, 첫 탭은 누르지 않아도 셈");
{ const r = rec(), run = new L.T1Run("B", r.emit); run.start(0);
  ok(run.seen["SEC-01"] === "default", "알립니다 기본 확인");
  run.sectionVisible(2, 1, 10); ok(!run.seen["SEC-03"], "B: 노출로는 셈 안 함");
  [1, 2, 3, 4, 5].forEach((i, k) => run.tabTap(i, 100 + k)); ok(!run.done, "6개면 아직");
  run.tabTap(1, 200); ok(run.c.revisit_taps === 1, "다시 누름 기록");
  run.tabTap(6, 300); ok(run.done && run.done.success_rule === "all_tabs_tapped", "7개 → 성공"); }
{ const r = rec(), run = new L.T1Run("A", r.emit); run.start(0); run.timeout(600000); ok(run.done.result === "task_fail" && run.done.reason === "timeout", "T1 시간 초과 = 실패"); }

function t2Path(v, changeVia) {
  const r = rec(), run = new L.T2Run(v, r.emit); run.start(0);
  ok(run.book(10) === "SCR-21", v + ": 예매하기 → 날짜");
  ok(run.pickDate(20) === "SCR-22", v + ": 20일 → 회차");
  ok(run.pickTime("14:00", 30, "screen") === "SEAT", v + ": 14시 → 좌석 배치도");
  ok(run.next(35) === null, v + ": 좌석 없이 다음단계 막힘");
  run.seatTap("2층-2-18", false, 40); ok(run.sel.seat === "2층-2-18", v + ": 2층 2열 18번 선택");
  ok(run.next(50) === "SCR-28" && run.discountAt === 50, v + ": 할인/쿠폰 도달 시각 기록");
  return { r, run };
}
sec("T2-A 바텀시트: 요약 바 회차 → 시트 → 19:00 '이 회차로 변경' = 성공");
{ const { r, run } = t2Path("A");
  const b = run.barTap("time", 1000); ok(b.type === "sheet" && b.item === "time" && run.screen === "SCR-28", "A: 화면 그대로 시트 열림");
  run.pickTime("19:00", 3000, "sheet");
  ok(run.done && run.done.result === "task_success" && run.done.change_path_ms === 2950 && run.done.via === "sheet", "A: 성공, change_path_ms");
  const s = r.ev.find(e => e.event_name === "task_success"); ok(s.extra.change_path_back === 0 && s.extra.bar_taps === 1 && s.extra.sheet_opens === 1, "A: 뒤로 0, 요약 바 1, 시트 1 기록"); }
sec("T2-B 단계 이동: 요약 바 회차 → 회차 화면 → 19:00 = 성공");
{ const { r, run } = t2Path("B");
  const b = run.barTap("time", 1000); ok(b.type === "go" && b.to === "SCR-22" && run.screen === "SCR-22", "B: 회차 단계로 이동");
  run.pickTime("19:00", 2500, "screen"); ok(run.done && run.done.change_path_ms === 2450 && run.done.via === "screen", "B: 성공");
  ok(r.ev.find(e => e.event_name === "task_success").extra.change_path_moves === 1, "B: 화면 이동 1 기록"); }
sec("T2 공통: 뒤로가기로 바꿔도 성공(두 시안 같음), 할인 전 19시는 성공 아님, 좌석 초기화");
for (const v of ["A", "B"]) {
  const { r, run } = t2Path(v);
  run.back(1000); run.back(1100); ok(run.screen === "SCR-22" && run.c.change_path_back === 2, v + ": 뒤로 2번 → 회차, change_path_back 2");
  run.pickTime("19:00", 1500, "screen"); ok(run.done && run.done.result === "task_success", v + ": 뒤로 경로도 성공");
  ok(r.ev.filter(e => e.event_name === "change_path_back").length === 2, v + ": change_path_back 이벤트");
}
{ const r = rec(), run = new L.T2Run("A", r.emit); run.start(0); run.book(1); run.pickDate(2); run.pickTime("14:00", 3, "screen"); run.back(4);
  ok(run.pickTime("19:00", 5, "screen") === "SEAT" && !run.done, "할인/쿠폰 전 19시 선택은 성공 아님"); run.seatTap("2층-2-18", false, 6); run.back(7);
  run.pickTime("14:00", 8, "screen"); ok(run.sel.seat === null, "회차를 바꾸면 좌석 초기화"); }
{ const r = rec(), run = new L.T2Run("B", r.emit); run.start(0);
  ok(run.barTap("time", 1).type === "none" && run.barTap("seat", 2).type === "none", "선택 전 항목은 반응 없음(두 시안 같음)");
  run.seatTap("1층-1-1", true, 3); ok(run.sel.seat === null && run.c.booked_taps === 1, "판매 완료 좌석은 선택 안 됨");
  run.timeout(600000); ok(run.done.result === "task_fail" && run.done.reached_discount === false, "T2 시간 초과 = 실패"); }

sec("T2 공통: 19:00 을 미리 골라 할인/쿠폰에 오면 바로 실패(두 시안 같음)");
for (const v of ["A", "B"]) { const r = rec(), run = new L.T2Run(v, r.emit); run.start(0); run.book(1); run.pickDate(2); run.pickTime("19:00", 3, "screen"); run.seatTap("2층-2-18", false, 4); run.next(5);
  ok(run.done && run.done.result === "task_fail" && run.done.reason === "not_1400_at_discount" && run.discountAt === null, v + ": 실패, 이유 not_1400_at_discount"); }
sec("새로고침 이어하기: 상태 복원, 끊긴 시간은 수행 시간에서 뺌");
{ const r = rec(), run = new L.T1Run("B", r.emit); run.start(1000); run.tabTap(1, 3000); run.tabTap(2, 4000);
  const snap = JSON.parse(JSON.stringify(run.snapshot(5000)));
  const r2 = rec(), run2 = new L.T1Run("B", r2.emit); run2.restore({ ...snap, gap_ms: 60000 }, 90000);
  ok(Object.keys(run2.seen).length === 3 && run2.c.tab_taps === 2, "T1: 확인한 탭·집계 이어짐");
  ok(r2.ev[0].extra.resumed === true && r2.ev[0].extra.gap_ms === 60000 && r2.ev[0].elapsed_ms === 4000, "T1: 이어하기 기록(gap_ms, 경과 4초)");
  [3, 4, 5, 6].forEach((i, k) => run2.tabTap(i, 91000 + k * 1000));
  ok(run2.done && run2.done.result === "task_success" && r2.ev.at(-1).elapsed_ms === 8000, "T1: 성공 시간 = 끊기기 전 4초 + 이어서 4초 (끊긴 60초 제외)"); }
for (const v of ["A", "B"]) { const { run } = t2Path(v); const snap = JSON.parse(JSON.stringify(run.snapshot(1000)));
  const r2 = rec(), run2 = new L.T2Run(v, r2.emit); const scr = run2.restore({ ...snap, gap_ms: 5000 }, 50000);
  ok(scr === "SCR-28" && run2.sel.seat === "2층-2-18" && run2.sel.time === "14:00", v + ": T2 화면·선택값 이어짐");
  run2.pickTime("19:00", 50500, "screen"); ok(run2.done && run2.done.result === "task_success" && run2.done.change_path_ms === 1450, v + ": T2 할인 도착 시점 이어져 change_path_ms 정확(끊긴 시간 제외)"); }
sec("시안 차이 하나뿐(§9): 같은 행동이면 판정·기록이 시안 말고는 같다");
{ // 요약 바를 쓰지 않는 같은 행동 열 → 두 시안 기록이 variant 표시 말고 동일해야 함
  const act = run => { run.start(0); run.book(10); run.pickDate(20); run.pickTime("14:00", 30, "screen"); run.zoom(2.4, 35); run.seatTap("2층-2-18", false, 40); run.next(50); run.back(60); run.back(70); run.pickTime("19:00", 80, "screen"); };
  const ra = rec(), rb = rec(); act(new L.T2Run("A", ra.emit)); act(new L.T2Run("B", rb.emit));
  const strip = ev => JSON.stringify(ev).replace(/IMP-T2-[AB]/g, "IMP-T2-x");
  ok(strip(ra.ev) === strip(rb.ev), "T2: 요약 바 밖 행동은 두 시안 기록 동일");
  const t1 = run => { run.start(0); run.tapEmpty(10, 10, 5, "summary"); run.scroll(300); run.timeout(600000); };
  const a1 = rec(), b1 = rec(); const A1 = new L.T1Run("A", a1.emit), B1 = new L.T1Run("B", b1.emit); t1(A1); t1(B1);
  ok(A1.c.unsupported_taps === B1.c.unsupported_taps && A1.c.scroll_px === B1.c.scroll_px, "T1: 탭 밖 행동 집계 같음");
  // 소스에서 variant 분기 위치: logic.js 의 this.v 사용 지점이 탭·요약 바 함수 안에만 있어야 함
  const src = fs.readFileSync(path.join(ROOT, "logic.js"), "utf8");
  const fns = []; src.split("\n").forEach((line, i) => { if (/this\.v\s*===/.test(line)) fns.push(i); });
  const owner = i => { for (let k = i; k >= 0; k--) { const m = src.split("\n")[k].match(/^\s{4}(\w+)\(/); if (m) return m[1]; } return "?"; };
  const owners = [...new Set(fns.map(owner))];
  ok(owners.every(o => ["start", "tabTap", "sectionVisible", "markSeen", "barTap", "finish", "restore", "tabSettled"].includes(o)), "logic.js 시안 분기는 탭·노출·요약 바에만: " + owners.join(","));
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const appBranches = (app.match(/v === "[AB]"/g) || []).length;
  ok(appBranches <= 7, "app.js 시안 분기 수 제한(탭 구성·탭 동작·요약 바 표시·" + appBranches + "곳)");
  ok(/v === "A" \? "변경" : "›"/.test(app), "요약 바 위치·문구 같고 표시만 '변경' / '›'");
  ok(!/v === "[AB]"[^\n]*(SCR-21|SCR-22|SCR-25|SCR-28|legend|seatBlock|GRADES|REMAIN)/.test(app), "화면·범례·좌석 데이터는 시안과 무관");
}

sec("좌석 데이터 (임의 값, 연구자 허락 2026-12-15) · SCR-22 일치");
ok(L.REMAIN["14:00"].grades.VIP === 27 && L.REMAIN["14:00"].grades.R === 97 && L.REMAIN["19:00"].grades.VIP === 57 && L.REMAIN["19:00"].grades.R === 101, "회차별 VIP·R 잔여석 = SCR-22");
ok(L.FLOORS[1].grade(2) === "R" && !L.booked(1, 2, 18, "14:00") && !L.booked(1, 2, 18, "19:00"), "2층 2열 18번 = R석, 예매 가능");
ok(Object.keys(L.GRADES).length === 5 && L.GRADES.R.price === "180,000원", "등급 5개·가격 SCR-09");

sec("기록 형식 (ut-event-schema)");
{ const names = schema.properties.event_name.enum, used = new Set();
  const runs = [new L.T1Run("A", (n) => used.add(n)), new L.T1Run("B", (n) => used.add(n)), new L.T2Run("A", (n) => used.add(n)), new L.T2Run("B", (n) => used.add(n))];
  runs[0].start(0); runs[0].tabTap(1, 1); runs[0].tapEmpty(1, 1, 2, "x"); runs[0].timeout(9);
  const { run } = t2Path("A"); run.back(60); run.barTap("time", 61); run.closeSheet(62, "x"); run.zoom(2, 63);
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8"); (app.match(/log\([^,]+,\s*"(\w+)"/g) || []).forEach(m => used.add(m.match(/,\s*"(\w+)"/)[1]));
  const logicSrc = fs.readFileSync(path.join(ROOT, "logic.js"), "utf8"); (logicSrc.match(/emit\("(\w+)"/g) || []).forEach(m => used.add(m.match(/"(\w+)"/)[1]));
  ok([...used].every(n => names.includes(n)), "모든 event_name 이 스키마 enum 안: " + [...used].filter(n => !names.includes(n)).join(","));
  ok(schema.properties.variant_id.enum.includes("A") && schema.properties.variant_id.enum.includes("B"), "variant_id A·B 허용");
  ok(/EXP-001-T1/.test(app) && /EXP-001-T2/.test(app), "과업별 experiment_id EXP-001-T1 / T2");
  const gs = fs.readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8");
  ok(/A: "events_ab"/.test(gs) && /BASELINE: "events"/.test(gs), "Apps Script: A·B → events_ab, 기준선 → events");
  const cols = gs.match(/HEADERS = \[([\s\S]*?)\]/)[1].match(/"(\w+)"/g).map(s => s.slice(1, -1));
  ok(cols.every(c => new RegExp(c).test(app)), "Apps Script 헤더 16열 = 런너 기록 열"); ok(cols.length === 16, "16열"); }

sec("질문·지시문 (p3-ab-design.md §3)");
{ const ids = k => Q.BLOCKS[k].items.map(i => i.id).join(",");
  ok(ids("PRE") === "PRE-1" && ids("END") === "Q-01", "PRE-1 · Q-01 유지");
  ok(ids("TASK-001") === "Q1-4b,Q1-5b,Q1-11b,Q1-13b,Q1-10,Q1-14", "탐색 질문 6개: " + ids("TASK-001"));
  ok(ids("TASK-002") === "Q2-1,Q2-3,Q2-4,Q2-5,Q2-6,Q2-14,Q2-15,Q2-16,Q2-7,Q2-8,Q2-9,Q2-10,Q2-11,Q2-12,Q2-13", "예매 질문 15개: " + ids("TASK-002"));
  const all = JSON.stringify(Q.BLOCKS); ok(!/필터/.test(all) && !/필터/.test(JSON.stringify(Q.BRIEFS)), "필터 관련 문항·과업 없음(제외 결정)");
  ok(Q.BRIEFS["TASK-001"].steps.length === 1 && Q.BRIEFS["TASK-001"].steps[0] === "공연 관련한 각 정보들을 전부 확인해 주세요.", "과업 1 단일 지시");
  ok(Q.BRIEFS["TASK-002"].steps.length === 4 && /19:00 회차로 변경/.test(Q.BRIEFS["TASK-002"].steps[3]), "과업 2-1~2-4, 2-5 없음");
  const design = fs.readFileSync(path.join(PROJ, ".ai-ux/output/lite/p3-ab-design.md"), "utf8");
  const baseQ = require(path.join(PROJ, "ut-app/questions.js")).BLOCKS, baseText = id => Object.values(baseQ).flatMap(b => b.items).find(i => i.id === id);
  ok(["PRE-1", "Q-01"].every(id => { const a = Object.values(Q.BLOCKS).flatMap(b => b.items).find(i => i.id === id), b = baseText(id); return b && a.text === b.text && JSON.stringify(a.options) === JSON.stringify(b.options); }), "PRE-1·Q-01 문구·보기 = 기준선");
  const texts = Object.values(Q.BLOCKS).filter(b => b.task_id.startsWith("TASK")).flatMap(b => b.items.map(i => i.text));
  const missing = texts.filter(t => !design.includes(t.slice(0, 18)));
  ok(missing.length === 0, "질문 문구가 p3-ab-design.md 에 있음 — 없는 것: " + missing.map(t => t.slice(0, 20)).join(" / ")); }

sec("파일·이미지");
["index.html", "config.js", "logic.js", "questions.js", "sender.js", "seatmap.js", "app.js", "style.css", "apps-script/Code.gs"].forEach(f => ok(fs.existsSync(path.join(ROOT, f)), f));
const imgs = new Set(["SCR-09", "SCR-20", "SCR-21", "SCR-22", "SCR-25", "SCR-28", ...L.SECTIONS.map(s => s.img)]);
imgs.forEach(i => ok(fs.existsSync(path.join(ROOT, "assets/screens", i + ".jpg")), "이미지 " + i));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"); ok(!/https?:\/\//.test(html.replace(/<meta[^>]*>/g, "")), "외부 스크립트·폰트 없음");
{ const a = fs.readFileSync(path.join(ROOT, "app.js"), "utf8"); ok(a.split("\n").some(l => /^[^/]*ph\.append\(hud\)/.test(l)), "과업 화면에 남은 시간·과업 안내 표시"); }
{ const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""); const bad = css.split("\n").map(s => s.trim()).filter(s => s && !s.endsWith("}"));
  ok(bad.length === 0, "style.css 규칙이 모두 한 줄로 닫힘(깨진 규칙 없음): " + bad.join(" / ")); }
["app.js", "seatmap.js", "config.js", "sender.js", "logic.js", "questions.js"].forEach(f => { let e = null; try { new Function(fs.readFileSync(path.join(ROOT, f), "utf8")); } catch (x) { e = x.message; } ok(!e, f + " 문법 오류 없음 " + (e || "")); });
const cfg = fs.readFileSync(path.join(ROOT, "config.js"), "utf8"); ok(/EXP-001/.test(cfg) && /ab-ut-runner-/.test(cfg), "config: EXP-001, 새 PROTOTYPE_VERSION");

console.log(`\n통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
