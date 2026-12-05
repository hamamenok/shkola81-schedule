package com.shkola81.schedule;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Одна публикация с расписанием (фото + дата). */
public class ScheduleItem {

    private static final Pattern DATE_PATTERN =
            Pattern.compile("(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})");

    public String id = "";
    public String title = "";
    public String imageUrl = "";
    public String thumbUrl = "";
    public String postUrl = "";
    public long publishedMs = 0L;

    public int day = 0;
    public int month = 0;
    public int year = 0;

    /** Достаёт дату вида 04.12.2026 из заголовка публикации. */
    public void parseDateFromTitle() {
        if (title == null) return;
        Matcher m = DATE_PATTERN.matcher(title);
        if (m.find()) {
            try {
                day = Integer.parseInt(m.group(1));
                month = Integer.parseInt(m.group(2));
                year = Integer.parseInt(m.group(3));
            } catch (NumberFormatException ignored) {
                day = month = year = 0;
            }
        }
    }

    public boolean hasTargetDate() {
        return year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
    }

    public long targetDateMs() {
        if (!hasTargetDate()) return 0L;
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(year, month - 1, day, 0, 0, 0);
        return c.getTimeInMillis();
    }

    public JSONObject toJson() throws Exception {
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("title", title);
        o.put("imageUrl", imageUrl);
        o.put("thumbUrl", thumbUrl);
        o.put("postUrl", postUrl);
        o.put("publishedMs", publishedMs);
        o.put("day", day);
        o.put("month", month);
        o.put("year", year);
        return o;
    }

    public static ScheduleItem fromJson(JSONObject o) {
        ScheduleItem i = new ScheduleItem();
        i.id = o.optString("id", "");
        i.title = o.optString("title", "");
        i.imageUrl = o.optString("imageUrl", "");
        i.thumbUrl = o.optString("thumbUrl", "");
        i.postUrl = o.optString("postUrl", "");
        i.publishedMs = o.optLong("publishedMs", 0L);
        i.day = o.optInt("day", 0);
        i.month = o.optInt("month", 0);
        i.year = o.optInt("year", 0);
        return i;
    }
}
