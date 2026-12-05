package com.shkola81.schedule;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/** Загрузка расписания и локальный кэш. */
public final class ScheduleRepository {

    /** Снимок расписания в GitHub Releases: работает там, где Telegram заблокирован. */
    public static final String MIRROR_URL =
            "https://github.com/hamamenok/shkola81-schedule/releases/download/data/schedule.json";
    public static final String MIRROR_BASE =
            "https://github.com/hamamenok/shkola81-schedule/releases/download/data/";
    /** Публичный RSS-мост канала: работает даже там, где Telegram заблокирован. */
    public static final String RSS_URL = "https://tg.i-c-a.su/rss/shkila81";
    /** Прямая публичная веб-версия канала (резервный источник). */
    public static final String CHANNEL_URL = "https://t.me/s/shkila81";

    private static final String CACHE_FILE = "schedule_cache.json";
    private static final String PREFS = "schedule_prefs";
    private static final String KEY_LAST_FETCH = "last_fetch";
    private static final String KEY_LAST_SOURCE = "last_source";

    private static final int MAX_ITEMS = 40;

    private ScheduleRepository() {
    }

    public static final class Result {
        public final List<ScheduleItem> items;
        public final String source;
        public final Exception error;

        Result(List<ScheduleItem> items, String source, Exception error) {
            this.items = items;
            this.source = source;
            this.error = error;
        }

        public boolean isSuccess() {
            return items != null && !items.isEmpty();
        }
    }

    public static Result fetch(Context context) {
        Exception firstError = null;

        // 1. Снимок в GitHub Releases — самый надёжный путь в заблокированных сетях.
        try {
            List<ScheduleItem> items = fetchMirror();
            if (!items.isEmpty()) return new Result(items, "mirror", null);
        } catch (Exception e) {
            firstError = e;
        }

        // 2. Прямая публичная веб-версия канала — быстрый путь, если Telegram доступен.
        try {
            List<ScheduleItem> items = fetchHtml();
            if (!items.isEmpty()) return new Result(items, "t.me", null);
        } catch (Exception e) {
            if (firstError == null) firstError = e;
        }

        // 3. RSS-мост — работает и там, где Telegram заблокирован.
        try {
            List<ScheduleItem> items = fetchRss();
            if (!items.isEmpty()) return new Result(items, "RSS", null);
        } catch (Exception e) {
            if (firstError == null) firstError = e;
        }

        return new Result(Collections.<ScheduleItem>emptyList(), null, firstError);
    }

    private static List<ScheduleItem> fetchMirror() throws Exception {
        HttpURLConnection conn = open(MIRROR_URL, 5000, 15000);
        try {
            int code = conn.getResponseCode();
            if (code != 200) {
                throw new IOException("mirror HTTP " + code);
            }
            String json = readAll(conn.getInputStream());
            return finalizeItems(parseMirror(json));
        } finally {
            conn.disconnect();
        }
    }

    private static List<ScheduleItem> parseMirror(String json) throws Exception {
        List<ScheduleItem> items = new ArrayList<>();
        Object root = new org.json.JSONTokener(json).nextValue();
        JSONArray array = root instanceof JSONObject
                ? ((JSONObject) root).optJSONArray("items")
                : (JSONArray) root;
        if (array == null) return items;

        for (int index = 0; index < array.length(); index++) {
            JSONObject o = array.optJSONObject(index);
            if (o == null) continue;

            ScheduleItem item = new ScheduleItem();
            item.id = o.optString("id", "");
            item.title = o.optString("title", "");
            item.imageUrl = resolveMirrorUrl(o.optString("imageUrl", ""));
            item.thumbUrl = item.imageUrl;
            item.postUrl = o.optString("postUrl", CHANNEL_URL);
            item.publishedMs = parseIsoMs(o.optString("publishedAt", ""));
            item.parseDateFromTitle();

            if (item.publishedMs == 0L && item.hasTargetDate()) {
                item.publishedMs = item.targetDateMs();
            }

            items.add(item);
        }

        return items;
    }

    private static String resolveMirrorUrl(String url) {
        if (url == null || url.isEmpty()) return "";
        if (url.startsWith("http://") || url.startsWith("https://")) return url;
        return MIRROR_BASE + (url.startsWith("/") ? url.substring(1) : url);
    }

