// A/B 판정 로직 — ut-plan-ab.md §3·§4 그대로. 화면 그리기는 하지 않는다(app.js 가 그림). verify_ab.js 도 이 파일을 쓴다.
// 시안 차이(§9)는 이 파일에서 variant 로 갈리는 곳 두 군데뿐이다:
//   T1Run.tabTap  — A: 해당 섹션으로 스크롤 이동(seen 은 화면 노출로) / B: 탭 내용 전환(누르면 seen)
//   T2Run.barTap  — A: 그 항목 바텀시트 열기 / B: 해당 단계 화면으로 이동
(function (root) {
  const LIMIT_MS = 10 * 60 * 1000;   // 과업마다 10분 (기준선과 같음)

  // ── 배정: 두 그룹 A(T1-A+T2-A) · B(T1-B+T2-B), P01 A · P02 B … 번갈아 (2026-12-15 연구자 결정) ──
  function assign(pid, override) {
    if (override === "A" || override === "B") return { group: override, source: "url" };
    const lab = /_([AB])$/.exec(String(pid));   // 링크 표시 P01_A·P01_B 가 그룹을 정함 [2026-12-15 연구자 "뒤에 P01_A, P01_B 이런 식으로 여러 명에게 진행할 거야"]
    if (lab) return { group: lab[1], source: "link_label" };
    const n = parseInt(String(pid).replace(/\D/g, ""), 10);
    return { group: n % 2 === 1 ? "A" : "B", source: "pid_parity" };
  }

  // ── T1: 공연 상세 7개 정보 (기준선 SCR-09 탭 순서, 내용은 기준선 화면 이미지) ──
  const SECTIONS = [
    { id: "SEC-01", name: "알립니다", img: "SCR-10", sy: 95, h: 705 },
    { id: "SEC-02", name: "상세정보", img: "SCR-11", sy: 150, h: 720 },
    { id: "SEC-03", name: "캐스팅 일정", img: "SCR-12", sy: 150, h: 720 },
    { id: "SEC-04", name: "할인정보", img: "SCR-13", sy: 150, h: 720 },
    { id: "SEC-05", name: "관람후기/기대평", img: "SCR-14", sy: 150, h: 720 },
    { id: "SEC-06", name: "공연 이미지", img: "SCR-15", sy: 150, h: 720 },
    { id: "SEC-07", name: "상품관련 정보", img: "SCR-16", sy: 150, h: 720 },
  ];
  const SEEN_RATIO = 0.05;   // A: 정보 영역이 화면 높이의 5% 이상 보이면 확인 (2026-12-15 "5% 이상으로 완화")

  class T1Run {
    constructor(variant, emit) { this.v = variant; this.emit = emit; this.done = null; this.seen = {}; this.c = { tab_taps: 0, revisit_taps: 0, unsupported_taps: 0, scroll_px: 0, anchor_scroll_px: 0, tabbar_swipes: 0 }; this.pending = null; }
    el(t) { return Math.max(0, Math.round(t - this.t0)); }
    start(t, extra = {}) {
      this.t0 = t;
      this.emit("task_start", { screen_id: "T1-DETAIL", elapsed_ms: 0, extra: { task_order: 1, time_limit_s: LIMIT_MS / 1000, variant: "IMP-T1-" + this.v, ...extra } });
      this.emit("screen_view", { screen_id: "T1-DETAIL", elapsed_ms: 0, extra: {} });
      if (this.v === "B") this.markSeen(0, "default", t);   // B: 처음 선택된 탭(알립니다)은 누르지 않아도 셈 (2026-12-15 "누르지 않아도 세는 게 맞고")
    }
    tabTap(i, t) {
      if (this.done) return;
      this.c.tab_taps++; const already = !!this.seen[SECTIONS[i].id]; if (already) this.c.revisit_taps++;
      this.emit("target_click", { screen_id: "T1-DETAIL", target_id: "TAB:" + SECTIONS[i].name, elapsed_ms: this.el(t), extra: { kind: "tab", section: SECTIONS[i].id, already_seen: already } });
      if (this.v === "B") this.markSeen(i, "tab", t);        // B: 누르면 확인 (2026-12-15 "각 탭을 누르면 과업 성공")
      else this.pending = { i };                             // A: 탭 → 자동 스크롤 이동. 멈출 때까지(tabSettled) 지나가는 섹션은 세지 않음
    }
    // A 전용: app 이 화면 노출 비율을 재서 알려 줌
    // 탭으로 이동하는 동안 지나간 섹션은 확인으로 세지 않는다 [2026-12-15 연구자 "지나간 건 빼기"].
    // 셈: 직접 스크롤해서 보임(scroll) · 누른 탭의 섹션(tab) · 탭 이동이 멈춘 뒤 화면에 보이는 다른 섹션(after_tab)
    sectionVisible(i, ratio, t, method) {
      if (this.done || this.v !== "A" || ratio < SEEN_RATIO || this.seen[SECTIONS[i].id]) return;
      if (this.pending && !method) { if (this.pending.i === i) this.markSeen(i, "tab", t); return; }
      this.markSeen(i, method || "scroll", t);
    }
    tabSettled() { const p = this.pending; this.pending = null; return p ? p.i : -1; }   // A: 탭 이동이 멈춤
    markSeen(i, method, t) {
      const s = SECTIONS[i]; if (this.seen[s.id]) return;
      this.seen[s.id] = method;
      this.emit("screen_view", { screen_id: "T1-DETAIL", target_id: s.id, elapsed_ms: this.el(t), extra: { section: s.name, seen: true, method, seen_n: Object.keys(this.seen).length } });
      if (Object.keys(this.seen).length === SECTIONS.length) this.finish("task_success", t, { success_rule: this.v === "A" ? "all_sections_visible_5pct" : "all_tabs_tapped" });
    }
    scroll(dy) { if (this.done) return; if (this.pending) this.c.anchor_scroll_px += Math.abs(dy); else this.c.scroll_px += Math.abs(dy); }   // 탭으로 생긴 자동 스크롤은 따로 셈
    tabbarSwipe() { if (!this.done) this.c.tabbar_swipes++; }   // 탭 줄을 좌우로 밀어 넘긴 횟수(탭을 눌러 생긴 자동 이동은 빼고 셈)
    // 새로고침 이어하기 [2026-12-15 연구자 "새로고침하면 이전 작업에서 계속하기 같은 기능을 넣으면 되지 않을까?"]
    // 끊긴 동안(gap_ms)은 수행 시간에 넣지 않는다: 끊긴 시점의 경과 시간에서 다시 잰다.
    snapshot(t) { return { elapsed: Math.round(t - this.t0), seen: { ...this.seen }, c: { ...this.c } }; }
    restore(s, t) {
      this.t0 = t - s.elapsed; this.seen = { ...s.seen }; this.c = { ...s.c };
      this.emit("screen_view", { screen_id: "T1-DETAIL", elapsed_ms: s.elapsed, extra: { resumed: true, gap_ms: s.gap_ms, seen_n: Object.keys(this.seen).length } });
    }
    tapOther(target, t, extra = {}) { if (this.done) return; this.emit("target_click", { screen_id: "T1-DETAIL", target_id: target, elapsed_ms: this.el(t), extra: { kind: "other", ...extra } }); }
    tapEmpty(x, y, t, where) { if (this.done) return; this.c.unsupported_taps++; this.emit("unsupported_tap", { screen_id: "T1-DETAIL", elapsed_ms: this.el(t), extra: { x: Math.round(x), y: Math.round(y), where } }); }
    timeout(t) { if (!this.done) this.finish("task_fail", t, { reason: "timeout" }); }
    finish(name, t, extra) {
      if (this.done) return;
      this.done = { result: name, ...extra };
      const methods = SECTIONS.map(s => `${s.id}:${this.seen[s.id] || "-"}`).join(",");
      this.emit(name, { screen_id: "T1-DETAIL", elapsed_ms: this.el(t), extra: { ...extra, ...this.c, scroll_px: Math.round(this.c.scroll_px), anchor_scroll_px: Math.round(this.c.anchor_scroll_px), seen_n: Object.keys(this.seen).length, seen_methods: methods, variant: "IMP-T1-" + this.v } });
    }
  }

  // ── T2: 좌석 데이터 (전체 배치도는 기존 앱에 없어 새로 그림, 등급·잔여석은 임의 값 — 2026-12-15 "너가 임의로 하면 돼") ──
  const GRADES = { VIP: { name: "VIP석", price: "220,000원", color: "#9B59D0" }, R: { name: "R석", price: "180,000원", color: "#2BB3A8" }, S: { name: "S석", price: "140,000원", color: "#4A78D6" }, A: { name: "A석", price: "100,000원", color: "#6DB33F" }, B: { name: "B석", price: "70,000원", color: "#E8913A" } };
  const FLOORS = [
    { id: "1층", rows: 25, grade: r => r <= 11 ? "VIP" : "R", desc: "VIP석 1~11열 · R석 12~25열" },
    { id: "2층", rows: 9, grade: r => r <= 4 ? "R" : "S", desc: "R석 1~4열 · S석 5~9열" },
    { id: "3층", rows: 6, grade: r => r <= 3 ? "A" : "B", desc: "A석 1~3열 · B석 4~6열" },
  ];
  const COLS = 28;
  // 회차별 잔여석 표시값 (14시 VIP 27·R 97, 19시 VIP 57·R 101 은 기준선 SCR-22 와 맞춤)
  const REMAIN = {
    "14:00": { floors: { "1층": 88, "2층": 84, "3층": 52 }, grades: { VIP: 27, R: 97, S: 48, A: 30, B: 22 } },
    "19:00": { floors: { "1층": 120, "2층": 88, "3층": 56 }, grades: { VIP: 57, R: 101, S: 50, A: 31, B: 25 } },
  };
  const booked = (fi, r, c, time) => ((r * 13 + c * 7 + fi * 5 + (time === "19:00" ? 3 : 0)) % 4) === 0 && !(fi === 1 && r === 2 && c === 18);
  const TARGET_SEAT = "2층-2-18";

  class T2Run {
    // 화면: SCR-20(예매 상세) → SCR-21(날짜) → SCR-22(회차) → SEAT(전체 배치도) → SCR-28(할인/쿠폰)
    constructor(variant, emit) {
      this.v = variant; this.emit = emit; this.done = null; this.screen = null; this.sheet = null;
      this.sel = { date: null, time: null, seat: null }; this.discountAt = null;
      this.c = { back_taps: 0, change_path_back: 0, change_path_moves: 0, bar_taps: 0, sheet_opens: 0, unsupported_taps: 0, zoom_gestures: 0, seat_taps: 0, booked_taps: 0 };
      this.visited = new Set();
    }
    el(t) { return Math.max(0, Math.round(t - this.t0)); }
    start(t, extra = {}) { this.t0 = t; this.emit("task_start", { screen_id: "SCR-20", elapsed_ms: 0, extra: { task_order: 2, time_limit_s: LIMIT_MS / 1000, variant: "IMP-T2-" + this.v, ...extra } }); this.enter("SCR-20", null, t); }
    enter(id, via, t) {
      const prev = this.screen; this.screen = id; this.visited.add(id);
      if (this.discountAt !== null && prev && prev !== id) this.c.change_path_moves++;
      this.emit("screen_view", { screen_id: id, target_id: via, elapsed_ms: this.el(t), extra: { from: prev, sel: { ...this.sel } } });
      if (id === "SCR-28" && this.sel.seat && this.discountAt === null) {
        // 과업 2-2(14시 회차)대로 하지 않고 다른 회차로 할인/쿠폰에 도착하면 그 자리에서 실패 [2026-12-15 연구자 "19:00를 미리 고르면 과업대로 행한 게 아니니까 실패겠지"]
        if (this.sel.time !== "14:00") { this.finish("task_fail", t, { reason: "not_1400_at_discount", time_at_discount: this.sel.time, seat_at_discount: this.sel.seat }); return id; }
        // 과업 2-3(2층 2열 18번)이 아닌 좌석으로 도착해도 실패 — 기준선 앱은 누를 수 있는 좌석이 이것뿐이었음 [2026-12-15 연구자 "과업 2에서 아무 좌석이나 눌러도 과업 성공했다고 뜨잖아"]
        if (this.sel.seat !== TARGET_SEAT) { this.finish("task_fail", t, { reason: "wrong_seat_at_discount", seat_at_discount: this.sel.seat }); return id; }
        this.discountAt = t;
      }
      return id;
    }
    click(target, kind, t, extra = {}) { this.emit("target_click", { screen_id: this.sheet ? "SHEET-" + this.sheet : this.screen, target_id: target, elapsed_ms: this.el(t), extra: { kind, ...extra } }); }
    // 공통 이동 (두 시안 같음)
    book(t) { this.click("SCR-20:예매하기", "book", t); return this.enter("SCR-21", "예매하기", t); }
    back(t) {
      this.c.back_taps++; this.click(this.screen + ":뒤로", "back", t);
      if (this.discountAt !== null) { this.c.change_path_back++; this.emit("change_path_back", { screen_id: this.screen, target_id: this.screen + ":뒤로", elapsed_ms: this.el(t) }); }
      const to = { "SCR-21": "SCR-20", "SCR-22": "SCR-21", "SEAT": "SCR-22", "SCR-28": "SEAT" }[this.screen];
      return to ? this.enter(to, "뒤로", t) : null;
    }
    pickDate(t) { this.click(this.screen + ":20일", "date", t); this.sel.date = "12월 20일"; return this.sheet ? null : this.enter("SCR-22", "20일", t); }
    // 회차 고르기 — 화면(SCR-22, 기존 경로·B)과 시트(A) 공통. 반환: 다음 화면 또는 null
    pickTime(time, t, via) {
      this.click(via === "sheet" ? "SHEET-time:이 회차로 변경 " + time : this.screen + ":" + time, "time", t, { via });
      const changed = this.sel.time !== null && this.sel.time !== time;
      if (time === "19:00" && this.discountAt !== null) {
        this.sel.time = time; this.sel.seat = null;
        this.finish("task_success", t, { success_rule: "changed_to_1900", change_path_ms: Math.round(t - this.discountAt), via });
        return null;
      }
      if (time === this.sel.time && via === "sheet") return null;    // 같은 회차 그대로 — 시트만 닫힘
      this.sel.time = time; if (changed) this.sel.seat = null;           // 회차를 바꾸면 좌석 초기화 (확정 2026-12-11)
      return this.enter("SEAT", (via === "sheet" ? "시트 " : "") + time, t);
    }
    seatTap(seatId, isBooked, t) {
      this.c.seat_taps++; if (isBooked) { this.c.booked_taps++; this.click("SEAT:" + seatId, "seat", t, { booked: true }); return; }
      this.sel.seat = this.sel.seat === seatId ? null : seatId;
      this.click("SEAT:" + seatId, "seat", t, { selected: !!this.sel.seat, target_seat: seatId === TARGET_SEAT });
    }
    next(t) { const blocked = this.sel.seat ? undefined : "no_seat"; this.click("SEAT:다음단계", "next", t, { blocked }); return blocked ? null : this.enter("SCR-28", "다음단계", t); }
    snapshot(t) { return { elapsed: Math.round(t - this.t0), screen: this.screen, sel: { ...this.sel }, discount: this.discountAt === null ? null : Math.round(this.discountAt - this.t0), visited: [...this.visited], c: { ...this.c } }; }
    restore(s, t) {   // 열려 있던 바텀시트는 닫힌 상태로, 그 아래 화면에서 이어감
      this.t0 = t - s.elapsed; this.screen = s.screen; this.sel = { ...s.sel }; this.discountAt = s.discount === null ? null : this.t0 + s.discount;
      this.visited = new Set(s.visited); this.c = { ...s.c }; this.sheet = null;
      this.emit("screen_view", { screen_id: s.screen, elapsed_ms: s.elapsed, extra: { resumed: true, gap_ms: s.gap_ms, sel: { ...this.sel } } });
      return s.screen;
    }
    zoom(scale, t) { this.c.zoom_gestures++; this.click(this.screen + ":핀치", "pinch", t, { scale: Math.round(scale * 100) / 100 }); }
    // ── 시안 차이: 선택 요약 바 항목 누름 ──
    barTap(item, t) {
      if (this.done) return { type: "none" };
      this.c.bar_taps++;
      const ready = item === "date" || (item === "time" && this.sel.date) || (item === "seat" && this.sel.time);
      this.click("BAR:" + item, "bar", t, { variant: "IMP-T2-" + this.v, blocked: ready ? undefined : "not_selected_yet" });
      if (!ready) return { type: "none" };
      if (this.v === "A") { this.sheet = item; this.c.sheet_opens++; this.emit("screen_view", { screen_id: "SHEET-" + item, elapsed_ms: this.el(t), extra: { from: this.screen, sheet: true } }); return { type: "sheet", item }; }
      const to = { date: "SCR-21", time: "SCR-22", seat: "SEAT" }[item];
      return to === this.screen ? { type: "none" } : { type: "go", to: this.enter(to, "요약 바 " + item, t) };
    }
    // A: 날짜 시트에서 날짜를 고르면 같은 시트가 회차 고르기로 넘어감
    switchSheet(item, t) { if (!this.sheet) return; this.sheet = item; this.emit("screen_view", { screen_id: "SHEET-" + item, elapsed_ms: this.el(t), extra: { from: "SHEET-date", sheet: true } }); }
    closeSheet(t, how) { if (!this.sheet) return; const s = this.sheet; this.sheet = null; this.emit("target_click", { screen_id: "SHEET-" + s, target_id: "SHEET-" + s + ":" + how, elapsed_ms: this.el(t), extra: { kind: "close" } }); }
    tapEmpty(x, y, t, where) { if (this.done) return; this.c.unsupported_taps++; this.emit("unsupported_tap", { screen_id: this.sheet ? "SHEET-" + this.sheet : this.screen, elapsed_ms: this.el(t), extra: { x: Math.round(x), y: Math.round(y), where } }); }
    timeout(t) { if (!this.done) this.finish("task_fail", t, { reason: "timeout", reached_discount: this.discountAt !== null }); }
    finish(name, t, extra) {
      if (this.done) return;
      this.done = { result: name, ...extra };
      this.emit(name, { screen_id: this.screen, elapsed_ms: this.el(t), extra: { ...extra, ...this.c, screens_visited: this.visited.size, variant: "IMP-T2-" + this.v } });
    }
  }

  const api = { LIMIT_MS, assign, SECTIONS, SEEN_RATIO, T1Run, GRADES, FLOORS, COLS, REMAIN, booked, TARGET_SEAT, T2Run };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.UT_LOGIC = api;
})(typeof window !== "undefined" ? window : globalThis);
