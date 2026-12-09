// January practice announcement: reveal the application link at the announced JST time.
(() => {
  'use strict';
  const opensAt = Date.parse('2026-12-09T20:00:00+09:00');
  const update = () => {
    const open = Date.now() >= opensAt;
    document.querySelectorAll('[data-diving-reception-status]').forEach(el => {
      el.textContent = open ? '公式LINEで申込受付中（開催は人数・コース確保後に確定）' : '12月9日（水）20:00から公式LINEで受付開始';
    });
    document.querySelectorAll('[data-diving-reception-open]').forEach(el => { el.hidden = !open; });
    document.querySelectorAll('[data-diving-reception-pending]').forEach(el => { el.hidden = open; });
    if (open) clearInterval(timer);
  };
  const timer = setInterval(update, 15000);
  update();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
})();