    private static long parseIsoMs(String value) {
        if (value == null || value.isEmpty()) return 0L;

        String[] patterns = {
                "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
                "yyyy-MM-dd'T'HH:mm:ssXXX",
                "yyyy-MM-dd'T'HH:mm:ss",
                "yyyy-MM-dd",
        };

        for (String pattern : patterns) {
            try {
                SimpleDateFormat format = new SimpleDateFormat(pattern, Locale.US);
                if (!pattern.equals("yyyy-MM-dd'T'HH:mm:ss")) {
                    format.setTimeZone(TimeZone.getTimeZone("UTC"));
                }
                Date date = format.parse(value);
                if (date != null) return date.getTime();
            } catch (Exception ignored) {
                // Пробуем следующий формат.
            }
        }

        return 0L;
    }

    private static List<ScheduleItem> fetchRss() throws Exception {
        HttpURLConnection conn = open(RSS_URL, 8000, 20000);
        try {
            int code = conn.getResponseCode();
            if (code != 200) {
                throw new IOException("RSS HTTP " + code);
            }
            InputStream in = conn.getInputStream();
            List<ScheduleItem> items = RssParser.parse(in);
            return finalizeItems(items);
        } finally {
            conn.disconnect();
        }
    }

    private static List<ScheduleItem> fetchHtml() throws Exception {
        HttpURLConnection conn = open(CHANNEL_URL, 4000, 12000);
        try {
            int code = conn.getResponseCode();
            if (code != 200) {
                throw new IOException("t.me HTTP " + code);
            }
            String html = readAll(conn.getInputStream());
            return finalizeItems(HtmlParser.parse(html));
        } finally {
            conn.disconnect();
        }
    }

    private static HttpURLConnection open(String url, int connectMs, int readMs)
            throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(connectMs);
        conn.setReadTimeout(readMs);
        conn.setRequestMethod("GET");
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent",
                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 "
                        + "(KHTML, like Gecko) Chrome/120 Mobile Safari/537.36");
        conn.setRequestProperty("Accept", "*/*");
        conn.setRequestProperty("Accept-Language", "ru,en;q=0.8");
        return conn;
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static List<ScheduleItem> finalizeItems(List<ScheduleItem> raw) {
        Map<String, ScheduleItem> unique = new LinkedHashMap<>();
        for (ScheduleItem item : raw) {
            if (item == null || item.imageUrl == null || item.imageUrl.isEmpty()) continue;
            String key = item.id != null && !item.id.isEmpty() ? item.id : item.imageUrl;
            if (!unique.containsKey(key)) unique.put(key, item);
        }
        List<ScheduleItem> items = new ArrayList<>(unique.values());
        Collections.sort(items, new Comparator<ScheduleItem>() {
            @Override
            public int compare(ScheduleItem a, ScheduleItem b) {
                return Long.compare(b.publishedMs, a.publishedMs);
            }
        });
        if (items.size() > MAX_ITEMS) {
            items = new ArrayList<>(items.subList(0, MAX_ITEMS));
        }
        return items;
    }

    // ---------- кэш ----------

    public static void saveCache(Context context, List<ScheduleItem> items) {
        try {
            JSONArray array = new JSONArray();
            for (ScheduleItem item : items) array.put(item.toJson());
            JSONObject root = new JSONObject();
            root.put("savedAt", System.currentTimeMillis());
            root.put("items", array);

            File file = new File(context.getFilesDir(), CACHE_FILE);
            try (FileOutputStream fos = new FileOutputStream(file)) {
                fos.write(root.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
        }
    }

    public static List<ScheduleItem> loadCache(Context context) {
        List<ScheduleItem> result = new ArrayList<>();
        File file = new File(context.getFilesDir(), CACHE_FILE);
        if (!file.exists()) return result;
        try (FileInputStream fis = new FileInputStream(file)) {
            String json = readAll(fis);
            JSONObject root = new JSONObject(json);
            JSONArray array = root.optJSONArray("items");
            if (array == null) return result;
            for (int i = 0; i < array.length(); i++) {
                result.add(ScheduleItem.fromJson(array.getJSONObject(i)));
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    // ---------- настройки ----------

    public static long lastFetch(Context context) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return p.getLong(KEY_LAST_FETCH, 0L);
    }

    public static void setLastFetch(Context context, long value) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putLong(KEY_LAST_FETCH, value).apply();
    }

    public static String lastSource(Context context) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return p.getString(KEY_LAST_SOURCE, null);
    }

    public static void setLastSource(Context context, String value) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putString(KEY_LAST_SOURCE, value).apply();
    }
}
