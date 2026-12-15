// A/B 런너 — 흐름: 안내·시작 → 사전 질문 → (과업 → 사후 질문) × 2 → 종료 질문 → 기록 전송 (ut-plan-ab.md §2)
// "시작"을 누르기 전에는 아무것도 저장·전송하지 않는다. 참가자 ID 는 가명(P01 …)만. 배정은 P 번호 홀짝(A·B 번갈아).
// 새로고침·끊김 뒤에는 같은 세션을 이어서 진행한다(과업 중이었으면 그 과업을 처음부터 다시, attempt 2).
(function () {
  const C = window.UT_CONFIG, L = window.UT_LOGIC, Q = window.UT_Q, M = window.UT_SEATMAP;
  const app = document.getElementById("app");
  const qs = new URLSearchParams(location.search);
  const PID_RE = /^P\d{2,3}$/;
  // 링크 표시 ?pid=P01_A · P01_B: 표시가 그룹을 정하고 기록 ID 도 P01_A 로 남김(A·B 가 같은 번호를 쓰므로) [2026-12-15 연구자 "뒤에 P01_A, P01_B 이런 식으로 여러 명에게 진행할 거야"]. 표시 없는 P01 은 홀수 A·짝수 B
  const PID_LINK_RE = /^(P\d{2,3})(?:[_-]([AB]))?$/;
  const parsePid = raw => { const m = PID_LINK_RE.exec(String(raw || "").trim().toUpperCase()); return m ? { pid: m[2] ? m[1] + "_" + m[2] : m[1], label: m[2] || null } : null; };
  const firstPid = parsePid(qs.get("pid"));
  let pid = firstPid ? firstPid.pid : "", linkLabel = firstPid ? firstPid.label : null;
  const origin = qs.get("origin") === "pilot" ? "pilot" : "real";
  // ?send=0 : 점검용 — 시트로 보내지 않고 이 기기에만 저장
  const ENDPOINT = qs.get("send") === "0" ? "" : C.SHEET_ENDPOINT;
  const IMG = id => `assets/screens/${id}.jpg`;

  // ── 상태 · 기록 ──
  let S = null;   // { session, seq, events, sent, stage, group, source, attempts:{} }
  const KEY = () => "ab_" + pid + "_" + origin;
  const save = () => { try { localStorage.setItem(KEY(), JSON.stringify(S)); } catch (e) {} };
  const expOf = task => task === "TASK-001" ? "EXP-001-T1" : task === "TASK-002" ? "EXP-001-T2" : C.EXPERIMENT_ID;
  function log(task_id, event_name, f = {}) {
    if (!S) return;
    S.events.push({ seq: S.seq++, study_id: C.STUDY_ID, participant_id: pid, session_id: S.session, task_id, experiment_id: expOf(task_id), variant_id: S.group,
      prototype_version: C.PROTOTYPE_VERSION, event_name, event_ts: new Date().toISOString(), elapsed_ms: f.elapsed_ms ?? null,
      screen_id: f.screen_id ?? null, target_id: f.target_id ?? null, data_origin: origin, consent_state: "granted", extra: f.extra || {} });
    save();
  }
  let sender = null;
  const mkSender = () => { sender = window.UT_SENDER.createSender(S.events, ENDPOINT, rows =>
    fetch(ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ rows }) }), S.sent, n => { S.sent = n; save(); }); };
  const flush = () => sender ? sender.flush() : Promise.resolve("no_endpoint");
  const stage = st => { S.stage = st; save(); };

  // ── 화면 도우미 ──
  const h = (tag, attrs = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "style" && typeof v === "object") Object.assign(el.style, v); else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v); } for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k)); return el; };
  const phone = (...kids) => { const p = h("div", { class: "phone" }, ...kids); app.replaceChildren(p); return p; };
  const page = (body, bottom) => phone(h("div", { class: "page" }, ...body), h("div", { class: "bottom" }, ...bottom));
  const overlay = (parent, title, text, btnLabel, onOk) => { const o = h("div", { class: "overlay" }, h("div", { class: "card" }, h("h2", {}, title), text ? (text.nodeType ? text : h("p", {}, text)) : null, h("button", { class: "btn", onclick: () => { o.remove(); onOk(); } }, btnLabel))); parent.append(o); };
  // 기준선 화면 이미지 잘라 쓰기 (폭 400 좌표). hotspots: [{x,y,w,h,name,on}] — 화면 좌표. 그 밖을 누르면 onEmpty(x,y)
  function crop(img, sy, hgt, hotspots = [], onEmpty = () => {}, name = "") {
    const im = h("img", { src: IMG(img), alt: "", draggable: "false", style: { marginTop: `${-sy / 400 * 100}%` } });
    const box = h("div", { class: "crop", "data-name": name, style: { aspectRatio: `400 / ${hgt}` } }, im);
    box.addEventListener("click", e => {
      const r = box.getBoundingClientRect(), k = 400 / r.width, x = (e.clientX - r.left) * k, y = sy + (e.clientY - r.top) * k, pad = 3;
      const hs = hotspots.find(o => x >= o.x - pad && x <= o.x + o.w + pad && y >= o.y - pad && y <= o.y + o.h + pad);
      if (hs) hs.on(); else onEmpty(x, y);
    });
    return box;
  }

  // ── 1. 안내·시작 (이어하기 포함) ──
  function intro() {
    const needPid = !parsePid(pid);   // P01 · P01_A 둘 다 받음
    const pidInput = needPid ? h("input", { class: "pid", placeholder: "예: P01_A", autocomplete: "off", "aria-label": "참가자 번호" }) : null;
    const go = () => {
      if (needPid) { const p = parsePid(pidInput.value); if (!p) { pidInput.focus(); pidInput.style.borderColor = "#e5233e"; return; } pid = p.pid; linkLabel = p.label; }
      let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY()) || "null"); } catch (e) {}
      if (saved && saved.stage && saved.stage !== "DONE") { S = saved; mkSender(); log("SESSION", "consent", { extra: { resumed: true, stage: S.stage } }); guard(); return resume(); }
      const a = L.assign(pid, qs.get("g"));
      S = { session: "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), seq: 0, events: [], sent: 0, stage: "PRE", group: a.group, source: a.source, attempts: {} };
      mkSender();
      log("SESSION", "consent", { extra: { device: matchMedia("(pointer: coarse)").matches && innerWidth < 900 ? "mobile" : "pc", ua: navigator.userAgent, viewport: `${innerWidth}x${innerHeight}`, endpoint_set: !!ENDPOINT } });
      log("SESSION", "variant_assignment", { extra: { group: a.group, source: a.source, link_label: linkLabel, T1: "IMP-T1-" + a.group, T2: "IMP-T2-" + a.group } });
      guard();
      if (origin === "pilot" && qs.get("task") === "2") { log("SESSION", "target_click", { target_id: "PILOT:과업2부터", extra: { kind: "pilot_skip", skipped: ["PRE", "TASK-001"] } }); stage("T2"); return brief("TASK-002"); }   // 파일럿 점검용(실제 참가자 링크에는 영향 없음)
      survey("PRE", () => { stage("T1"); brief("TASK-001"); });
    };
    // 링크로 그룹이 정해지면 안내 첫 문장에 "A안/B안" 표시 [2026-12-15 연구자 "사용성 테스트 A안입니다. 이런 식으로 참가자도 알 수 있게 해줘"]
    const shownGroup = needPid ? null : L.assign(pid, qs.get("g")).group;
    const introText = shownGroup ? C.INTRO_TEXT.replace("사용성 테스트입니다.", `사용성 테스트 ${shownGroup}안입니다.`) : C.INTRO_TEXT;
    page([h("h1", {}, shownGroup ? `사용성 테스트 ${shownGroup}안` : "사용성 테스트"), h("p", {}, introText),
      needPid ? h("p", { class: "muted" }, "안내받은 참가자 번호를 입력해 주세요. 이름·연락처는 적지 마세요.") : null, pidInput,
      origin === "pilot" ? h("p", { class: "muted" }, "[파일럿 점검 모드]") : null], [h("button", { class: "btn", onclick: go }, "시작")]);
  }
  function guard() { addEventListener("beforeunload", e => { if (S && S.stage !== "DONE") { e.preventDefault(); e.returnValue = ""; } }); history.pushState(null, "", location.href); addEventListener("popstate", () => history.pushState(null, "", location.href)); }
  function resume() {
    const st = S.stage, live = S.live && S.live.task === (st === "T1" ? "TASK-001" : st === "T2" ? "TASK-002" : "") ? S.live : null;
    const go = { PRE: () => survey("PRE", () => { stage("T1"); brief("TASK-001"); }), T1: () => live ? runT1(live) : brief("TASK-001"), Q1: () => survey("TASK-001", () => { stage("T2"); brief("TASK-002"); }), T2: () => live ? runT2(live) : brief("TASK-002"), Q2: () => survey("TASK-002", () => { stage("END"); survey("END", finish); }), END: () => survey("END", finish) }[st];
    page([h("h1", {}, "이어서 진행합니다"), h("p", {}, "앞에서 하던 단계부터 다시 시작합니다." + (live ? " 하던 과업을 멈춘 화면에서 이어서 진행하며, 남은 시간도 이어집니다." : ""))], [h("button", { class: "btn", onclick: go || intro }, "계속")]);
  }

  // ── 2. 질문 묶음 (기준선과 같은 방식: 모두 필수, '기타'는 내용 필수) ──
  function survey(key, next) {
    const B = Q.BLOCKS[key], answers = {}, other = {};
    const blocks = B.items.map(it => {
      const box = h("div", { class: "q", "data-q": it.id }, h("div", { class: "qt" }, it.text));
      if (it.type === "single" || it.type === "multi") {
        const otherInput = it.options.includes(Q.OTHER) ? h("input", { class: "other", placeholder: "기타 내용을 적어 주세요", style: { display: "none" }, oninput: e => { other[it.id] = e.target.value; } }) : null;
        const sel = new Set();
        const rows = it.options.map(op => {
          const inp = h("input", { type: it.type === "single" ? "radio" : "checkbox", name: it.id, value: op });
          const row = h("label", { class: "opt" }, inp, h("span", {}, op));
          inp.addEventListener("change", () => {
            if (it.type === "single") sel.clear();
            if (inp.checked) { sel.add(op); if (it.exclusive && op === it.exclusive) sel.forEach(o => o !== op && sel.delete(o)); else if (it.exclusive) sel.delete(it.exclusive); } else sel.delete(op);
            rows.forEach(r => { const i = r.querySelector("input"); i.checked = sel.has(i.value); r.classList.toggle("on", i.checked); });
            answers[it.id] = it.type === "single" ? [...sel][0] : [...sel].join(" | ");
            if (otherInput) otherInput.style.display = sel.has(Q.OTHER) ? "block" : "none";
          });
          return row;
        });
        box.append(...rows); if (otherInput) box.append(otherInput);
        box.check = () => sel.size > 0 && (!sel.has(Q.OTHER) || (other[it.id] || "").trim().length > 0);
      } else if (it.type === "scale") {
        const labels = [1, 2, 3, 4, 5].map(n => { const inp = h("input", { type: "radio", name: it.id, value: String(n) }); const lb = h("label", {}, inp, String(n)); inp.addEventListener("change", () => { answers[it.id] = String(n); labels.forEach(l => l.classList.toggle("on", l.contains(inp))); }); return lb; });
        box.append(h("div", { class: "scale" }, labels), h("div", { class: "scale-ends" }, h("span", {}, "1 " + it.min), h("span", {}, "5 " + it.max)));
        box.check = () => !!answers[it.id];
      } else {
        box.append(h("textarea", { oninput: e => { answers[it.id] = e.target.value; } }));
        box.check = () => (answers[it.id] || "").trim().length > 0;
      }
      return box;
    });
    const submit = h("button", { class: "btn", onclick: () => {
      const missing = blocks.filter(b => !b.check()); blocks.forEach(b => b.classList.toggle("missing", missing.includes(b)));
      if (missing.length) { missing[0].scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      const clean = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
      const oth = Object.fromEntries(Object.entries(other).filter(([k]) => (clean[k] || "").includes(Q.OTHER)).map(([k, v]) => [k, v.trim()]));
      log(B.task_id, "survey_submit", { extra: { phase: B.phase, answers: clean, other: oth } });
      flush(); next();
    } }, "다음");
    page([h("h1", {}, B.title), h("p", { class: "muted" }, "모든 질문에 답해 주세요."), ...blocks], [submit]);
  }

  // ── 3. 과업 지시문 ──
  const steps = b => h("ol", { class: "brief" }, b.steps.map((t, i) => h("li", {}, b.nums[i] ? h("span", { class: "n" }, b.nums[i]) : null, h("span", { class: "t" }, t))));
  function brief(taskId) {
    const b = Q.BRIEFS[taskId];
    page([h("h1", {}, b.title), steps(b),
      h("p", { class: "muted" }, `제한 시간은 ${L.LIMIT_MS / 60000}분이며, 과업 화면 오른쪽 위에 남은 시간이 표시됩니다. 다음 화면부터 실제 앱처럼 눌러서 진행해 주세요. 과업 중에도 '과업 안내' 버튼으로 이 내용을 다시 볼 수 있습니다.`)],
      [h("button", { class: "btn", onclick: () => taskId === "TASK-001" ? runT1() : runT2() }, "과업 시작")]);
  }

  // 과업 공통 틀: 휴대폰 + 남은 시간 + 과업 안내
  function taskShell(taskId, run, live, ui) {
    const ph = phone();
    const clock = h("div", { class: "timer", role: "timer", "aria-label": "남은 시간" }, "--:--");
    const instr = h("button", { class: "instr-btn", onclick: () => { log(taskId, "target_click", { target_id: "UI:과업 안내", elapsed_ms: Math.round(performance.now() - run.t0), extra: { kind: "ui" } }); overlay(ph, Q.BRIEFS[taskId].title, steps(Q.BRIEFS[taskId]), "닫기", () => {}); } }, "과업 안내");
    const hud = h("div", { class: "hud" }, clock, instr); ph.append(hud);
    if (taskId === "TASK-001") ph.classList.add("hud-strip");   // 과업 1: 남은 시간·과업 안내를 위쪽 띠에 두고 화면은 그 아래부터(고정 탭 바를 가리지 않게) [2026-12-15 연구자 "과업 1도 타이머와 과업 안내 상단에 배치해줘"]
    const fmt = ms => { const sec = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); };
    let ended = false, timer = null, tick = null;
    const draw = () => { const left = L.LIMIT_MS - (performance.now() - run.t0); clock.textContent = fmt(left); clock.classList.toggle("low", left <= 30000); };
    if (!live) { S.attempts[taskId] = (S.attempts[taskId] || 0) + 1; save(); }
    const startExtra = { attempt: S.attempts[taskId] };
    let lastKeep = 0;
    // 과업 진행 상태를 계속 저장 → 새로고침 뒤 그 자리에서 이어하기
    const keep = () => { if (ended || !run.t0) return; S.live = { task: taskId, snap: run.snapshot(performance.now()), wall: Date.now(), ui: ui ? ui() : {} }; save(); lastKeep = performance.now(); };
    function end() {
      if (ended) return; ended = true; clearTimeout(timer); clearInterval(tick); hud.remove(); ph.classList.remove("hud-strip"); S.live = null; save();
      const ok = run.done.result === "task_success";
      const nextStage = taskId === "TASK-001" ? "Q1" : "Q2"; stage(nextStage); flush();
      overlay(ph, ok ? "과업을 마쳤습니다" : "제한 시간이 끝났습니다", ok ? "다음 질문으로 넘어갑니다." : "이 과업은 여기까지 진행합니다. 다음 질문으로 넘어갑니다.", "다음",
        () => survey(taskId, taskId === "TASK-001" ? () => { stage("T2"); brief("TASK-002"); } : () => { stage("END"); survey("END", finish); }));
    }
    function begin() {
      const t0 = performance.now(); let left = L.LIMIT_MS;
      if (live) { run.restore({ ...live.snap, gap_ms: Math.max(0, Date.now() - live.wall) }, t0); left = Math.max(0, L.LIMIT_MS - live.snap.elapsed); }
      else run.start(t0, startExtra);
      timer = setTimeout(() => { run.timeout(performance.now()); end(); }, left); draw();
      tick = setInterval(() => { draw(); if (performance.now() - lastKeep > 1000) keep(); }, 250); keep();
    }
    return { ph, end, begin, keep };
  }

  // ── 4-1. 과업 1: 공연 상세 (EXP-001-T1) ──
  function runT1(live) {
    let keep = () => {}, vp = null, activeTab = 0;
    const v = S.group, run = new L.T1Run(v, (n, f) => { log("TASK-001", n, f); keep(); });
    const sh = taskShell("TASK-001", run, live, () => ({ scroll: vp ? Math.round(vp.scrollTop) : 0, tab: activeTab }));
    const { ph, end, begin } = sh;
    const now = () => performance.now();
    vp = h("div", { class: "viewport t1" });
    const empty = where => (x, y) => run.tapEmpty(x, y, now(), where);
    const summary = crop("SCR-09", 0, 837, [], empty("summary"), "공연 요약");
    const tabs = L.SECTIONS.map((s, i) => h("button", { class: "tab" + (v === "B" && i === 0 ? " on" : ""), "data-i": i, onclick: () => onTab(i) }, s.name));
    const tabsRow = h("div", { class: "tabs" }, tabs), tabbar = h("div", { class: "tabbar" }, tabsRow);
    // 탭 줄: 손가락으로 좌우로 밀면 넘어감(휴대폰 기본 동작). PC 점검용으로 마우스 끌기도 같게. 밀어 넘긴 횟수는 두 시안 같은 방식으로 기록
    const atEnd = () => tabbar.classList.toggle("at-end", tabsRow.scrollLeft + tabsRow.clientWidth >= tabsRow.scrollWidth - 2);
    let drag = null, swiped = false, swipeT = 0, autoUntil = 0, tabInput = 0;   // tabInput: 참가자가 탭 줄을 만진 시각(이때 생긴 스크롤만 '밀어 넘김'으로 셈)
    ["touchstart", "pointerdown", "wheel"].forEach(ev => tabsRow.addEventListener(ev, () => { tabInput = now(); }, { passive: true }));
    tabsRow.addEventListener("scroll", () => { atEnd(); if (!swiped && now() > autoUntil && tabInput && now() - tabInput < 1500) { swiped = true; run.tabbarSwipe(now()); } clearTimeout(swipeT); swipeT = setTimeout(() => { swiped = false; }, 400); }, { passive: true });
    tabsRow.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") drag = { x: e.clientX, left: tabsRow.scrollLeft, moved: false }; });
    addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) { drag.moved = true; tabsRow.classList.add("drag"); } if (drag.moved) tabsRow.scrollLeft = drag.left - dx; });
    addEventListener("pointerup", () => { if (drag && drag.moved) { const eat = e => { e.stopPropagation(); e.preventDefault(); }; tabsRow.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => tabsRow.removeEventListener("click", eat, { capture: true }), 250); }  /* 끌기 끝의 클릭만 무시 */ drag = null; tabsRow.classList.remove("drag"); });
    setTimeout(atEnd, 0);
    const secEls = [];
    let contentArea = null;
    if (v === "A") {   // IMP-T1-A: 한 페이지에 7개 정보, 탭 = 앵커 스크롤
      L.SECTIONS.forEach((s, i) => { const el = h("section", { class: "sec", "data-i": i }, h("div", { class: "sec-h" }, s.name), crop(s.img, s.sy, s.h, [], empty(s.id), s.name)); secEls.push(el); });
      vp.append(summary, tabbar, ...secEls);
    } else {           // IMP-T1-B: 탭 아래 내용 영역만 바뀜
      contentArea = h("div", { class: "tab-content" });
      const showTab = i => { const s = L.SECTIONS[i]; contentArea.replaceChildren(crop(s.img, s.sy, s.h, [], empty(s.id), s.name)); };
      showTab(0); vp.append(summary, tabbar, contentArea); contentArea.showTab = showTab;
    }
    const book = h("div", { class: "bookbar" }, h("button", { class: "bookbtn", onclick: () => run.tapOther("T1:예매하기", now(), { blocked: "not_in_task" }) }, "예매하기"));
    ph.prepend(vp, book);
    const setActive = i => { activeTab = i; tabs.forEach((t, k) => t.classList.toggle("on", k === i)); };
    function onTab(i) {
      if (run.done) return;
      run.tabTap(i, now()); setActive(i); autoUntil = now() + 700; tabInput = 0; tabsRow.scrollTo({ left: Math.max(0, tabs[i].offsetLeft - tabsRow.clientWidth / 2 + tabs[i].offsetWidth / 2), behavior: "smooth" });
      if (v === "A") { const top = secEls[i].offsetTop - tabbar.offsetHeight; targetTop = Math.min(top, vp.scrollHeight - vp.clientHeight); vp.scrollTo({ top, behavior: "smooth" }); waitSettle(3000); }
      else { contentArea.showTab(i); if (vp.scrollTop > tabbar.offsetTop) vp.scrollTop = tabbar.offsetTop; }  // 내용만 바뀜, 탭 바는 그 자리
      if (run.done) end();
    }
    // 스크롤: 이동량 기록, A 는 섹션 노출(화면 높이 5%) 판정과 현재 탭 표시
    let lastTop = 0, raf = 0, settleT = 0, targetTop = 0;
    // A: 탭 이동 스크롤이 목표 위치에 도착하거나, 참가자가 화면을 만져 이동을 끊으면 그때 화면에 보이는 섹션을 셈(움직임이 아예 없으면 3초 뒤)
    const waitSettle = ms => { clearTimeout(settleT); settleT = setTimeout(() => { if (!run.pending) return; const target = run.tabSettled(); measure(target); }, ms); };
    const measure = settledTarget => {
      const settling = typeof settledTarget === "number";
      raf = 0; const k = 400 / vp.clientWidth; run.scroll((vp.scrollTop - lastTop) * k); lastTop = vp.scrollTop;
      if (v === "A" && !run.done) {
        const vr = vp.getBoundingClientRect(), tb = tabbar.getBoundingClientRect().bottom; let cur = -1;
        secEls.forEach((el, i) => { const r = el.getBoundingClientRect(); const vis = Math.max(0, Math.min(r.bottom, vr.bottom) - Math.max(r.top, vr.top)); run.sectionVisible(i, vis / vr.height, now(), settling ? (i === settledTarget ? "tab" : "after_tab") : undefined); if (r.top <= tb + 4) cur = i; });
        if (!run.pending) setActive(cur);
        else if (Math.abs(vp.scrollTop - targetTop) <= 2) waitSettle(0);   // 도착
        else waitSettle(1500);
        if (run.done) end();
      }
    };
    vp.addEventListener("scroll", () => measure(), { passive: true });
    ["touchstart", "wheel", "pointerdown"].forEach(ev => vp.addEventListener(ev, e => { if (run.pending && !(e.target.closest && e.target.closest(".tabbar"))) waitSettle(0); }, { passive: true }));   // 스크롤 이벤트마다 바로 잼(빠르게 넘겨도 지나간 섹션을 놓치지 않게)
    begin(); keep = sh.keep;
    if (live) { const u = live.ui || {}; if (v === "B" && u.tab) { contentArea.showTab(u.tab); setActive(u.tab); } vp.scrollTop = u.scroll || 0; lastTop = vp.scrollTop; }
    requestAnimationFrame(() => measure());
  }

  // ── 4-2. 과업 2: 예매 (EXP-001-T2) ──
  function runT2(live) {
    let keep = () => {};
    const v = S.group, run = new L.T2Run(v, (n, f) => { log("TASK-002", n, f); keep(); });
    const sh = taskShell("TASK-002", run, live, () => ({}));
    const { ph, end, begin } = sh;
    const now = () => performance.now();
    let vp = null, sheetEl = null, gestureHinted = false;
    const empty = where => (x, y) => run.tapEmpty(x, y, now(), where);
    const toast = msg => { const t = h("div", { class: "toast" }, msg); ph.append(t); setTimeout(() => t.remove(), 2200); };
    const after = () => { if (run.done) end(); };
    const backHs = { x: 10, y: 119, w: 28, h: 28, name: "뒤로", on: () => { const to = run.back(now()); if (to) render(to); } };
    // 선택 요약 바 — 두 시안 같은 위치(단계 헤더 바로 아래)·모양·문구. 항목 표시만 A '변경' / B '›'
    function bar() {
      const it = (key, label, val) => h("button", { class: "bar-item" + (val ? "" : " empty"), onclick: () => onBar(key) }, h("span", { class: "k" }, h("span", {}, label), h("span", { class: "aff" }, v === "A" ? "변경" : "›")), h("span", { class: "val" }, val || (key === "seat" ? "좌석 미선택" : "미선택")));   // 값은 줄이지 않고 다 보임 [2026-12-15 "말줄임표 형태로 옵션이 나오면 있는 의미가 없어"]
      return h("div", { class: "selbar" }, h("div", { class: "sb-t" }, "선택 정보"), h("div", { class: "sb-row" }, it("date", "날짜", run.sel.date), it("time", "회차", run.sel.time), it("seat", "좌석", run.sel.seat ? run.sel.seat.replace(/^(\d층)-(\d+)-(\d+)$/, "$1 $2열 $3번") : null)));
    }
    function onBar(key) {
      if (run.done) return;
      const r = run.barTap(key, now());
      if (r.type === "sheet") openSheet(r.item); else if (r.type === "go") render(r.to);
    }
    function render(id) {
      closeSheetEl();
      vp = h("div", { class: "viewport t2" });
      if (id === "SCR-20") vp.append(crop("SCR-20", 0, 1279, [{ x: 10, y: 1220, w: 185, h: 46, name: "예매하기", on: () => render(run.book(now())) }], empty("SCR-20")));
      else {
        const headImg = id === "SEAT" ? "SCR-25" : id;
        vp.append(crop(headImg, 0, 147, [backHs], empty(id + ":헤더")), bar());
        if (id === "SCR-21") vp.append(crop("SCR-21", 147, 723, [{ x: 50, y: 413, w: 44, h: 42, name: "20일", on: () => render(run.pickDate(now())) }], empty("SCR-21")));
        if (id === "SCR-22") vp.append(crop("SCR-22", 147, 723, [
          { x: 50, y: 413, w: 44, h: 42, name: "20일", on: () => run.click("SCR-22:20일", "date", now()) },
          { x: 0, y: 567, w: 400, h: 50, name: "14시", on: () => pick("14:00", "screen") },
          { x: 0, y: 617, w: 400, h: 50, name: "19시", on: () => pick("19:00", "screen") }], empty("SCR-22")));
        if (id === "SEAT") seatScreen();
        if (id === "SCR-28") vp.append(crop("SCR-28", 147, 723, [], empty("SCR-28")));
      }
      const old = ph.querySelector(".viewport"); if (old) old.remove(); ph.querySelectorAll(".legend").forEach(e => e.remove());
      ph.prepend(vp);
      if (id === "SEAT") ph.append(legend());
      after();   // 14시가 아닌 회차로 할인/쿠폰 도착 시 실패로 바로 끝남
    }
    function pick(time, via) {
      const prev = run.sel.time, to = run.pickTime(time, now(), via);
      if (run.done) return after();
      if (via === "sheet") { run.closeSheet(now(), "이 회차로 변경"); closeSheetEl(); }
      if (to) { render(to); if (prev && prev !== time) toast(`${time} 회차로 변경되었습니다`); }
    }
    function seatScreen() {
      vp.append(crop("SCR-25", 156, 44, [{ x: 330, y: 165, w: 59, h: 25, name: "다음단계", on: () => { const to = run.next(now()); if (to) render(to); else toast("좌석을 먼저 선택해 주세요"); } }], empty("SEAT:안내")));
      vp.append(seatBlock());
    }
    function seatBlock() {
      // 좌석 아래 '선택한 좌석·가격 / 좌석을 선택해 주세요' 상자는 두지 않음 — 선택 좌석은 위 선택 정보 바에 나옴 [2026-12-15 연구자 요청]
      const map = M.create({ time: run.sel.time || "14:00", selected: run.sel.seat,
        onSeat: (id, bk) => { run.seatTap(id, bk, now()); map.setSelected(run.sel.seat); ph.querySelectorAll(".selbar").forEach(b => b.replaceWith(bar())); },
        onZoom: z => { run.zoom(z, now()); gestureHinted = true; hint.remove(); } });
      const hint = h("div", { class: "pinch-hint", "aria-hidden": "true" }, h("span", {}));
      const wrap = h("div", { class: "map-wrap" }, map.el);
      if (!gestureHinted) { wrap.append(hint); setTimeout(() => hint.classList.add("fade"), 2000); setTimeout(() => hint.remove(), 2600); }
      return h("div", {}, wrap);
    }
    function legend() {
      const R = L.REMAIN[run.sel.time || "14:00"];
      return h("div", { class: "legend" }, Object.entries(L.GRADES).map(([k, g]) => h("div", { class: "lg" }, h("i", { style: { background: g.color } }), h("span", {}, `${g.name} ${g.price}`), h("b", {}, `잔여 ${R.grades[k]}석`))), h("div", { class: "lg" }, h("i", { style: { background: "#D3D6DB" } }), h("span", {}, "판매 완료")));
    }
    // ── IMP-T2-A 바텀시트 ──
    function closeSheetEl() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
    function openSheet(item) {
      closeSheetEl();
      const panel = h("div", { class: "sheet" + (item === "seat" ? " tall" : "") }, h("div", { class: "handle" }));
      const dim = h("div", { class: "dim", onclick: e => { if (e.target === dim) { run.closeSheet(now(), "바깥 눌러 닫기"); closeSheetEl(); } } }, panel);
      sheetEl = dim; ph.append(dim);
      if (item === "date") {
        panel.append(h("div", { class: "sh-t" }, "날짜 변경"), crop("SCR-21", 175, 330, [{ x: 50, y: 413, w: 44, h: 42, name: "20일", on: () => { run.pickDate(now()); run.switchSheet("time", now()); openSheet("time"); } }], empty("SHEET-date")));
      }
      if (item === "time") {
        let choice = run.sel.time;
        const rows = [["14:00", "14시 00분", "VIP석 27석, R석 97석"], ["19:00", "19시 00분", "VIP석 57석, R석 101석"]].map(([val, lb, rm]) => {
          const b = h("button", { class: "sh-row" + (val === choice ? " on" : ""), onclick: () => { choice = val; run.click("SHEET-time:" + val, "sheet_option", now()); rows.forEach(r => r.classList.toggle("on", r.dataset.v === choice)); } }, h("b", {}, lb), h("span", {}, rm), val === run.sel.time ? h("em", {}, "현재") : null);
          b.dataset.v = val; return b;
        });
        panel.append(h("div", { class: "sh-t" }, "회차 변경"), h("div", { class: "sh-s" }, run.sel.date || "12월 20일"), ...rows,
          h("p", { class: "sh-warn" }, "회차를 바꾸면 선택한 좌석은 초기화됩니다."),
          h("button", { class: "sh-ok", onclick: () => { if (choice) pick(choice, "sheet"); } }, "이 회차로 변경"));
      }
      if (item === "seat") {
        panel.append(h("div", { class: "sh-t" }, "좌석 변경"), seatBlock(), h("button", { class: "sh-ok", onclick: () => { run.closeSheet(now(), "선택 완료"); closeSheetEl(); render(run.screen); } }, "선택 완료"));
      }
    }
    begin(); keep = sh.keep; render(live ? run.screen : "SCR-20");
  }

  // ── 5. 종료·전송 ──
  async function finish() {
    stage("DONE");
    const status = h("p", {}, "기록을 보내는 중입니다…");
    const retry = h("button", { class: "btn", style: { display: "none" }, onclick: () => send() }, "다시 보내기");
    const COLS = ["seq", "study_id", "participant_id", "session_id", "task_id", "experiment_id", "variant_id", "prototype_version", "event_name", "event_ts", "elapsed_ms", "screen_id", "target_id", "data_origin", "consent_state", "extra"];
    const esc = v => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const dl = (name, text, type) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };
    page([h("h1", {}, "참여해 주셔서 감사합니다"), status, h("p", { class: "muted" }, "연구 담당자가 요청한 경우에만 아래 버튼으로 기록 파일을 받아 전달해 주세요.")],
      [retry, h("button", { class: "btn sub", onclick: () => dl(`ab_${pid}_${S.session}.csv`, "﻿" + [COLS.join(","), ...S.events.map(r => COLS.map(c => esc(r[c])).join(","))].join("\n"), "text/csv") }, "기록 파일 받기 (CSV)")]);
    async function send() {
      retry.style.display = "none"; status.textContent = "기록을 보내는 중입니다…";
      const r = await flush();
      if (r === "ok") status.textContent = "기록이 전송되었습니다. 이제 창을 닫아도 됩니다.";
      else if (r === "no_endpoint") status.textContent = "전송 주소가 설정되지 않아 이 기기에만 저장되었습니다. 아래 버튼으로 기록 파일을 받아 연구 담당자에게 전달해 주세요.";
      else { status.textContent = "전송에 실패했습니다. 인터넷 연결을 확인하고 다시 보내기를 눌러 주세요."; retry.style.display = "block"; }
    }
    send();
  }

  intro();
})();
