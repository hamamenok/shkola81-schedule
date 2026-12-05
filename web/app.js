(() => {
  'use strict';

  const WORKER_API = 'https://shkola81-schedule-worker.morennoaroslav.workers.dev/api/schedule';
  const STATIC_API = 'data/schedule.json';
  // Зеркало: статический JSON на том же origin быстрее и не зависит от Worker.
  const IS_MIRROR = /\.github\.io$|\.is-a\.dev$/i.test(window.location.hostname);
  const API_SOURCES = IS_MIRROR ? [STATIC_API, WORKER_API] : [WORKER_API, STATIC_API];
  const CACHE_KEY = 'shkola81_schedule_cache_v4';
  const THEME_KEY = 'shkola81_theme';
  const ACCENT_KEY = 'shkola81_accent';
  const MOTION_KEY = 'shkola81_motion';
  const CLASS_KEY = 'shkola81_class';
  const ALL_DATES_KEY = 'shkola81_all_dates';
  const SCHOOL_TZ = 'Asia/Yekaterinburg';
  const AUTO_REFRESH_MS = 30 * 60 * 1000;
  const CHANNEL_URL = 'https://t.me/shkila81';

  const ACCENTS = ['blue', 'violet', 'green', 'orange', 'rose'];

  /*
   * Классы школы и положение их колонок на фото-таблице расписания.
   * Проценты — центр колонки по ширине снимка. Одно фото содержит все
   * классы, поэтому выбранный класс показывается крупнее и по центру.
   */
  const CLASSES = [
    { name: '5А', pos: 11.2 },
    { name: '5Б', pos: 14.3 },
    { name: '5В', pos: 17.5 },
    { name: '5Г', pos: 20.7 },
    { name: '5Д', pos: 23.8 },
    { name: '6А', pos: 26.9 },
    { name: '6Б', pos: 30.1 },
    { name: '6В', pos: 33.3 },
    { name: '6Г', pos: 36.4 },
    { name: '6Д', pos: 39.6 },
    { name: '7А', pos: 42.7 },
    { name: '7Б', pos: 45.8 },
    { name: '7В', pos: 48.9 },
    { name: '7Г', pos: 52.1 },
    { name: '8А', pos: 55.8 },
    { name: '8Б', pos: 60.1 },
    { name: '8В', pos: 64.3 },
    { name: '8Г', pos: 68 },
    { name: '8Д', pos: 71.8 },
    { name: '9А', pos: 75.5 },
    { name: '9Б', pos: 79.2 },
    { name: '9В', pos: 82.9 },
    { name: '9Г', pos: 86.6 },
    { name: '10А', pos: 90.2 },
    { name: '10Б', pos: 93.5 },
    { name: '11А', pos: 96.6 },
  ];

  const CLASS_BY_NAME = new Map(CLASSES.map((item) => [item.name, item]));

  /*
   * Расписание звонков школы №81 (1–8 уроки).
   * Взято из таблицы на опубликованном расписании; минуты от полуночи.
   */
  const BELLS = [
    { lesson: 1, start: 8 * 60 + 15, end: 8 * 60 + 55 },
    { lesson: 2, start: 9 * 60 + 5, end: 9 * 60 + 45 },
    { lesson: 3, start: 10 * 60, end: 10 * 60 + 40 },
    { lesson: 4, start: 11 * 60, end: 11 * 60 + 40 },
    { lesson: 5, start: 11 * 60 + 55, end: 12 * 60 + 35 },
    { lesson: 6, start: 12 * 60 + 55, end: 13 * 60 + 35 },
    { lesson: 7, start: 13 * 60 + 50, end: 14 * 60 + 30 },
    { lesson: 8, start: 14 * 60 + 45, end: 15 * 60 + 25 },
  ];

  const MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
  ];

  const MONTHS_SHORT = [
    'янв.', 'фев.', 'мар.', 'апр.', 'мая', 'июн.',
    'июл.', 'авг.', 'сен.', 'окт.', 'ноя.', 'дек.',
  ];

  const WEEKDAYS = [
    'Воскресенье', 'Понедельник', 'Вторник', 'Среда',
    'Четверг', 'Пятница', 'Суббота',
  ];

  const state = {
    items: [],
    filter: 'all',
    loading: false,
    error: false,
    fromCache: false,
    lastUpdated: 0,
    lastAttempt: 0,
    selection: new Map(),
    selectedClass: '',
    showAllDates: false,
    focusToday: true,
  };

  const dom = {
    heroWeekday: document.getElementById('hero-weekday'),
    heroDate: document.getElementById('hero-date'),
    heroStatus: document.getElementById('hero-status'),
    heroTime: document.getElementById('hero-time'),
    offlineBanner: document.getElementById('offline-banner'),
    feed: document.getElementById('feed'),
    empty: document.getElementById('empty'),
    emptyTitle: document.getElementById('empty-title'),
    emptyText: document.getElementById('empty-text'),
    emptyRetry: document.getElementById('empty-retry'),
    count: document.getElementById('count'),
    updatedText: document.getElementById('updated-text'),
    liveDot: document.getElementById('live-dot'),
    refreshBtn: document.getElementById('refresh-btn'),
    themeBtn: document.getElementById('theme-btn'),
    installBtn: document.getElementById('install-btn'),
    lessonWidget: document.getElementById('lesson-widget'),
    lessonKicker: document.getElementById('lesson-kicker'),
    lessonRange: document.getElementById('lesson-range'),
    lessonTitle: document.getElementById('lesson-title'),
    lessonSub: document.getElementById('lesson-sub'),
    lessonTimer: document.getElementById('lesson-timer'),
    lessonFill: document.getElementById('lesson-fill'),
    classBar: document.getElementById('class-bar'),
    classOptions: document.getElementById('class-options'),
    classReset: document.getElementById('class-reset'),
    dayNav: document.getElementById('day-nav'),
    settingsBtn: document.getElementById('settings-btn'),
    settings: document.getElementById('settings'),
    settingsClose: document.getElementById('settings-close'),
    themeOptions: Array.from(document.querySelectorAll('#theme-options [data-theme-value]')),
    accentOptions: Array.from(document.querySelectorAll('#accent-options [data-accent-value]')),
    motionToggle: document.getElementById('motion-toggle'),
    allDatesToggle: document.getElementById('alldates-toggle'),
    bellList: document.getElementById('bell-list'),
    settingsRefresh: document.getElementById('settings-refresh'),
    settingsClear: document.getElementById('settings-clear'),
    aboutUpdated: document.getElementById('about-updated'),
    chips: Array.from(document.querySelectorAll('.chip')),
    lightbox: document.getElementById('lightbox'),
    lightboxStage: document.getElementById('lightbox-stage'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxTitle: document.getElementById('lightbox-title'),
    lightboxTg: document.getElementById('lightbox-tg'),
    lightboxHint: document.getElementById('lightbox-hint'),
    lightboxClose: document.getElementById('lightbox-close'),
    lightboxShare: document.getElementById('lightbox-share'),
    lightboxClassRow: document.querySelector('.lightbox-class-row'),
    lightboxClassSelect: document.getElementById('lightbox-class-select'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = 0;
  let toastHideTimer = 0;
  let lightboxCloseTimer = 0;
  let settingsCloseTimer = 0;
  let initialZoomPending = false;
  let pendingClassZoom = '';
  let lastFocusedElement = null;
  let activeLightboxItem = null;
  let deferredInstallPrompt = null;
  let feedScrollTimer = 0;
  let suppressFeedScroll = false;

  const zoom = {
    scale: 1,
    x: 0,
    y: 0,
    pointers: new Map(),
    startX: 0,
    startY: 0,
    startDist: 0,
    startScale: 1,
    dragging: false,
    moved: false,
    lastTap: 0,
    lastTapX: 0,
    lastTapY: 0,
  };

  init();

  function init() {
    state.selectedClass = readStoredClass();
    state.showAllDates = readStorage(ALL_DATES_KEY) === '1';

    initTheme();
    initAccent();
    initMotion();
    initClock();
    initLesson();
    initSettings();
    initClasses();
    initDateSettings();
    initFeedNav();
    initFilters();
    initRefresh();
    initLightbox();
    initInstall();
    initNetwork();

    const cached = readCache();
    if (cached && cached.items.length) {
      state.items = cached.items;
      state.lastUpdated = cached.savedAt;
      state.fromCache = true;
    }

    updateHero();
    updateStatus();
    render();
    loadSchedule();

    window.setInterval(() => {
      updateClock();
      updateHero();
      const lastCheck = state.lastUpdated || state.lastAttempt;
      if (!document.hidden && Date.now() - lastCheck > AUTO_REFRESH_MS) {
        loadSchedule();
      }
    }, 30 * 1000);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      updateClock();
      updateHero();
      const lastCheck = state.lastUpdated || state.lastAttempt;
      if (!state.loading && Date.now() - lastCheck > 5 * 60 * 1000) {
        loadSchedule();
      }
    });

    window.addEventListener('load', registerServiceWorker);
  }

  /* ------------------------------------------------------------------ */
  /* Data                                                                */
  /* ------------------------------------------------------------------ */

  async function loadSchedule(options = {}) {
    if (state.loading) return;

    const manual = options.manual === true;
    state.loading = true;
    state.lastAttempt = Date.now();
    updateLoadingUi();
    updateStatus();

    if (!state.items.length) {
      renderSkeletons();
      dom.empty.hidden = true;
    }

    try {
      const items = await fetchFirstAvailableSchedule();

      state.items = items;
      state.error = false;
      state.fromCache = false;
      state.lastUpdated = Date.now();

      writeCache();
      render();
      updateHero();
      updateStatus();

      if (manual) showToast('Расписание обновлено');
    } catch (error) {
      state.error = true;

      if (!state.items.length) {
        const cached = readCache();
        if (cached && cached.items.length) {
          state.items = cached.items;
          state.lastUpdated = cached.savedAt;
          state.fromCache = true;
          render();
          showToast('Нет связи. Показано сохранённое расписание');
        } else {
          render();
        }
      } else {
        showToast('Не удалось обновить. Показано сохранённое расписание');
      }

      updateHero();
      updateStatus();
    } finally {
      state.loading = false;
      updateLoadingUi();
      updateStatus();
    }
  }

  async function fetchFirstAvailableSchedule() {
    let lastError = null;

    for (const source of API_SOURCES) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 9000);

      try {
        const response = await fetch(`${source}?t=${Date.now()}`, {
          cache: 'no-store',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const payload = await response.json();
        const rawItems = Array.isArray(payload)
          ? payload
          : (Array.isArray(payload?.items) ? payload.items : []);
        const items = normalizeItems(rawItems);

        if (!items.length) {
          throw new Error('empty');
        }

        return items;
      } catch (error) {
        lastError = error;
      } finally {
        window.clearTimeout(timeout);
      }
    }

    throw lastError || new Error('schedule is unavailable');
  }

  function normalizeItems(rawItems) {
    const seen = new Map();

    rawItems.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') return;

      const imageUrl = safeUrl(raw.imageUrl);
      if (!imageUrl) return;

      const rawTitle = String(raw.title || '').trim();
      const title = cleanTitle(rawTitle);
      const isChange = raw.isChange === true || /изменени/i.test(rawTitle);
      const publishedAt = parseDate(raw.publishedAt);

      let target = parseIsoTarget(raw.targetDate);
      if (!target) target = parseTextTarget(rawTitle);
      if (!target && publishedAt) target = targetFromDate(publishedAt);

      const item = {
        id: String(raw.id ?? index),
        title: title || 'Расписание',
        imageUrl,
        postUrl: safeUrl(raw.postUrl) || CHANNEL_URL,
        publishedAt,
        target,
        isChange,
      };

      seen.set(item.id, item);
    });

    return Array.from(seen.values()).sort((a, b) => {
      const aTime = a.target ? a.target.ts : (a.publishedAt ? a.publishedAt.getTime() : 0);
      const bTime = b.target ? b.target.ts : (b.publishedAt ? b.publishedAt.getTime() : 0);

      if (aTime !== bTime) return bTime - aTime;
      if (a.isChange !== b.isChange) return a.isChange ? -1 : 1;

      const aPublished = a.publishedAt ? a.publishedAt.getTime() : 0;
      const bPublished = b.publishedAt ? b.publishedAt.getTime() : 0;
      return bPublished - aPublished;
    });
  }

  function cleanTitle(value) {
    return String(value || '')
      .replace(/#[^\s#]+/g, ' ')
      .replace(/@[A-Za-z0-9_]+/g, ' ')
      .replace(/\[Photo\]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[•·|\-–—\s]+/, '')
      .slice(0, 180)
      .trim();
  }

  function parseIsoTarget(value) {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    if (!match) return null;
    return makeTarget(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  function parseTextTarget(value) {
    const match = /(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/.exec(String(value || ''));
    if (!match) return null;
    return makeTarget(Number(match[3]), Number(match[2]), Number(match[1]));
  }

  function targetFromDate(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const parts = datePartsInSchoolTz(date);
    return makeTarget(parts.year, parts.month, parts.day);
  }

  function makeTarget(year, month, day) {
    if (
      !Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) ||
      month < 1 || month > 12 || day < 1 || day > 31
    ) {
      return null;
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }

    return {
      year,
      month,
      day,
      iso: `${year}-${pad(month)}-${pad(day)}`,
      weekday: WEEKDAYS[date.getUTCDay()],
      ts: date.getTime(),
      label: `${day} ${MONTHS_GEN[month - 1]} ${year}`,
      short: `${day} ${MONTHS_SHORT[month - 1]}`,
    };
  }

  function datePartsInSchoolTz(date) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: SCHOOL_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    const parts = {};
    formatter.formatToParts(date).forEach((part) => {
      if (part.type !== 'literal') parts[part.type] = Number(part.value);
    });

    return { year: parts.year, month: parts.month, day: parts.day };
  }

  function schoolToday() {
    const parts = datePartsInSchoolTz(new Date());
    return {
      ...parts,
      iso: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`,
    };
  }

  function diffDays(firstIso, secondIso) {
    const first = Date.parse(`${firstIso}T00:00:00Z`);
    const second = Date.parse(`${secondIso}T00:00:00Z`);
    if (Number.isNaN(first) || Number.isNaN(second)) return 0;
    return Math.round((first - second) / 86400000);
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function render() {
    const groups = getVisibleGroups();

    dom.count.textContent = groups.length ? String(groups.length) : '';
    const countLabel = groups.length
      ? (state.filter === 'changes'
        ? `${groups.length} ${plural(groups.length, ['изменение', 'изменения', 'изменений'])}`
        : `${groups.length} ${plural(groups.length, ['день', 'дня', 'дней'])} с расписанием`)
      : (state.filter === 'changes' ? 'Нет изменений' : 'Нет расписаний');
    dom.count.setAttribute('aria-label', countLabel);
    dom.count.title = countLabel;

    if (state.loading && !state.items.length) {
      renderSkeletons();
      renderDayNav([]);
      dom.empty.hidden = true;
      return;
    }

    if (!groups.length) {
      dom.feed.replaceChildren();
      renderDayNav([]);
      updateEmptyState();
      return;
    }

    const fragment = document.createDocumentFragment();
    groups.forEach((group, index) => {
      fragment.appendChild(createCard(group, index));
    });

    dom.feed.replaceChildren(fragment);
    renderDayNav(groups);
    fitVisibleClassPhotos();
    updateEmptyState();

    if (state.focusToday) {
      state.focusToday = false;
      focusFeedCard(0);
    } else {
      focusFeedCard(state.currentDiff);
    }
  }

  function createCard(group, index) {
    const item = group.primary;
    const target = item.target;
    const selectedClass = state.selectedClass;
    const baseTitle = item.isChange ? 'Изменения в расписании' : 'Расписание';
    const title = selectedClass ? `${baseTitle} · ${selectedClass}` : baseTitle;
    const subtitle = target
      ? `${target.weekday} · ${target.label}`
      : (item.title || 'Дата не указана');
    const relative = relativeBadge(item);
    const imageAlt = target
      ? `${title} на ${target.label}`
      : title;
    const classPos = selectedClass ? getClassPosition(selectedClass) : 50;
    const photoClass = selectedClass ? ' is-class' : '';

    const hasChange = group.items.some((variant) => variant.isChange);
    const badges = [
      relative ? `<span class="badge ${relative.className}">${escapeHtml(relative.text)}</span>` : '',
      item.isChange
        ? '<span class="badge badge-change">Изменения</span>'
        : (hasChange ? '<span class="badge badge-change-soft">Есть изменения</span>' : ''),
    ].filter(Boolean).join('');

    const variants = group.items.length > 1
      ? `<div class="variants" role="group" aria-label="${escapeHtml(`Публикации на ${target ? target.label : 'этот день'}`)}">
          ${group.items.map((variant) => {
            const active = variant.id === item.id;
            return `<button type="button" class="variant${active ? ' is-active' : ''}" data-variant-id="${escapeHtml(variant.id)}" aria-pressed="${active ? 'true' : 'false'}">${escapeHtml(variantLabel(group, variant))}</button>`;
          }).join('')}
        </div>`
      : '';

    const published = formatPublished(item.publishedAt);
    const publishedText = published ? `Опубликовано ${published}` : 'Источник: Telegram';
    const dateTile = target
      ? `<span class="date-month">${escapeHtml(MONTHS_SHORT[target.month - 1])}</span><span class="date-day">${pad(target.day)}</span>`
      : '<span class="date-month">дата</span><span class="date-day">—</span>';

    const card = document.createElement('article');
    card.className = `card${item.isChange ? ' is-change' : ''}`;
    card.style.animationDelay = `${Math.min(index, 6) * 35}ms`;
    card.dataset.diff = group.diff === null || group.diff === undefined ? '' : String(group.diff);
    card.dataset.key = group.key;

    card.innerHTML = `
      <div class="card-head">
        <div class="date-tile" aria-hidden="true">${dateTile}</div>
        <div class="card-heading">
          <div class="card-title-row">
            <h3 class="card-title">${escapeHtml(title)}</h3>
          </div>
          <p class="card-sub">${escapeHtml(subtitle)}</p>
        </div>
        <div class="badges">${badges}</div>
      </div>

      ${variants}

      <button class="photo-btn${photoClass}" type="button" data-photo style="--class-pos:${classPos}%" aria-label="${escapeHtml(`Открыть полностью: ${imageAlt}`)}">
        <span class="photo-backdrop" style="background-image:url('${escapeHtml(item.imageUrl)}');background-position:${classPos}% center" aria-hidden="true"></span>
        <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(imageAlt)}" loading="lazy" decoding="async">
        <span class="photo-shade"></span>
        ${selectedClass ? `<span class="photo-class-guide" aria-hidden="true"></span><span class="photo-class-badge">${escapeHtml(selectedClass)}</span>` : ''}
        <span class="photo-hint">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>
          </svg>
          ${selectedClass ? 'Открыть крупно' : 'Открыть полностью'}
        </span>
      </button>

      <div class="card-foot">
        <span class="published">${escapeHtml(publishedText)}</span>
        <div class="card-actions">
          <button class="action-btn" type="button" data-share aria-label="Поделиться расписанием">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
              <path d="m8.6 10.5 6.8-3.9M8.6 13.5l6.8 3.9"/>
            </svg>
          </button>
          <a class="action-btn tg" href="${escapeHtml(item.postUrl)}" target="_blank" rel="noopener" aria-label="Открыть публикацию в Telegram">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M21.9 4.3 18.7 19c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-4.9 9-8.1c.4-.3-.1-.5-.6-.2L6.2 12.9l-4.8-1.5c-1-.3-1-1 .2-1.5L20.5 3c.9-.3 1.6.2 1.4 1.3Z"/>
            </svg>
          </a>
        </div>
      </div>
    `;

    const variantsEl = card.querySelector('.variants');
    if (variantsEl) {
      variantsEl.addEventListener('click', (event) => {
        const button = event.target.closest('[data-variant-id]');
        if (!button) return;

        const selected = group.items.find((variant) => variant.id === button.dataset.variantId);
        if (!selected) return;

        state.selection.set(group.key, selected.id);
        group.primary = selected;
        const nextCard = createCard(group, index);
        card.replaceWith(nextCard);
      });
    }

    const photoBtn = card.querySelector('[data-photo]');
    const photoImg = card.querySelector('.photo-btn img');
    const shareBtn = card.querySelector('[data-share]');
    let imageFailed = false;

    if (photoBtn && selectedClass) {
      photoBtn.dataset.classRaw = String(classPos);
    }

    if (photoImg) {
      const markLoaded = () => {
        photoImg.classList.add('is-loaded');
        photoBtn.classList.add('is-loaded');
        if (selectedClass) fitClassPhoto(photoBtn, photoImg, classPos);
      };

      if (photoImg.complete && photoImg.naturalWidth > 0) {
        markLoaded();
      } else {
        photoImg.addEventListener('load', markLoaded, { once: true });
      }

      photoImg.addEventListener('error', () => {
        imageFailed = true;
        photoBtn.classList.add('is-error');
        photoBtn.classList.remove('is-loaded');
        photoImg.remove();
        photoBtn.querySelector('.photo-shade')?.remove();
        photoBtn.querySelector('.photo-hint')?.remove();
        photoBtn.querySelector('.photo-class-guide')?.remove();
        photoBtn.querySelector('.photo-class-badge')?.remove();

        const fallback = document.createElement('span');
        fallback.className = 'photo-error';
        fallback.textContent = 'Не удалось загрузить фото. Нажмите, чтобы открыть публикацию в Telegram.';
        photoBtn.appendChild(fallback);
      }, { once: true });
    }

    photoBtn.addEventListener('click', () => {
      if (imageFailed) {
        openExternal(item.postUrl);
        return;
      }
      openLightbox(item);
    });

    shareBtn.addEventListener('click', () => shareItem(item));

    return card;
  }

  function renderSkeletons() {
    dom.feed.innerHTML = Array.from({ length: 3 }, () => `
      <div class="skeleton-card" aria-hidden="true">
        <div class="skeleton-head">
          <div class="skeleton skeleton-tile"></div>
          <div class="skeleton-lines">
            <div class="skeleton skeleton-line" style="width: 54%"></div>
            <div class="skeleton skeleton-line short"></div>
          </div>
        </div>
        <div class="skeleton skeleton-photo"></div>
      </div>
    `).join('');
  }

  function updateEmptyState() {
    const groups = getVisibleGroups();
    const allGroups = getGroups();
    const show = groups.length === 0 && !(state.loading && !state.items.length);
    dom.empty.hidden = !show;

    if (!show) return;

    dom.emptyRetry.dataset.action = 'refresh';
    dom.emptyRetry.textContent = 'Обновить';

    if (state.filter === 'changes') {
      dom.emptyTitle.textContent = 'Изменений пока нет';
      dom.emptyText.textContent = 'В последних публикациях изменений в расписании не было.';
      dom.emptyRetry.hidden = true;
      return;
    }

    if (state.error && !state.items.length) {
      dom.emptyTitle.textContent = 'Не удалось загрузить';
      dom.emptyText.textContent = 'Проверьте интернет-соединение и попробуйте ещё раз.';
      dom.emptyRetry.hidden = false;
      return;
    }

    if (!state.showAllDates && allGroups.length) {
      dom.emptyTitle.textContent = 'На эти дни расписания нет';
      dom.emptyText.textContent = 'Показаны только вчера, сегодня и завтра. Другие даты можно включить в настройках.';
      dom.emptyRetry.hidden = false;
      dom.emptyRetry.dataset.action = 'all-dates';
      dom.emptyRetry.textContent = 'Показать другие даты';
      return;
    }

    dom.emptyTitle.textContent = 'Расписания пока нет';
    dom.emptyText.textContent = 'Как только в Telegram-канале появится новая публикация, она появится здесь.';
    dom.emptyRetry.hidden = false;
  }

  function getGroups() {
    const groups = [];
    const byKey = new Map();

    state.items.forEach((item) => {
      const key = item.target ? item.target.iso : `post-${item.id}`;
      let group = byKey.get(key);

      if (!group) {
        group = { key, target: item.target || null, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }

      group.items.push(item);
    });

    groups.forEach((group) => {
      group.items.sort((a, b) => {
        const aTime = a.publishedAt ? a.publishedAt.getTime() : 0;
        const bTime = b.publishedAt ? b.publishedAt.getTime() : 0;
        return aTime - bTime;
      });

      group.primary = pickGroupItem(group);
    });

    groups.sort((a, b) => {
      const aTime = a.target ? a.target.ts : latestTime(a);
      const bTime = b.target ? b.target.ts : latestTime(b);
      return bTime - aTime;
    });

    const todayIso = schoolToday().iso;
    groups.forEach((group) => {
      group.diff = group.target ? diffDays(group.target.iso, todayIso) : null;
    });

    return state.filter === 'changes'
      ? groups.filter((group) => group.items.some((item) => item.isChange))
      : groups;
  }

  /*
   * Короткая лента: по умолчанию только вчера, сегодня и завтра.
   * Остальные даты включаются переключателем в настройках.
   */
  function getVisibleGroups() {
    const groups = getGroups();
    if (state.showAllDates) return groups;
    return groups.filter((group) => (
      group.diff !== null && group.diff >= -1 && group.diff <= 1
    ));
  }

  function latestTime(group) {
    const latest = group.items[group.items.length - 1];
    return latest && latest.publishedAt ? latest.publishedAt.getTime() : 0;
  }

  function pickGroupItem(group) {
    const selectedId = state.selection.get(group.key);
    if (selectedId) {
      const selected = group.items.find((item) => item.id === selectedId);
      if (selected) return selected;
    }

    const reversed = [...group.items].reverse();

    if (state.filter === 'changes') {
      const change = reversed.find((item) => item.isChange);
      if (change) return change;
    } else {
      const regular = reversed.find((item) => !item.isChange);
      if (regular) return regular;
    }

    return group.items[group.items.length - 1];
  }

  function variantLabel(group, item) {
    if (item.isChange) return 'Изменения';

    const regulars = group.items.filter((variant) => !variant.isChange);
    if (regulars.length > 1 && item.publishedAt) {
      return `Расписание · ${formatTime(item.publishedAt.getTime())}`;
    }

    return 'Расписание';
  }

  function relativeBadge(item) {
    if (!item.target) return null;
    const diff = diffDays(item.target.iso, schoolToday().iso);

    if (diff === 0) return { text: 'Сегодня', className: 'badge-today' };
    if (diff === 1) return { text: 'Завтра', className: 'badge-tomorrow' };
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Day navigation / class selection                                    */
  /* ------------------------------------------------------------------ */

  function initFeedNav() {
    if (!dom.feed) return;

    dom.feed.addEventListener('scroll', () => {
      if (suppressFeedScroll) return;
      window.clearTimeout(feedScrollTimer);
      feedScrollTimer = window.setTimeout(updateActiveDayFromScroll, 90);
    }, { passive: true });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        dom.feed.querySelectorAll('.photo-btn.is-class').forEach((button) => {
          const img = button.querySelector('img');
          const raw = Number(button.dataset.classRaw);
          if (img && Number.isFinite(raw)) fitClassPhoto(button, img, raw);
        });
      }, 150);
    });
  }

  function renderDayNav(groups) {
    if (!dom.dayNav) return;

    if (!groups.length || groups.length < 2) {
      dom.dayNav.replaceChildren();
      return;
    }

    const ordered = [...groups].sort((a, b) => {
      if (a.diff === null) return 1;
      if (b.diff === null) return -1;
      return a.diff - b.diff;
    });

    const fragment = document.createDocumentFragment();

    ordered.forEach((group) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'day-tab';
      button.setAttribute('role', 'tab');
      button.dataset.key = group.key;
      button.dataset.diff = group.diff === null ? '' : String(group.diff);
      button.textContent = dayTabLabel(group);
      button.addEventListener('click', () => {
        state.currentDiff = group.diff;
        scrollToGroup(group.key);
      });
      fragment.appendChild(button);
    });

    dom.dayNav.replaceChildren(fragment);
    updateDayNavActive();
  }

  function dayTabLabel(group) {
    if (group.diff === -1) return 'Вчера';
    if (group.diff === 0) return 'Сегодня';
    if (group.diff === 1) return 'Завтра';
    if (group.diff === null || !group.target) return 'Без даты';
    return group.target.short;
  }

  function scrollToGroup(key) {
    const card = Array.from(dom.feed.children).find((child) => (
      child.classList.contains('card') && child.dataset.key === key
    ));

    if (!card) return;

    suppressFeedScroll = true;
    dom.feed.scrollTo({
      left: card.offsetLeft - dom.feed.clientLeft,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });

    updateDayNavActive();

    window.clearTimeout(feedScrollTimer);
    feedScrollTimer = window.setTimeout(() => {
      suppressFeedScroll = false;
      updateActiveDayFromScroll();
    }, 260);
  }

  function focusFeedCard(diff) {
    const cards = Array.from(dom.feed.querySelectorAll('.card'));
    if (!cards.length) return;

    let card = null;
    if (diff !== null && diff !== undefined) {
      card = cards.find((item) => (
        item.dataset.diff !== '' && Number(item.dataset.diff) === diff
      )) || null;
    }
    if (!card) {
      card = cards.find((item) => (
        item.dataset.diff !== '' && Number(item.dataset.diff) === 0
      )) || null;
    }

    // Если сегодняшней карточки нет — встаём на ближайшую по дате.
    if (!card) {
      let bestDiff = Infinity;
      cards.forEach((item) => {
        if (item.dataset.diff === '') return;
        const distance = Math.abs(Number(item.dataset.diff));
        if (distance < bestDiff) {
          bestDiff = distance;
          card = item;
        }
      });
    }

    card = card || cards[0];

    state.currentDiff = card.dataset.diff === '' ? null : Number(card.dataset.diff);
    suppressFeedScroll = true;
    dom.feed.scrollTo({ left: card.offsetLeft - dom.feed.clientLeft, behavior: 'auto' });
    updateDayNavActive();

    window.setTimeout(() => {
      suppressFeedScroll = false;
    }, 80);
  }

  function updateActiveDayFromScroll() {
    const cards = Array.from(dom.feed.querySelectorAll('.card'));
    if (!cards.length) return;

    const center = dom.feed.scrollLeft + dom.feed.clientWidth / 2;
    let active = cards[0];
    let best = Infinity;

    cards.forEach((card) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const distanceToCenter = Math.abs(cardCenter - center);
      if (distanceToCenter < best) {
        best = distanceToCenter;
        active = card;
      }
    });

    state.currentDiff = active.dataset.diff === '' ? null : Number(active.dataset.diff);
    updateDayNavActive();
  }

  function updateDayNavActive() {
    if (!dom.dayNav) return;

    let activeButton = null;

    dom.dayNav.querySelectorAll('.day-tab').forEach((button) => {
      const diff = button.dataset.diff === '' ? null : Number(button.dataset.diff);
      const active = diff === state.currentDiff;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (active) activeButton = button;
    });

    if (activeButton) {
      const navRect = dom.dayNav.getBoundingClientRect();
      const buttonRect = activeButton.getBoundingClientRect();
      const left = buttonRect.left - navRect.left + dom.dayNav.scrollLeft -
        (dom.dayNav.clientWidth - activeButton.offsetWidth) / 2;
      dom.dayNav.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
    }
  }

  function initDateSettings() {
    if (!dom.allDatesToggle) return;

    dom.allDatesToggle.checked = state.showAllDates;
    dom.allDatesToggle.addEventListener('change', () => {
      state.showAllDates = dom.allDatesToggle.checked;

      if (state.showAllDates) {
        writeStorage(ALL_DATES_KEY, '1');
      } else {
        removeStorage(ALL_DATES_KEY);
      }

      state.currentDiff = 0;
      state.focusToday = true;
      render();
      showToast(state.showAllDates
        ? 'Показаны все даты'
        : 'Показаны вчера, сегодня и завтра');
    });
  }

  function initClasses() {
    renderClassOptions();
    populateLightboxClasses();
    updateClassUi();
    centerActiveClassChip();

    dom.classReset.addEventListener('click', () => setSelectedClass(''));

    if (dom.lightboxClassSelect) {
      dom.lightboxClassSelect.addEventListener('change', () => {
        setSelectedClass(dom.lightboxClassSelect.value, { silent: true });
        updateLightboxClass();
      });
    }
  }

  function renderClassOptions() {
    if (!dom.classOptions) return;

    const fragment = document.createDocumentFragment();
    CLASSES.forEach(({ name }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'class-chip';
      button.dataset.className = name;
      button.textContent = name;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        setSelectedClass(state.selectedClass === name ? '' : name);
      });
      fragment.appendChild(button);
    });

    dom.classOptions.replaceChildren(fragment);
  }

  function populateLightboxClasses() {
    if (!dom.lightboxClassSelect) return;

    const options = ['<option value="">Все классы</option>']
      .concat(CLASSES.map(({ name }) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`));
    dom.lightboxClassSelect.innerHTML = options.join('');
    dom.lightboxClassSelect.value = state.selectedClass;
  }

  function setSelectedClass(name, options = {}) {
    const next = CLASS_BY_NAME.has(name) ? name : '';
    if (next === state.selectedClass) {
      if (dom.lightboxClassSelect) dom.lightboxClassSelect.value = next;
      return;
    }

    state.selectedClass = next;

    if (next) {
      writeStorage(CLASS_KEY, next);
    } else {
      removeStorage(CLASS_KEY);
    }

    updateClassUi();
    centerActiveClassChip();
    render();

    if (dom.lightboxClassSelect) dom.lightboxClassSelect.value = next;
    if (activeLightboxItem) updateLightboxClass();

    if (!options.silent) {
      showToast(next ? `Класс ${next}` : 'Показаны все классы');
    }
  }

  function updateClassUi() {
    if (dom.classOptions) {
      dom.classOptions.querySelectorAll('.class-chip').forEach((button) => {
        const active = button.dataset.className === state.selectedClass;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }

    if (dom.classReset) {
      dom.classReset.hidden = !state.selectedClass;
    }

    if (dom.classBar) {
      dom.classBar.classList.toggle('has-class', Boolean(state.selectedClass));
    }
  }

  function centerActiveClassChip() {
    if (!dom.classOptions || !state.selectedClass) return;

    const active = Array.from(dom.classOptions.querySelectorAll('.class-chip'))
      .find((button) => button.dataset.className === state.selectedClass);

    if (!active) return;

    const left = active.offsetLeft - (dom.classOptions.clientWidth - active.offsetWidth) / 2;
    dom.classOptions.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
  }

  function readStoredClass() {
    const stored = readStorage(CLASS_KEY) || '';
    return CLASS_BY_NAME.has(stored) ? stored : '';
  }

  function getClassPosition(name) {
    const item = CLASS_BY_NAME.get(name);
    return item ? item.pos : 50;
  }

  function prefersReducedMotion() {
    return document.documentElement.dataset.motion === 'reduced' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function fitVisibleClassPhotos() {
    if (!dom.feed) return;

    dom.feed.querySelectorAll('.photo-btn.is-class').forEach((button) => {
      const img = button.querySelector('img');
      const raw = Number(button.dataset.classRaw);
      if (img && Number.isFinite(raw) && img.complete && img.naturalWidth) {
        fitClassPhoto(button, img, raw);
      }
    });
  }

  /*
   * При выбранном классе фото обрезается по ширине. Пересчитываем
   * object-position так, чтобы нужная колонка оказалась по центру,
   * и подгоняем ширину подсветки под реальную ширину колонки.
   */
  function fitClassPhoto(photoBtn, photoImg, rawPosition) {
    if (!photoBtn || !photoImg || !photoBtn.classList.contains('is-class')) return;

    const box = photoBtn.getBoundingClientRect();
    const naturalWidth = photoImg.naturalWidth;
    const naturalHeight = photoImg.naturalHeight;

    if (!box.width || !box.height || !naturalWidth || !naturalHeight) return;

    const renderedWidth = Math.max(box.width, box.height * (naturalWidth / naturalHeight));
    const ratio = renderedWidth / box.width;
    const position = clamp(rawPosition, 0, 100) / 100;

    const objectPosition = ratio > 1.001
      ? clamp(((position * ratio - 0.5) / (ratio - 1)) * 100, 0, 100)
      : 50;

    photoBtn.style.setProperty('--class-pos', `${objectPosition.toFixed(2)}%`);

    // Колонка класса занимает около 3.2% ширины таблицы.
    const visibleFraction = ratio > 0 ? 1 / ratio : 1;
    const bandPercent = clamp(3.2 * ratio, 2.5, 30);
    photoBtn.style.setProperty('--class-band', `${bandPercent.toFixed(2)}%`);

    // Если колонка у края, центрировать её нельзя — подсвечиваем там, где она есть.
    const leftFraction = (objectPosition / 100) * (1 - visibleFraction);
    const guidePercent = clamp(((position - leftFraction) / visibleFraction) * 100, 2, 98);
    photoBtn.style.setProperty('--class-guide', `${guidePercent.toFixed(2)}%`);

    const backdrop = photoBtn.querySelector('.photo-backdrop');
    if (backdrop) {
      backdrop.style.backgroundPosition = `${objectPosition.toFixed(2)}% center`;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Header / status                                                     */
  /* ------------------------------------------------------------------ */

  function updateHero() {
    const today = schoolToday();
    dom.heroWeekday.textContent = WEEKDAYS[new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay()];
    dom.heroDate.textContent = `${today.day} ${MONTHS_GEN[today.month - 1]}`;

    if (state.loading && !state.items.length) {
      dom.heroStatus.textContent = 'Загружаем расписание…';
      return;
    }

    if (state.error && !state.items.length) {
      dom.heroStatus.textContent = 'Не удалось загрузить расписание';
      return;
    }

    const todayItem = state.items.find((item) => item.target && item.target.iso === today.iso);
    if (todayItem) {
      dom.heroStatus.textContent = todayItem.isChange
        ? 'Есть изменения в расписании на сегодня'
        : 'Расписание на сегодня опубликовано';
      return;
    }

    if (state.items.length) {
      const next = state.items
        .filter((item) => item.target && item.target.iso > today.iso)
        .sort((a, b) => a.target.ts - b.target.ts)[0];

      if (next) {
        dom.heroStatus.textContent = `На сегодня расписания нет · следующее на ${next.target.short}`;
      } else {
        const latest = state.items[0];
        dom.heroStatus.textContent = latest.target
          ? `На сегодня расписания нет · последнее на ${latest.target.short}`
          : 'Расписание загружено';
      }
      return;
    }

    dom.heroStatus.textContent = 'Расписания пока нет';
  }

  function updateClock() {
    try {
      dom.heroTime.textContent = new Intl.DateTimeFormat('ru-RU', {
        timeZone: SCHOOL_TZ,
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
    } catch (error) {
      dom.heroTime.textContent = '--:--';
    }
  }

  function updateStatus() {
    if (state.loading && !state.lastUpdated) {
      setUpdatedText('Обновление…', false);
      return;
    }

    if (!state.lastUpdated) {
      setUpdatedText(state.error ? 'Не удалось обновить' : 'Ожидание данных', true);
      return;
    }

    let text = `Обновлено ${formatUpdatedLabel(state.lastUpdated)}`;
    let stale = false;

    if (state.error) {
      text += ' · нет связи';
      stale = true;
    } else if (state.fromCache) {
      text += ' · сохранённая копия';
      stale = true;
    }

    setUpdatedText(text, stale);
  }

  function setUpdatedText(text, stale) {
    dom.updatedText.textContent = text;
    dom.liveDot.classList.toggle('is-stale', stale);

    if (dom.aboutUpdated) {
      dom.aboutUpdated.textContent = state.lastUpdated
        ? `обновлено ${formatUpdatedLabel(state.lastUpdated)}`
        : 'данные обновляются автоматически';
    }
  }

  function updateLoadingUi() {
    dom.refreshBtn.classList.toggle('is-loading', state.loading);
    dom.refreshBtn.disabled = state.loading;
    dom.refreshBtn.setAttribute('aria-busy', String(state.loading));
  }

  /* ------------------------------------------------------------------ */
  /* Clock / theme / network / install                                   */
  /* ------------------------------------------------------------------ */

  function initClock() {
    updateClock();
  }

  function initTheme() {
    applyThemeMode(readStorage(THEME_KEY) || 'system', false);

    dom.themeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyThemeMode(next, true);
    });

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (!readStorage(THEME_KEY)) applyThemeMode('system', false);
    };

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange);
    }
  }

  function applyThemeMode(mode, persist) {
    const value = mode === 'light' || mode === 'dark' ? mode : 'system';
    const resolved = value === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : value;

    setTheme(resolved);

    if (persist) {
      if (value === 'system') {
        removeStorage(THEME_KEY);
      } else {
        writeStorage(THEME_KEY, value);
      }
    }

    updateThemeControls(value);
  }

  function setTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    document.documentElement.style.colorScheme = value;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', value === 'dark' ? '#0a1120' : '#f2f5fa');
    }
  }

  function updateThemeControls(mode) {
    dom.themeOptions.forEach((button) => {
      const active = button.dataset.themeValue === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function initAccent() {
    applyAccent(readStorage(ACCENT_KEY) || 'blue', false);

    dom.accentOptions.forEach((button) => {
      button.addEventListener('click', () => {
        applyAccent(button.dataset.accentValue, true);
      });
    });
  }

  function applyAccent(value, persist) {
    const accent = ACCENTS.includes(value) ? value : 'blue';
    document.documentElement.dataset.accent = accent;

    if (persist) writeStorage(ACCENT_KEY, accent);

    dom.accentOptions.forEach((button) => {
      const active = button.dataset.accentValue === accent;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function initMotion() {
    const reduced = readStorage(MOTION_KEY) === 'reduced';
    dom.motionToggle.checked = reduced;
    applyMotion(reduced, false);

    dom.motionToggle.addEventListener('change', () => {
      applyMotion(dom.motionToggle.checked, true);
    });
  }

  function applyMotion(reduced, persist) {
    if (reduced) {
      document.documentElement.dataset.motion = 'reduced';
    } else {
      delete document.documentElement.dataset.motion;
    }

    if (persist) {
      writeStorage(MOTION_KEY, reduced ? 'reduced' : 'normal');
    }
  }

  function initSettings() {
    dom.settingsBtn.addEventListener('click', openSettings);
    dom.settingsClose.addEventListener('click', closeSettings);

    const backdrop = dom.settings.querySelector('[data-settings-close]');
    if (backdrop) backdrop.addEventListener('click', closeSettings);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dom.settings.hidden) closeSettings();
    });

    dom.themeOptions.forEach((button) => {
      button.addEventListener('click', () => applyThemeMode(button.dataset.themeValue, true));
    });

    dom.settingsRefresh.addEventListener('click', () => {
      closeSettings();
      loadSchedule({ manual: true });
    });

    dom.settingsClear.addEventListener('click', clearCache);
  }

  function openSettings() {
    window.clearTimeout(settingsCloseTimer);
    dom.settings.hidden = false;
    document.body.classList.add('sheet-open');

    window.requestAnimationFrame(() => {
      dom.settings.classList.add('is-open');
    });

    dom.settingsClose.focus({ preventScroll: true });
  }

  function closeSettings() {
    dom.settings.classList.remove('is-open');
    document.body.classList.remove('sheet-open');

    settingsCloseTimer = window.setTimeout(() => {
      dom.settings.hidden = true;
    }, 180);
  }

  async function clearCache() {
    try {
      window.localStorage.removeItem(CACHE_KEY);
    } catch (error) {
      // localStorage может быть недоступен.
    }

    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((key) => key.startsWith('shkola81-runtime')).map((key) => caches.delete(key))
        );
      } catch (error) {
        // Кэш не критичен.
      }
    }

    state.items = [];
    state.lastUpdated = 0;
    state.lastAttempt = 0;
    state.fromCache = false;
    state.error = false;
    state.selection.clear();

    render();
    updateHero();
    updateStatus();
    closeSettings();
    showToast('Кэш очищен');
    loadSchedule({ manual: true });
  }

  function initLesson() {
    buildBellList();
    updateLessonWidget();

    window.setInterval(updateLessonWidget, 1000);
  }

  function buildBellList() {
    if (!dom.bellList) return;

    dom.bellList.innerHTML = BELLS.map((bell) => `
      <span class="bell-item">
        <span class="bell-num">${bell.lesson}</span>
        <span class="bell-time">${formatBell(bell.start)}–${formatBell(bell.end)}</span>
      </span>
    `).join('');
  }

  function updateLessonWidget() {
    if (!dom.lessonWidget) return;

    const now = schoolNow();
    const minutes = now.minutes + now.seconds / 60;
    const day = computeDayState(now.weekday, minutes);

    dom.lessonWidget.dataset.mode = day.mode;
    dom.lessonKicker.textContent = day.kicker;
    dom.lessonRange.textContent = day.range;
    dom.lessonTitle.textContent = day.title;
    dom.lessonSub.textContent = day.sub;
    dom.lessonTimer.textContent = day.timer;
    dom.lessonFill.style.width = `${clamp(day.progress, 0, 100)}%`;
  }

  function computeDayState(weekday, minutes) {
    if (weekday === 0) {
      return {
        mode: 'off',
        kicker: 'Выходной',
        range: '',
        title: 'Занятий сегодня нет',
        sub: 'Воскресенье',
        timer: '—',
        progress: 0,
      };
    }

    const first = BELLS[0];
    const last = BELLS[BELLS.length - 1];

    for (const bell of BELLS) {
      if (minutes >= bell.start && minutes < bell.end) {
        return {
          mode: 'lesson',
          kicker: `Идёт ${bell.lesson} урок`,
          range: `${formatBell(bell.start)}–${formatBell(bell.end)}`,
          title: 'До звонка',
          sub: bell.lesson === last.lesson ? 'Последний урок' : `Потом ${bell.lesson + 1} урок`,
          timer: formatCountdown((bell.end - minutes) * 60),
          progress: ((minutes - bell.start) / (bell.end - bell.start)) * 100,
        };
      }
    }

    for (let index = 0; index < BELLS.length - 1; index += 1) {
      const current = BELLS[index];
      const next = BELLS[index + 1];

      if (minutes >= current.end && minutes < next.start) {
        return {
          mode: 'break',
          kicker: 'Перемена',
          range: `${formatBell(current.end)}–${formatBell(next.start)}`,
          title: `До ${next.lesson} урока`,
          sub: `Начало в ${formatBell(next.start)}`,
          timer: formatCountdown((next.start - minutes) * 60),
          progress: 100,
        };
      }
    }

    if (minutes < first.start) {
      return {
        mode: 'before',
        kicker: 'До уроков',
        range: `${formatBell(first.start)}–${formatBell(first.end)}`,
        title: 'Уроки начнутся',
        sub: `В ${formatBell(first.start)}`,
        timer: formatCountdown((first.start - minutes) * 60),
        progress: 0,
      };
    }

    return {
      mode: 'after',
      kicker: 'Учебный день',
      range: '',
      title: 'Уроки закончились',
      sub: `Последний звонок в ${formatBell(last.end)}`,
      timer: '—',
      progress: 100,
    };
  }

  function schoolNow() {
    const parts = {};
    new Intl.DateTimeFormat('en-GB', {
      timeZone: SCHOOL_TZ,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date()).forEach((part) => {
      if (part.type !== 'literal') parts[part.type] = part.value;
    });

    const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const hour = Number(parts.hour) % 24;

    return {
      weekday: weekdays[parts.weekday] ?? new Date().getDay(),
      minutes: hour * 60 + Number(parts.minute),
      seconds: Number(parts.second),
    };
  }

  function formatBell(minutes) {
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  }

  function formatCountdown(totalSeconds) {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;

    if (minutes >= 60) {
      return `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
    }

    return `${minutes}:${pad(rest)}`;
  }

  function initNetwork() {
    const update = () => {
      dom.offlineBanner.hidden = navigator.onLine;
    };

    update();
    window.addEventListener('online', () => {
      update();
      if (!state.loading) loadSchedule();
    });
    window.addEventListener('offline', update);
  }

  function initInstall() {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (standalone) {
      dom.installBtn.hidden = true;
      return;
    }

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      dom.installBtn.hidden = false;
    });

    dom.installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (error) {
        // Пользователь мог закрыть системное окно — это нормально.
      }
      deferredInstallPrompt = null;
      dom.installBtn.hidden = true;
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      dom.installBtn.hidden = true;
      showToast('Приложение установлено');
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;

    const allowed = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';

    if (!allowed) return;

    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {
      // Офлайн-режим не критичен для работы сайта.
    });
  }

  /* ------------------------------------------------------------------ */
  /* Filters / refresh                                                   */
  /* ------------------------------------------------------------------ */

  function initFilters() {
    dom.chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const filter = chip.dataset.filter || 'all';
        if (state.filter === filter) return;

        state.filter = filter;
        state.selection.clear();
        dom.chips.forEach((button) => {
          const active = button === chip;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
        });

        render();
      });
    });
  }

  function initRefresh() {
    dom.refreshBtn.addEventListener('click', () => loadSchedule({ manual: true }));
    dom.emptyRetry.addEventListener('click', () => {
      if (dom.emptyRetry.dataset.action === 'all-dates') {
        state.showAllDates = true;
        writeStorage(ALL_DATES_KEY, '1');
        if (dom.allDatesToggle) dom.allDatesToggle.checked = true;
        state.focusToday = true;
        render();
        return;
      }
      loadSchedule({ manual: true });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Lightbox                                                            */
  /* ------------------------------------------------------------------ */

  function initLightbox() {
    dom.lightboxClose.addEventListener('click', closeLightbox);
    dom.lightboxShare.addEventListener('click', () => {
      if (activeLightboxItem) shareItem(activeLightboxItem);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dom.lightbox.hidden) {
        closeLightbox();
      }
    });

    dom.lightboxStage.addEventListener('pointerdown', onPointerDown);
    dom.lightboxStage.addEventListener('pointermove', onPointerMove);
    dom.lightboxStage.addEventListener('pointerup', onPointerUp);
    dom.lightboxStage.addEventListener('pointercancel', onPointerUp);
    dom.lightboxStage.addEventListener('wheel', onWheel, { passive: false });

    window.addEventListener('resize', () => {
      if (dom.lightbox.hidden) return;
      clampPan();
      applyZoom();
    });

    dom.lightboxImg.addEventListener('error', () => {
      dom.lightboxHint.textContent = 'Не удалось загрузить фото. Откройте публикацию в Telegram.';
    });

    dom.lightboxImg.addEventListener('load', () => {
      updateLightboxLabels();
      if (initialZoomPending) {
        window.requestAnimationFrame(applyInitialZoom);
      }
    });
  }

  function openLightbox(item) {
    window.clearTimeout(lightboxCloseTimer);
    lastFocusedElement = document.activeElement;
    activeLightboxItem = item;
    initialZoomPending = true;
    pendingClassZoom = state.selectedClass;

    dom.lightboxImg.src = item.imageUrl;
    dom.lightboxTg.href = item.postUrl || CHANNEL_URL;
    updateLightboxLabels();

    dom.lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    resetZoom();

    window.requestAnimationFrame(() => {
      dom.lightbox.classList.add('is-open');
    });

    if (dom.lightboxImg.complete && dom.lightboxImg.naturalWidth) {
      window.requestAnimationFrame(applyInitialZoom);
    }

    dom.lightboxClose.focus({ preventScroll: true });
  }

  function updateLightboxLabels() {
    if (!activeLightboxItem) return;

    const item = activeLightboxItem;
    const base = item.isChange ? 'Изменения' : 'Расписание';
    const date = item.target ? ` · ${item.target.short}` : '';
    const className = state.selectedClass ? ` · ${state.selectedClass}` : '';

    dom.lightboxTitle.textContent = `${base}${date}${className}`;
    dom.lightboxImg.alt = item.target
      ? `${base} на ${item.target.label}${state.selectedClass ? `, ${state.selectedClass} класс` : ''}`
      : 'Расписание крупным планом';

    dom.lightboxHint.textContent = state.selectedClass
      ? `Класс ${state.selectedClass} · двигайте · щипок — масштаб`
      : 'Двигайте · щипок — масштаб';

    if (dom.lightboxClassSelect) {
      dom.lightboxClassSelect.value = state.selectedClass;
    }
  }

  function updateLightboxClass() {
    if (!activeLightboxItem) return;

    pendingClassZoom = state.selectedClass;
    initialZoomPending = true;
    updateLightboxLabels();
    resetZoom();

    if (dom.lightboxImg.complete && dom.lightboxImg.naturalWidth) {
      applyInitialZoom();
    }
  }

  function applyInitialZoom() {
    if (!initialZoomPending) return;
    initialZoomPending = false;

    const rect = dom.lightboxStage.getBoundingClientRect();
    const naturalWidth = dom.lightboxImg.naturalWidth;

    if (!naturalWidth || !rect.width) return;

    const displayedWidth = dom.lightboxImg.offsetWidth || rect.width;

    if (pendingClassZoom) {
      // Приближаем выбранную колонку класса и ставим её в центр.
      const position = getClassPosition(pendingClassZoom) / 100;
      const scale = clamp((rect.width * 0.18) / (displayedWidth * 0.032), 2.2, 5.5);

      zoom.scale = scale;
      zoom.x = (0.5 - position) * displayedWidth * scale;
      zoom.y = 0;
      clampPan();
      applyZoom();
      return;
    }

    const scale = clamp(naturalWidth / rect.width, 1, 2.5);
    if (scale <= 1.15) return;

    zoom.scale = scale;
    zoom.x = Math.max(0, (rect.width * scale - rect.width) / 2);
    zoom.y = 0;
    clampPan();
    applyZoom();
  }

  function closeLightbox() {
    dom.lightbox.classList.remove('is-open');
    document.body.classList.remove('lightbox-open');
    activeLightboxItem = null;
    initialZoomPending = false;
    pendingClassZoom = '';
    resetZoom();

    lightboxCloseTimer = window.setTimeout(() => {
      dom.lightbox.hidden = true;
      dom.lightboxImg.removeAttribute('src');
      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus({ preventScroll: true });
      }
    }, 180);
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    if (dom.lightboxStage.setPointerCapture) {
      try {
        dom.lightboxStage.setPointerCapture(event.pointerId);
      } catch (error) {
        // Некоторые браузеры не поддерживают capture для touch.
      }
    }

    zoom.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (zoom.pointers.size === 1) {
      zoom.startX = event.clientX - zoom.x;
      zoom.startY = event.clientY - zoom.y;
      zoom.dragging = true;
      zoom.moved = false;
    } else if (zoom.pointers.size === 2) {
      const [first, second] = Array.from(zoom.pointers.values());
      zoom.startDist = distance(first, second);
      zoom.startScale = zoom.scale;
      zoom.startX = zoom.x;
      zoom.startY = zoom.y;
      zoom.dragging = false;
      zoom.moved = true;
    }
  }

  function onPointerMove(event) {
    if (!zoom.pointers.has(event.pointerId)) return;

    zoom.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (zoom.pointers.size === 2) {
      const [first, second] = Array.from(zoom.pointers.values());
      const distanceNow = distance(first, second);

      if (zoom.startDist > 0) {
        const nextScale = clamp(zoom.startScale * (distanceNow / zoom.startDist), 1, 5);
        const rect = dom.lightboxStage.getBoundingClientRect();
        const midX = (first.x + second.x) / 2 - rect.left - rect.width / 2;
        const midY = (first.y + second.y) / 2 - rect.top - rect.height / 2;
        const ratio = nextScale / zoom.startScale;

        zoom.scale = nextScale;
        zoom.x = midX - ratio * (midX - zoom.startX);
        zoom.y = midY - ratio * (midY - zoom.startY);
        clampPan();
        applyZoom();
      }

      zoom.moved = true;
      return;
    }

    if (zoom.dragging && zoom.scale > 1) {
      const dx = event.clientX - zoom.startX;
      const dy = event.clientY - zoom.startY;

      if (Math.abs(dx - zoom.x) > 3 || Math.abs(dy - zoom.y) > 3) {
        zoom.moved = true;
      }

      zoom.x = dx;
      zoom.y = dy;
      clampPan();
      applyZoom();
    }
  }

  function onPointerUp(event) {
    const wasSingle = zoom.pointers.size === 1 && zoom.pointers.has(event.pointerId);
    zoom.pointers.delete(event.pointerId);

    if (zoom.pointers.size === 1) {
      const [remaining] = Array.from(zoom.pointers.values());
      zoom.startX = remaining.x - zoom.x;
      zoom.startY = remaining.y - zoom.y;
      zoom.dragging = true;
      return;
    }

    if (zoom.pointers.size === 0) {
      zoom.dragging = false;

      if (zoom.scale <= 1.05) {
        zoom.scale = 1;
        zoom.x = 0;
        zoom.y = 0;
        applyZoom();
      } else {
        clampPan();
        applyZoom();
      }

      if (wasSingle && !zoom.moved) {
        handleTap(event);
      }
    }
  }

  function handleTap(event) {
    const now = Date.now();

    if (
      now - zoom.lastTap < 320 &&
      Math.hypot(event.clientX - zoom.lastTapX, event.clientY - zoom.lastTapY) < 40
    ) {
      zoomAt(event.clientX, event.clientY, zoom.scale > 1.2 ? 1 : 2.5);
      zoom.lastTap = 0;
      return;
    }

    zoom.lastTap = now;
    zoom.lastTapX = event.clientX;
    zoom.lastTapY = event.clientY;
  }

  function onWheel(event) {
    if (dom.lightbox.hidden) return;
    event.preventDefault();

    const factor = event.deltaY < 0 ? 1.16 : 0.86;
    zoomAt(event.clientX, event.clientY, clamp(zoom.scale * factor, 1, 5));
  }

  function zoomAt(clientX, clientY, targetScale) {
    const rect = dom.lightboxStage.getBoundingClientRect();
    const centerX = clientX - rect.left - rect.width / 2;
    const centerY = clientY - rect.top - rect.height / 2;
    const nextScale = clamp(targetScale, 1, 5);
    const ratio = nextScale / zoom.scale;

    zoom.x = centerX - ratio * (centerX - zoom.x);
    zoom.y = centerY - ratio * (centerY - zoom.y);
    zoom.scale = nextScale;

    if (nextScale === 1) {
      zoom.x = 0;
      zoom.y = 0;
    }

    clampPan();
    applyZoom();
  }

  function clampPan() {
    const rect = dom.lightboxStage.getBoundingClientRect();
    const imageWidth = dom.lightboxImg.offsetWidth || rect.width;
    const imageHeight = dom.lightboxImg.offsetHeight || rect.height;
    const maxX = Math.max(0, (imageWidth * zoom.scale - rect.width) / 2);
    const maxY = Math.max(0, (imageHeight * zoom.scale - rect.height) / 2);

    zoom.x = clamp(zoom.x, -maxX, maxX);
    zoom.y = clamp(zoom.y, -maxY, maxY);
  }

  function applyZoom() {
    dom.lightboxImg.style.transform =
      `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})`;
  }

  function resetZoom() {
    zoom.scale = 1;
    zoom.x = 0;
    zoom.y = 0;
    zoom.pointers.clear();
    zoom.dragging = false;
    zoom.moved = false;
    dom.lightboxImg.style.transform = '';
  }

  /* ------------------------------------------------------------------ */
  /* Share / helpers                                                     */
  /* ------------------------------------------------------------------ */

  async function shareItem(item) {
    const title = item.isChange ? 'Изменения в расписании' : 'Расписание';
    const text = item.target
      ? `${title} на ${item.target.label} · Школа №81`
      : `${title} · Школа №81`;
    const url = item.postUrl || CHANNEL_URL;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Расписание · Школа №81', text, url });
        return;
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }

    const copied = await copyText(`${text}\n${url}`);
    showToast(copied ? 'Ссылка скопирована' : 'Не удалось поделиться');
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      // Переходим к запасному способу.
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      textarea.remove();
      return ok;
    } catch (error) {
      return false;
    }
  }

  function openExternal(url) {
    window.open(url || CHANNEL_URL, '_blank', 'noopener');
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    window.clearTimeout(toastHideTimer);

    dom.toast.textContent = message;
    dom.toast.hidden = false;

    window.requestAnimationFrame(() => {
      dom.toast.classList.add('is-visible');
    });

    toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove('is-visible');
      toastHideTimer = window.setTimeout(() => {
        dom.toast.hidden = true;
      }, 220);
    }, 2600);
  }

  function readCache() {
    try {
      const raw = readStorage(CACHE_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) return null;

      const items = normalizeItems(parsed.items);
      if (!items.length) return null;

      return {
        items,
        savedAt: Number(parsed.savedAt) || 0,
      };
    } catch (error) {
      return null;
    }
  }

  function writeCache() {
    try {
      const payload = {
        savedAt: state.lastUpdated,
        items: state.items.map((item) => ({
          id: item.id,
          title: item.title,
          imageUrl: item.imageUrl,
          postUrl: item.postUrl,
          publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
          targetDate: item.target ? item.target.iso : null,
          isChange: item.isChange,
        })),
      };

      writeStorage(CACHE_KEY, JSON.stringify(payload));
    } catch (error) {
      // Кэш не является обязательным.
    }
  }

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      // Приватный режим может запрещать localStorage.
    }
  }

  function removeStorage(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      // Приватный режим может запрещать localStorage.
    }
  }

  function safeUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(String(value), window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.href;
      }
    } catch (error) {
      return '';
    }
    return '';
  }

  function parseDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatPublished(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';

    try {
      const parts = {};
      new Intl.DateTimeFormat('ru-RU', {
        timeZone: SCHOOL_TZ,
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).formatToParts(date).forEach((part) => {
        if (part.type !== 'literal') parts[part.type] = part.value;
      });

      return `${parts.day} ${parts.month} в ${parts.hour}:${parts.minute}`;
    } catch (error) {
      return '';
    }
  }

  function formatTime(timestamp) {
    if (!timestamp) return '--:--';

    try {
      return new Intl.DateTimeFormat('ru-RU', {
        timeZone: SCHOOL_TZ,
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(timestamp));
    } catch (error) {
      return '--:--';
    }
  }

  function formatUpdatedLabel(timestamp) {
    if (!timestamp) return '--:--';

    try {
      const date = new Date(timestamp);
      const parts = datePartsInSchoolTz(date);
      const today = schoolToday();
      const time = formatTime(timestamp);

      if (parts.year === today.year && parts.month === today.month && parts.day === today.day) {
        return `в ${time}`;
      }

      return `${parts.day} ${MONTHS_SHORT[parts.month - 1]} в ${time}`;
    } catch (error) {
      return `в ${formatTime(timestamp)}`;
    }
  }

  function distance(first, second) {
    return Math.hypot(first.x - second.x, first.y - second.y);
  }

  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function plural(count, forms) {
    const mod10 = count % 10;
    const mod100 = count % 100;

    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
    return forms[2];
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => {
      switch (character) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        case "'": return '&#39;';
        default: return character;
      }
    });
  }
})();
