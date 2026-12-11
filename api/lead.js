// Vercel serverless function: saytdagi arizani Telegram guruhga yuboradi.
// Vercel → Project → Settings → Environment Variables ga ikkita qiymat qo'shing:
//   TELEGRAM_BOT_TOKEN — @BotFather bergan token
//   TELEGRAM_CHAT_ID   — guruh ID raqami (odatda -100 bilan boshlanadi)

const hits = new Map(); // oddiy spam himoyasi: bitta IP dan daqiqasiga 5 tadan ko'p emas

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(500).json({ ok: false, error: 'not_configured' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 5) return res.status(429).json({ ok: false, error: 'too_many' });
  recent.push(now);
  hits.set(ip, recent);

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  // Honeypot: odam ko'rmaydigan maydon to'ldirilgan bo'lsa, bu bot. Jim qabul qilamiz.
  if (body.website) return res.status(200).json({ ok: true });

  const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const name = clean(body.name, 80);
  const phone = clean(body.phone, 30);
  const niche = clean(body.niche, 120);
  const tariff = clean(body.tariff, 40);
  const lang = clean(body.lang, 4).toUpperCase();
  const page = clean(body.page, 200);

  const digits = phone.replace(/\D/g, '');
  if (!name) return res.status(400).json({ ok: false, error: 'name' });
  if (digits.length < 9 || digits.length > 15) return res.status(400).json({ ok: false, error: 'phone' });

  const time = new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' });
  const lines = [
    '🔥 <b>Yangi ariza — portfolio sayt</b>',
    '',
    '👤 Ism: ' + esc(name),
    '📞 Telefon: ' + esc(phone),
    tariff ? '💳 Tarif: ' + esc(tariff) : null,
    niche ? '💼 Soha / izoh: ' + esc(niche) : null,
    lang ? '🌐 Til: ' + esc(lang) : null,
    '🕒 ' + esc(time),
    page ? '🔗 ' + esc(page) : null,
  ].filter((l) => l !== null);

  const send = async (id) => {
    const r = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: id, text: lines.join('\n'), parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    return r.json().catch(() => ({ ok: false }));
  };

  try {
    let data = await send(chatId);
    // Guruh supergroup'ga aylangan bo'lsa, Telegram yangi ID'ni aytadi
    if (!data.ok && data.parameters && data.parameters.migrate_to_chat_id) {
      data = await send(data.parameters.migrate_to_chat_id);
    }
    // Supergroup ID'si -100 bilan boshlanadi: oddiy ID ishlamasa shuni sinaymiz
    if (!data.ok && /^-\d+$/.test(chatId) && !chatId.startsWith('-100')) {
      data = await send('-100' + chatId.slice(1));
    }
    if (!data.ok) return res.status(502).json({ ok: false, error: 'telegram' });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'telegram' });
  }

  return res.status(200).json({ ok: true });
};
