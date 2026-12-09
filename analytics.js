(() => {
  // Номер счётчика Яндекс.Метрики. Пока пусто — код не загружает tag.js.
  const METRIKA_ID = '114981819';

  if (!METRIKA_ID) return;

  window.ym = window.ym || function () {
    (window.ym.a = window.ym.a || []).push(arguments);
  };
  window.ym.l = Date.now();

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://mc.yandex.ru/metrika/tag.js';
  document.head.appendChild(tag);

  window.ym(METRIKA_ID, 'init', {
    clickmap: true,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: true
  });

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    let goal = '';
    if (href.includes('denyak-win-x64.zip')) goal = 'download';
    else if (href.includes('t.me/denyak_app')) goal = 'telegram';
    else if (href.includes('boosty.to')) goal = 'boosty';
    if (goal) window.ym(METRIKA_ID, 'reachGoal', goal);
  }, true);
})();
