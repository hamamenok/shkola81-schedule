const CHANNEL = 'shkila81';
const TELEGRAM_URL = `https://t.me/s/${CHANNEL}`;
const CACHE_SECONDS = 240;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const WEEKDAYS = [
  'Воскресенье', 'Понедельник', 'Вторник', 'Среда',
  'Четверг', 'Пятница', 'Суббота',
];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === '/api/schedule' || url.pathname === '/api/schedule/') {
      return handleSchedule(ctx);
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

async function handleSchedule(ctx) {
  const cacheKey = new Request('https://shkola81-cache.internal/api/schedule', {
    method: 'GET',
  });

  let cache = null;
  let cached = null;

  try {
    cache = caches.default;
    cached = await cache.match(cacheKey);
  } catch (error) {
    // Кэш Cloudflare может быть недоступен — работаем без него.
  }

  const cachedAt = Number(cached?.headers.get('x-cached-at') || 0);

  if (cached && Date.now() - cachedAt < CACHE_SECONDS * 1000) {
    return cached;
  }

  try {
    const tgRes = await fetch(TELEGRAM_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
      },
      cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
    });

    if (!tgRes.ok) {
      throw new Error(`Telegram responded with ${tgRes.status}`);
    }

    const html = await tgRes.text();
    const items = parseTelegramHtml(html);
    const response = json(items, 200, {
      'Cache-Control': `public, max-age=${CACHE_SECONDS}, s-maxage=${CACHE_SECONDS}`,
      'x-cached-at': String(Date.now()),
    });

    if (ctx?.waitUntil && cache) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
    }

    return response;
  } catch (error) {
    // Если Telegram временно недоступен, лучше отдать прошлый ответ, чем ошибку.
    if (cached) return cached;

    return json({
      error: 'Не удалось получить расписание из Telegram',
      details: error instanceof Error ? error.message : String(error),
    }, 502);
  }
}

function parseTelegramHtml(html) {
  const items = [];
  const seen = new Set();
  const chunks = html.split('data-post="');

  for (let index = 1; index < chunks.length; index += 1) {
    let chunk = chunks[index];
    const next = chunk.indexOf('data-post="');
    if (next > 0) chunk = chunk.substring(0, next);

    const quote = chunk.indexOf('"');
    if (quote <= 0) continue;

    const postId = chunk.substring(0, quote);
    const numericId = postId.split('/').pop();
    if (!numericId || seen.has(numericId)) continue;

    const text = extractText(chunk);
    if (!isSchedule(text)) continue;

    const photos = extractPhotos(chunk);
    if (!photos.length) continue;

    const title = cleanTitle(text) || 'Расписание';
    const target = parseTargetDate(title);
    const publishedAt = extractDateTime(chunk);

    seen.add(numericId);
    items.push({
      id: numericId,
      title,
      imageUrl: photos[0],
      postUrl: `https://t.me/${CHANNEL}/${numericId}`,
      publishedAt,
      targetDate: target ? target.iso : null,
      weekday: target ? target.weekday : null,
      isChange: /изменени/i.test(title),
    });
  }

  return items;
}

function isSchedule(text) {
  if (!text) return false;
  return /расписан/i.test(text) || /#расписание/i.test(text);
}

function extractText(chunk) {
  const marker = chunk.indexOf('tgme_widget_message_text');
  if (marker < 0) return '';

  const tagEnd = chunk.indexOf('>', marker);
  if (tagEnd < 0) return '';

  let end = chunk.indexOf('</div>', tagEnd);
  if (end < 0) end = Math.min(chunk.length, tagEnd + 1200);

  return decodeEntities(stripTags(chunk.substring(tagEnd + 1, end)));
}

function stripTags(value) {
  return value.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ');
}

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function cleanTitle(text) {
  return text
    .replace(/#[^\s#]+/g, ' ')
    .replace(/@[A-Za-z0-9_]+/g, ' ')
    .replace(/\[Photo\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[•·|\-–—\s]+/, '')
    .slice(0, 180)
    .trim();
}

function parseTargetDate(title) {
  const match = /(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/.exec(title);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    iso: `${year}-${pad(month)}-${pad(day)}`,
    weekday: WEEKDAYS[date.getUTCDay()],
  };
}

function extractDateTime(chunk) {
  const match = /datetime="([^"]+)"/.exec(chunk);
  return match ? match[1] : null;
}

function extractPhotos(chunk) {
  const photos = [];
  const seen = new Set();

  const add = (raw) => {
    const url = decodeEntities(raw)
      .replace(/\\\//g, '/')
      .replace(/\\u0026/g, '&')
      .trim();

    if (/^https?:\/\//i.test(url) && !seen.has(url)) {
      seen.add(url);
      photos.push(url);
    }
  };

  const background = /background-image\s*:\s*url\((['"]?)([^'")]+)\1\)/gi;
  let match;
  while ((match = background.exec(chunk)) !== null) add(match[2]);

  if (!photos.length) {
    const image = /<img[^>]+src="([^"]+)"/gi;
    while ((match = image.exec(chunk)) !== null) add(match[1]);
  }

  return photos;
}

function pad(value) {
  return String(value).padStart(2, '0');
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
