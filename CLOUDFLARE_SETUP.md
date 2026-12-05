# Настройка автодеплоя и привязки домена через Cloudflare

В этом проекте настроены **Cloudflare Pages** (для веб-интерфейса и PWA расписания) и **Cloudflare Workers** (для бэкенд-прокси и работы с RSS Telegram-канала `@shkila81`), а также **GitHub Actions CI/CD** для автоматического деплоя при каждом коммите в ветку `main`.

---

## 1. Проверка конфигурации проекта

1. **Веб-клиент (`web/`)**:
   - `index.html` — главная страница.
   - `style.css` — стили (адаптивная сетка, модальное окно просмотра изображений).
   - `app.js` — загрузка и парсинг RSS-потока расписаний, отображение карточек с картинками из Telegram.
   - `manifest.json` — конфигурация PWA (установка как приложение на телефон/ПК).

2. **Воркер (`worker/`)**:
   - `worker/src/index.js` — Cloudflare Worker, который проксирует запросы к расписанию и добавляет CORS заголовки.
   - `worker/wrangler.toml` — конфиг Cloudflare Worker.

3. **CI/CD (`.github/workflows/deploy.yml`)**:
   - Автоматически собирает и деплоит Worker и Pages через GitHub Actions при пуше в `main`.

---

## 2. Пошаговая инструкция по настройке Cloudflare и привязке домена

### Шаг 1: Получение токена и ID аккаунта в Cloudflare
1. Войдите в свой аккаунт [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Перейдите в **My Profile** -> **API Tokens** и создайте новый токен (Custom Token) с правами:
   - Account -> Cloudflare Pages -> Edit
   - Account -> Workers Scripts -> Edit
3. Скопируйте созданный **API Token**.
4. Скопируйте **Account ID** (находится на главной странице вашей панели справа вверху или в URL дашборда).

### Шаг 2: Настройка секретов в GitHub
1. Перейдите в ваш репозиторий на GitHub: **Settings** -> **Secrets and variables** -> **Actions**.
2. Добавьте два секретных ключа:
   - `CLOUDFLARE_API_TOKEN` — ваш API-токен Cloudflare.
   - `CLOUDFLARE_ACCOUNT_ID` — ваш ID аккаунта Cloudflare.

### Шаг 3: Привязка собственного домена в Cloudflare
1. **Добавление домена в Cloudflare**:
   - Если ваш домен (например, `shkola81.ru` или `schedule.ru`) ещё не управляется Cloudflare, добавьте его в свой аккаунт Cloudflare и смените NS-серверы у вашего регистратора на указанные Cloudflare.
2. **Привязка домена к Cloudflare Pages**:
   - В панели Cloudflare перейдите в **Workers & Pages** -> **shkola81-schedule** -> **Custom domains**.
   - Нажмите **Set up a custom domain** и введите ваш домен или поддомен (например, `schedule.shkola81.ru` или `rasp.ru`).
   - Cloudflare автоматически создаст необходимые DNS-записи и SSL-сертификаты.
3. **Привязка домена к Cloudflare Worker (опционально для API)**:
   - В разделе **Workers & Pages** -> **shkola81-schedule-worker** -> **Settings** -> **Triggers** -> **Custom Domains** добавьте домен (например, `api.shkola81.ru`).

---

## 3. Проверка работоспособности
После пуша в ветку `main` GitHub Actions автоматически выполнит деплой. Вы сможете открыть ваш сайт по настроенному домену, просматривать актуальное расписание школы №81 в удобном веб-интерфейсе и устанавливать его как PWA на любое устройство.
