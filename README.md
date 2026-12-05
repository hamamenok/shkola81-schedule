# Расписание школы №81

Мобильное веб-приложение с расписанием школы №81 (Нижний Тагил). Источник данных —
Telegram-канал [@shkila81](https://t.me/shkila81). Приложение ничего не придумывает:
показываются только те расписания и изменения, которые опубликовала школа.

- Сайт: https://shkola81-schedule.pages.dev
- Зеркало (GitHub Pages): https://hamamenok.github.io/shkola81-schedule/
- API: https://shkola81-schedule-worker.morennoaroslav.workers.dev/api/schedule

> Зеркало нужно на случай, если провайдер блокирует домены Cloudflare.
> Оно полностью статическое: GitHub Action каждые 20 минут забирает публикации
> из Telegram, скачивает фото расписания и кладёт всё в `data/` зеркала.

## Возможности

- Лента расписаний с группировкой по дате: одна карточка на день, переключатель
  «Расписание / Изменения».
- Просмотр фото расписания на весь экран с масштабированием.
- Виджет текущего урока: звонки 1–8, обратный отсчёт и прогресс.
- Настройки: системная / светлая / тёмная тема, пять акцентных цветов,
  уменьшение анимаций, обновление и очистка кэша, раздел «О приложении».
- PWA: установка на телефон, офлайн-кэш, автоматическое обновление данных.
- Android-приложение: APK можно скачать прямо с сайта — `download/Raspisanie81.apk`.

## Структура

- `web/` — статическое приложение (HTML, CSS, JS, manifest, service worker, иконки).
- `worker/` — Cloudflare Worker, который парсит Telegram-канал и отдаёт JSON API.
- `worker/src/parser.js` — общий парсер публикаций Telegram (воркер и зеркало).
- `scripts/fetch-schedule.mjs` — сборка снимка расписания и кэш фото для зеркала.
- `shkola81-android/` — Android-клиент.
- `.github/workflows/deploy.yml` — деплой Worker и Pages при push в `main`.
- `.github/workflows/pages.yml` — зеркало на GitHub Pages, обновляется по расписанию.

## Локальный запуск

Любой статический сервер в папке `web`, например:

```powershell
npx serve web
```

Приложение обращается к опубликованному API, поэтому отдельный запуск Worker
нужен только при изменении парсера.

## Деплой

Push в `main` запускает GitHub Actions. В настройках репозитория должны быть секреты:

- `CLOUDFLARE_API_TOKEN` — токен с правами Cloudflare Pages и Workers Scripts.
- `CLOUDFLARE_ACCOUNT_ID` — идентификатор аккаунта Cloudflare.

Зеркало на GitHub Pages настраивается без секретов: `Settings → Pages → Source:
GitHub Actions`. Cron-запуск `Deploy mirror to GitHub Pages` обновляет данные.
Фото расписания скачиваются в кэш Actions и раздаются с того же домена, поэтому
зеркало не зависит от доступности `telesco.pe`. GitHub отключает cron после
60 дней без коммитов — если зеркало перестанет обновляться, достаточно любого
push в `main`. Снимок расписания для Cloudflare Pages (`data/schedule.json`)
собирается тем же скриптом при деплое и используется как резерв, если API
недоступен.

Подробности по Cloudflare — в [CLOUDFLARE_SETUP.md](CLOUDFLARE_SETUP.md).
