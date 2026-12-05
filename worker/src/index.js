import { parseTelegramHtml } from './parser.js';

const CHANNEL = 'shkila81';
const TELEGRAM_URL = `https://t.me/s/${CHANNEL}`;
const CACHE_SECONDS = 240;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/api/schedule' || url.pathname === '/api/schedule/') {
      return handleSchedule();
    }

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({
        ok: true,
        channel: CHANNEL,
        endpoint: '/api/schedule',
      });
    }

    return json({ error: 'Not found' }, 404);
  },
};

async function handleSchedule() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    let tgRes;

    try {
      tgRes = await fetch(TELEGRAM_URL, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
        },
        signal: controller.signal,
        cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!tgRes.ok) {
      throw new Error(`Telegram responded with ${tgRes.status}`);
    }

    const html = await tgRes.text();
    const items = parseTelegramHtml(html);

    return json(items, 200, {
      'Cache-Control': `public, max-age=120, s-maxage=${CACHE_SECONDS}`,
    });
  } catch (error) {
    return json({
      error: 'Не удалось получить расписание из Telegram',
      details: error instanceof Error ? error.message : String(error),
    }, 502);
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}
