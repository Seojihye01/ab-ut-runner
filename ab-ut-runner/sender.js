// 기록 전송 큐 — 기준선 ut-app/sender.js(1.6, 중복 전송 수정판)와 같은 방식.
// A/B 런너 추가: 새로고침 뒤 이어하기를 위해 시작 위치(startSent)와 전송 성공 알림(onSent)을 받는다.
(function (root) {
  function createSender(events, endpoint, post, startSent = 0, onSent = () => {}) {
    let sent = startSent, chain = Promise.resolve();
    async function sendPending() {
      if (!endpoint) return "no_endpoint";
      const end = events.length; if (end <= sent) return "ok";
      try { await post(events.slice(sent, end)); sent = end; onSent(sent); return "ok"; }
      catch (e) { return "error"; }
    }
    function flush() { const p = chain.then(sendPending); chain = p.catch(() => {}); return p; }
    return { flush, get sent() { return sent; } };
  }
  const api = { createSender };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.UT_SENDER = api;
})(typeof window !== "undefined" ? window : globalThis);
