import { access, copyFile, cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTelegramHtml } from '../worker/src/parser.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TELEGRAM_URL = 'https://t.me/s/shkila81';
const ATTEMPTS = 3;
const TIMEOUT_MS = 20000;
const IMAGE_CONCURRENCY = 4;

const args = process.argv.slice(2);

function argValue(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
}

const siteDir = argValue('--site');
const inputFile = argValue('--input');
const imageCacheDir = argValue('--images');
const outFile = siteDir
  ? path.resolve(siteDir, 'data/schedule.json')
  : path.resolve(argValue('--out') || path.join(ROOT, 'web/data/schedule.json'));

async function fetchTelegram() {
  let lastError = null;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(TELEGRAM_URL, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Telegram responded with ${response.status}`);
      }

      return await response.text();
    } catch (error) {
      lastError = error;
      console.warn(`attempt ${attempt}/${ATTEMPTS} failed: ${error.message}`);
      if (attempt < ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('Telegram is unreachable');
}

async function readPayload() {
  if (inputFile) {
    return JSON.parse(await readFile(path.resolve(inputFile), 'utf8'));
  }

  const html = await fetchTelegram();
  const items = parseTelegramHtml(html);

  if (!items.length) {
    throw new Error('Telegram returned no schedule posts');
  }

  return {
    generatedAt: new Date().toISOString(),
    source: TELEGRAM_URL,
    items,
  };
}

function imageFileName(item) {
  const match = /\.(jpe?g|png|webp)(?:[?#]|$)/i.exec(String(item.imageUrl || ''));
  const ext = match ? match[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
  return `${item.id}.${ext}`;
}

async function downloadImage(url, target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`image responded with ${response.status}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1000) {
      throw new Error(`image is too small (${buffer.length} bytes)`);
    }

    await writeFile(target, buffer);
  } finally {
    clearTimeout(timer);
  }
}

async function cacheImages(items) {
  if (!imageCacheDir) return [];

  const cacheDir = path.resolve(imageCacheDir);
  await mkdir(cacheDir, { recursive: true });

  const names = [];
  const queue = [...items];

  async function worker() {
    while (queue.length) {
      const item = queue.shift();
      const name = imageFileName(item);
      const target = path.join(cacheDir, name);
      const originalUrl = item.imageUrl;

      try {
        await access(target);
      } catch (error) {
        try {
          await downloadImage(originalUrl, target);
          console.log(`image: ${name}`);
        } catch (downloadError) {
          console.warn(`image ${item.id} skipped: ${downloadError.message}`);
          continue;
        }
      }

      item.imageUrl = `data/images/${name}`;
      names.push(name);
    }
  }

  await Promise.all(Array.from({ length: IMAGE_CONCURRENCY }, worker));
  return names;
}

async function main() {
  const payload = await readPayload();
  const names = await cacheImages(payload.items);

  if (siteDir) {
    await cp(path.join(ROOT, 'web'), path.resolve(siteDir), { recursive: true });

    if (names.length) {
      const targetDir = path.resolve(siteDir, 'data/images');
      await mkdir(targetDir, { recursive: true });
      await Promise.all(names.map((name) => copyFile(
        path.join(path.resolve(imageCacheDir), name),
        path.join(targetDir, name),
      )));
    }
  }

  await mkdir(path.dirname(outFile), { recursive: true });
  const tempFile = `${outFile}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await rename(tempFile, outFile);

  const posts = payload.items.length;
  const local = payload.items.filter((item) => String(item.imageUrl).startsWith('data/images/')).length;

  console.log(`schedule: ${posts} posts, ${local} local images`);
  console.log(`written: ${outFile}`);
  console.log(`latest: ${payload.items[posts - 1].targetDate || 'без даты'}`);
}

main().catch((error) => {
  console.error(`schedule build failed: ${error.message}`);
  process.exitCode = 1;
});
