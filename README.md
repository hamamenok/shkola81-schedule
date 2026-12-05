# Расписание школы №81

Android-приложение с расписанием школы №81 (Нижний Тагил). Источник данных —
Telegram-канал [@shkila81](https://t.me/shkila81). Приложение ничего не придумывает:
показываются только те расписания и изменения, которые опубликовала школа.

- **Скачать приложение:** https://github.com/hamamenok/shkola81-schedule/releases/download/app/Raspisanie81.apk
- **Все релизы:** https://github.com/hamamenok/shkola81-schedule/releases
- **Данные расписания:** https://github.com/hamamenok/shkola81-schedule/releases/download/data/schedule.json

Сайт и Cloudflare больше не используются: проект полностью переведён на приложение.

## Как это работает

GitHub Action каждые 20 минут забирает публикации из Telegram, скачивает фотографии
расписания и публикует снимок в релиз `data` (JSON + изображения). Приложение при
запуске загружает этот снимок, поэтому работает в сетях, где Telegram заблокирован.
Если GitHub недоступен, приложение пробует прямую веб-версию канала и RSS-мост.

## Возможности

- Список расписаний: день недели, дата, время публикации, метки «Сегодня» / «Завтра».
- Полноэкранный просмотр фото с зумом, перетаскиванием и двойным тапом.
- Кэш в памяти и на диске — открытые фото доступны и без интернета.
- Автообновление при запуске и при возврате в приложение (если данным больше 30 минут).
- Ручное обновление кнопкой и кнопка «Поделиться» со ссылкой на публикацию.

## Структура

- `shkola81-android/` — Android-клиент (сборка без Gradle, см. его README).
- `scripts/fetch-schedule.mjs` — сборка снимка расписания и кэш фото для релиза.
- `scripts/telegram-parser.js` — парсер публикаций Telegram.
- `.github/workflows/publish.yml` — публикация данных и APK в GitHub Releases.
- `dist/Raspisanie81.apk` — актуальный APK, который workflow загружает в релиз `app`.

## Сборка приложения

Требуются Android SDK (build-tools 36, platform android-35) и JDK из Android Studio.

```powershell
powershell -ExecutionPolicy Bypass -File .\shkola81-android\build.ps1
```

Готовый `Raspisanie81.apk` появится в `shkola81-android/`. Скопируйте его в
`dist/Raspisanie81.apk` и сделайте push в `main` — workflow обновит релиз `app`.
Подробности и обход проблемы с кириллицей в пути — в
[shkola81-android/README.md](shkola81-android/README.md).

## Обновление данных

Push в `main` или cron-запуск workflow `Publish schedule data and app` обновляет
релиз `data`. GitHub отключает cron после 60 дней без коммитов — если данные
перестанут обновляться, достаточно любого push в `main`.
