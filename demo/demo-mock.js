(() => {
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const db = {
    tx: clone(DEMO_TX),
    settings: { ...DEMO_STATE.settings },
    balances: { ...DEMO_STATE.balances }
  };

  const byName = (name, type) => DEMO_STATE.categories.find((c) => c.name === name && c.type === type);
  const defaultAccount = () => DEMO_STATE.accounts.find((a) => a.id === db.settings.defaultAccountId) || DEMO_STATE.accounts[0];
  const otherAccount = () => DEMO_STATE.accounts.find((a) => a.id !== defaultAccount()?.id) || defaultAccount();
  const defaultMember = () => db.settings.defaultMemberId || DEMO_STATE.members[0]?.id || null;

  function applyBalance(tx, sign) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'expense') db.balances[tx.accountId] = Number(db.balances[tx.accountId] || 0) - sign * amount;
    else if (tx.type === 'income') db.balances[tx.accountId] = Number(db.balances[tx.accountId] || 0) + sign * amount;
    else if (tx.type === 'transfer') {
      db.balances[tx.accountId] = Number(db.balances[tx.accountId] || 0) - sign * amount;
      db.balances[tx.toAccountId] = Number(db.balances[tx.toAccountId] || 0) + sign * amount;
    }
  }

  function statePayload() {
    const categoryUsage = {};
    const accountUsage = {};
    const memberUsage = {};
    for (const t of db.tx) {
      if (t.categoryId) categoryUsage[t.categoryId] = (categoryUsage[t.categoryId] || 0) + 1;
      accountUsage[t.accountId] = (accountUsage[t.accountId] || 0) + 1;
      if (t.memberId) memberUsage[t.memberId] = (memberUsage[t.memberId] || 0) + 1;
    }
    return {
      ...clone(DEMO_STATE),
      settings: { ...db.settings },
      balances: { ...db.balances },
      categoryUsage,
      accountUsage,
      memberUsage,
      transactionCount: db.tx.length,
      version: '0.1.5'
    };
  }

  function json(data, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  function parseBody(init) {
    try { return JSON.parse(init?.body || '{}'); } catch { return {}; }
  }

  const categoryRules = [
    ['Продукты', ['продукт', 'пятёроч', 'лент', 'магнит', 'озон', 'перекрёст']],
    ['Транспорт', ['такси', 'бензин', 'транспорт', 'метро', 'автобус']],
    ['Кафе и рестораны', ['кафе', 'обед', 'ужин', 'ресторан', 'доставка', 'кофе']],
    ['Здоровье', ['аптек', 'лекарств', 'врач', 'клиник']],
    ['Одежда', ['одежд', 'кроссовк', 'обувь']],
    ['Связь и интернет', ['интернет', 'связь', 'подписк', 'мобильн']],
    ['Жильё', ['жиль', 'аренд', 'квартир', 'коммунал']]
  ];

  function findCategoryName(text) {
    const lower = text.toLowerCase();
    for (const [name, words] of categoryRules) {
      if (words.some((word) => lower.includes(word))) return name;
    }
    return null;
  }

  function dateFromText(text) {
    const lower = text.toLowerCase();
    if (lower.includes('вчера')) {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return today();
  }

  function parseText(text) {
    const value = String(text || '').trim();
    if (!value) return { items: [], reply: 'Напишите, что купили. Например: «продукты 2450, такси 380».', usedAi: false };
    const isTransfer = /перев[её]л|перевод/i.test(value);
    const isIncome = /зарплат|аванс|доход|кэшб[эе]к/i.test(value);
    const segments = value.split(/,|\s+и\s+/i).map((s) => s.trim()).filter(Boolean);
    const items = [];

    for (const segment of segments) {
      const numbers = segment.match(/\d[\d\s]*/g) || [];
      for (const raw of numbers) {
        const amount = Number(raw.replace(/\s/g, '').replace(',', '.'));
        if (!amount || amount <= 0) continue;
        if (isTransfer) {
          items.push({
            type: 'transfer', amount, date: dateFromText(value),
            categoryId: null, categoryName: '', accountId: defaultAccount()?.id || '',
            toAccountId: otherAccount()?.id || '', memberId: defaultMember(), comment: 'перевод'
          });
        } else if (isIncome) {
          const cat = byName('Зарплата', 'income') || byName('Прочее', 'income') || DEMO_STATE.categories.find((c) => c.type === 'income');
          items.push({
            type: 'income', amount, date: dateFromText(value),
            categoryId: cat?.id || null, categoryName: cat?.name || '', accountId: defaultAccount()?.id || '',
            toAccountId: null, memberId: defaultMember(), comment: segment.replace(/[\d\s]/g, '').replace(/^[,\s]+/, '') || ''
          });
        } else {
          const name = findCategoryName(segment) || 'Другое';
          const cat = byName(name, 'expense') || byName('Другое', 'expense') || DEMO_STATE.categories.find((c) => c.type === 'expense');
          items.push({
            type: 'expense', amount, date: dateFromText(value),
            categoryId: cat?.id || null, categoryName: cat?.name || '', accountId: defaultAccount()?.id || '',
            toAccountId: null, memberId: defaultMember(),
            comment: segment.replace(/[\d\s]/g, '').replace(/^[,\s]+/, '').replace(/[.,]$/, '') || ''
          });
        }
        if (items.length >= 3) break;
      }
      if (items.length >= 3) break;
    }

    if (!items.length) return { items: [], reply: 'Демо: не нашёл сумму. В демо попробуйте: «продукты 2450, такси 380».', usedAi: false };
    return {
      items,
      reply: `Демо-разбор: добавлю ${items.length} ${items.length === 1 ? 'операцию' : items.length < 5 ? 'операции' : 'операций'}.`,
      usedAi: true
    };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const path = url.pathname;
    if (!path.startsWith('/api/')) return realFetch(input, init);
    const method = String(init.method || 'GET').toUpperCase();

    if (path === '/api/state' && method === 'GET') return json(statePayload());
    if (path === '/api/device-settings') {
      if (method === 'GET') return json(DEMO_DEVICE);
      if (method === 'PUT') {
        Object.assign(db.settings, parseBody(init));
        return json({ settings: { ...db.settings }, device: 'demo' });
      }
    }
    if (path === '/api/network') return json({ links: [], qr: '', primary: '', local: location.origin, tokenRequired: false });
    if (path === '/api/ai/models') return json([
      { name: 'qwen2.5:3b-instruct', parameterSize: '3B', size: 2 * 1024 * 1024 * 1024 },
      { name: 'qwen2.5:7b-instruct', parameterSize: '7B', size: 4.5 * 1024 * 1024 * 1024 }
    ]);
    if (path === '/api/ai/test') return json({ reply: 'Демо: модель отвечает. В приложении здесь будет ваша Ollama или API.', elapsedMs: 800 });
    if (path === '/api/ai/parse' && method === 'POST') {
      const parsed = parseText(parseBody(init).text);
      return json({ ...parsed, rawResponse: 'Демо-ответ', elapsedMs: 900 });
    }

    if (path === '/api/transactions' && method === 'GET') return json(clone(db.tx));
    if (path === '/api/transactions' && method === 'POST') {
      const body = parseBody(init);
      const tx = { ...body, id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: body.source || 'manual' };
      db.tx.push(tx); applyBalance(tx, 1);
      return json(tx);
    }
    if (path === '/api/transactions/bulk' && method === 'POST') {
      const items = parseBody(init).items || [];
      for (const item of items) {
        const tx = { ...item, id: crypto.randomUUID(), createdAt: new Date().toISOString(), source: item.source || 'manual' };
        db.tx.push(tx); applyBalance(tx, 1);
      }
      return json({ added: items.length });
    }
    if (path === '/api/transactions/bulk-delete' && method === 'POST') {
      const ids = new Set(parseBody(init).ids || []);
      for (const tx of db.tx.filter((t) => ids.has(t.id))) applyBalance(tx, -1);
      db.tx = db.tx.filter((t) => !ids.has(t.id));
      return json({ removed: ids.size });
    }
    if (path === '/api/transactions/clear' && method === 'POST') {
      db.tx = [];
      return json({ ok: true });
    }
    const match = path.match(/^\/api\/transactions\/([^/]+)$/);
    if (match) {
      const id = match[1];
      const index = db.tx.findIndex((t) => t.id === id);
      if (method === 'DELETE') {
        if (index >= 0) { applyBalance(db.tx[index], -1); db.tx.splice(index, 1); }
        return json({ ok: true });
      }
      if (method === 'PUT' && index >= 0) {
        applyBalance(db.tx[index], -1);
        const updated = { ...db.tx[index], ...parseBody(init) };
        db.tx[index] = updated; applyBalance(updated, 1);
        return json(updated);
      }
    }

    if (method === 'GET') return json({});
    return json({ ok: true });
  };

  document.addEventListener('DOMContentLoaded', () => {
    const badge = document.createElement('div');
    badge.className = 'demo-badge';
    badge.innerHTML = '<b>Демо</b><span>данные не сохраняются</span>' +
      '<a class="demo-home" href="https://denyak.ru/" aria-label="На главную страницу Деняк">' +
      '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>' +
      '<span>На главную</span></a>' +
      '<button type="button">Сбросить</button>';
    badge.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(badge);
  });
})();
