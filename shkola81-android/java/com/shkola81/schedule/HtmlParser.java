package com.shkola81.schedule;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Резервный вариант: разбор публичной веб-страницы t.me/s/shkila81.
 * Используется, если RSS-источник недоступен.
 */
public final class HtmlParser {

    private static final Pattern BG_IMAGE = Pattern.compile(
            "background-image:url\\(['\"]?([^'\")]+)['\"]?\\)");
    private static final Pattern IMG_SRC = Pattern.compile(
            "<img[^>]+src=\"([^\"]+)\"");
    private static final Pattern DATETIME = Pattern.compile(
            "datetime=\"([^\"]+)\"");

    private HtmlParser() {
    }

    public static List<ScheduleItem> parse(String html) {
        List<ScheduleItem> out = new ArrayList<>();
        if (html == null || html.isEmpty()) return out;

        String[] chunks = html.split("data-post=\"");
        for (int k = 1; k < chunks.length; k++) {
            String chunk = chunks[k];
            int next = chunk.indexOf("data-post=\"");
            if (next > 0) chunk = chunk.substring(0, next);

            int quote = chunk.indexOf('"');
            if (quote <= 0) continue;
            String postId = chunk.substring(0, quote);
            int slash = postId.lastIndexOf('/');
            String numericId = slash >= 0 ? postId.substring(slash + 1) : postId;

            String text = extractText(chunk);
            boolean schedule = RssParser.isSchedule(text, chunk);

            List<String> photos = extractPhotos(chunk);
            if (!schedule || photos.isEmpty()) continue;

            ScheduleItem item = new ScheduleItem();
            item.id = "tme-" + numericId;
            item.imageUrl = photos.get(0);
            item.thumbUrl = photos.get(0);
            item.postUrl = "https://t.me/shkila81/" + numericId;
            item.title = cleanTitle(text);

            Matcher dt = DATETIME.matcher(chunk);
            if (dt.find()) item.publishedMs = parseIso(dt.group(1));

            item.parseDateFromTitle();
            out.add(item);
        }
        return out;
    }

    private static String extractText(String chunk) {
        int idx = chunk.indexOf("tgme_widget_message_text");
        if (idx < 0) return "";
        int gt = chunk.indexOf('>', idx);
        if (gt < 0) return "";
        int end = chunk.indexOf("</div>", gt);
        if (end < 0) end = Math.min(chunk.length(), gt + 800);
        return Utils.unescape(Utils.stripTags(chunk.substring(gt + 1, end)));
    }

    private static String cleanTitle(String text) {
        String t = text == null ? "" : text;
        int hash = t.indexOf('#');
        if (hash > 0) t = t.substring(0, hash);
        t = t.trim();
        if (t.length() > 140) t = t.substring(0, 140).trim();
        return t.isEmpty() ? "Расписание" : t;
    }

    private static List<String> extractPhotos(String chunk) {
        List<String> photos = new ArrayList<>();
        Matcher m = BG_IMAGE.matcher(chunk);
        while (m.find()) {
            String url = m.group(1).replace("\\/", "/");
            if (url.startsWith("http")) photos.add(url);
        }
        if (photos.isEmpty()) {
            Matcher im = IMG_SRC.matcher(chunk);
            while (im.find()) {
                String url = im.group(1).replace("\\/", "/");
                if (url.startsWith("http")) photos.add(url);
            }
        }
        return photos;
    }

    private static long parseIso(String raw) {
        if (raw == null) return 0L;
        String[] patterns = {
                "yyyy-MM-dd'T'HH:mm:ssXXX",
                "yyyy-MM-dd'T'HH:mm:ssZ"
        };
        for (String pattern : patterns) {
            try {
                SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
                Date d = f.parse(raw.trim());
                if (d != null) return d.getTime();
            } catch (Exception ignored) {
            }
        }
        return 0L;
    }
}
