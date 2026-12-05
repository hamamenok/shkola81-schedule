package com.shkola81.schedule;

import android.util.Xml;

import org.xmlpull.v1.XmlPullParser;

import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Разбор RSS-ленты канала (tg.i-c-a.su), в которой есть готовые ссылки на фото. */
public final class RssParser {

    private static final Pattern THUMB = Pattern.compile(
            "https?://[^\"'\\s<>]+?preview/thumb\\.jpe?g");

    private RssParser() {
    }

    public static List<ScheduleItem> parse(InputStream in) throws Exception {
        XmlPullParser p = Xml.newPullParser();
        p.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false);
        p.setInput(in, "UTF-8");

        List<ScheduleItem> out = new ArrayList<>();
        String title = null, pub = null, guid = null, link = null,
                desc = null, enclosure = null;
        boolean inItem = false;

        int event = p.getEventType();
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG) {
                String name = p.getName();
                if ("item".equals(name)) {
                    inItem = true;
                    title = pub = guid = link = desc = enclosure = null;
                } else if (inItem) {
                    if ("title".equals(name)) title = readText(p);
                    else if ("pubDate".equals(name)) pub = readText(p);
                    else if ("guid".equals(name)) guid = readText(p);
                    else if ("link".equals(name)) link = readText(p);
                    else if ("description".equals(name)) desc = readText(p);
                    else if ("enclosure".equals(name)) {
                        String url = p.getAttributeValue(null, "url");
                        String type = p.getAttributeValue(null, "type");
                        if (url != null && (type == null || type.startsWith("image"))) {
                            if (enclosure == null) enclosure = url;
                        }
                    }
                }
            } else if (event == XmlPullParser.END_TAG && inItem) {
                if ("item".equals(p.getName())) {
                    ScheduleItem item = build(title, pub, guid, link, desc, enclosure);
                    if (item != null) out.add(item);
                    inItem = false;
                }
            }
            event = p.next();
        }
        return out;
    }

    private static ScheduleItem build(String title, String pub, String guid,
                                      String link, String desc, String enclosure) {
        if (enclosure == null || enclosure.isEmpty()) return null;
        String cleanTitle = title == null ? "" : title.replace("[Photo]", "").trim();
        String text = desc == null ? "" : Utils.unescape(desc);
        if (!isSchedule(cleanTitle, text)) return null;

        ScheduleItem item = new ScheduleItem();
        item.id = firstNonEmpty(guid, link, enclosure);
        item.title = cleanTitle.isEmpty() ? "Расписание" : cleanTitle;
        item.imageUrl = enclosure;
        item.postUrl = firstNonEmpty(link, guid);
        item.publishedMs = parseDate(pub);

        Matcher m = THUMB.matcher(text);
        if (m.find()) item.thumbUrl = m.group();
        else item.thumbUrl = enclosure;

        item.parseDateFromTitle();
        return item;
    }

    static boolean isSchedule(String title, String text) {
        String t = (title == null ? "" : title).toLowerCase(Locale.ROOT);
        String d = (text == null ? "" : text).toLowerCase(Locale.ROOT);
        return t.contains("расписание") || d.contains("#расписание")
                || d.contains("расписание на");
    }

    private static String firstNonEmpty(String... values) {
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) return v.trim();
        }
        return "";
    }

    private static long parseDate(String raw) {
        if (raw == null) return 0L;
        String[] patterns = {
                "EEE, dd MMM yyyy HH:mm:ss Z",
                "EEE, dd MMM yyyy HH:mm:ss z"
        };
        for (String pattern : patterns) {
            try {
                SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.ENGLISH);
                Date d = f.parse(raw.trim());
                if (d != null) return d.getTime();
            } catch (Exception ignored) {
            }
        }
        return 0L;
    }

    /** Читает текст элемента с учётом вложенности. */
    private static String readText(XmlPullParser p) throws Exception {
        StringBuilder sb = new StringBuilder();
        int depth = 1;
        while (depth > 0) {
            int e = p.next();
            if (e == XmlPullParser.TEXT || e == XmlPullParser.CDSECT
                    || e == XmlPullParser.ENTITY_REF) {
                sb.append(p.getText());
            } else if (e == XmlPullParser.START_TAG) {
                depth++;
            } else if (e == XmlPullParser.END_TAG) {
                depth--;
            } else if (e == XmlPullParser.END_DOCUMENT) {
                break;
            }
        }
        return sb.toString().trim();
    }
}
