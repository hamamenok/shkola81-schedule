import { cp, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTelegramHtml } from '../worker/src/parser.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TELEGRAM_URL = 'https://t.me/s/shkila81';
const ATTEMPTS = 3;
const TIMEOUT_MS = 20000;

const args = process.argv.slice(2);

function argValue(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
}

const siteDir = argValue('--site');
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

async function main() {
  if (siteDir) {
    await cp(path.join(ROOT, 'web'), path.resolve(siteDir), { recursive: true });
  }

  const html = await fetchTelegram();
  const items = parseTelegramHtml(html);

  if (!items.length) {
    throw new Error('Telegram returned no schedule posts');
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    source: TELEGRAM_URL,
    items,
  };

  await mkdir(path.dirname(outFile), { recursive: true });
  const tempFile = `${outFile}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await rename(tempFile, outFile);

  console.log(`schedule: ${items.length} posts, ${Math.round(JSON.stringify(payload).length / 1024)} KB`);
  console.log(`written: ${outFile}`);
  console.log(`latest: ${items[items.length - 1].targetDate || 'без даты'}`);
}

main().catch((error) => {
  console.error(`schedule build failed: ${error.message}`);
  process.exitCode = 1;
});
