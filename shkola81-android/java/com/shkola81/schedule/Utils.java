package com.shkola81.schedule;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Мелкие помощники для текста и дат. */
public final class Utils {

    private static final String[] MONTHS_GEN = {
            "", "января", "февраля", "марта", "апреля", "мая", "июня",
            "июля", "августа", "сентября", "октября", "ноября", "декабря"
    };

    private static final String[] MONTHS_SHORT = {
            "", "янв.", "фев.", "мар.", "апр.", "мая", "июн.",
            "июл.", "авг.", "сен.", "окт.", "ноя.", "дек."
    };

    private static final String[] WEEKDAYS = {
            "Воскресенье", "Понедельник", "Вторник", "Среда",
            "Четверг", "Пятница", "Суббота"
    };

    private Utils() {
    }

    public static String capitalize(String s) {
        if (s == null || s.isEmpty()) return "";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /** "4 декабря 2026" */
    public static String formatDateHuman(int day, int month, int year) {
        if (month < 1 || month > 12) return "";
        return day + " " + MONTHS_GEN[month] + " " + year;
    }

    /** "3 дек. в 09:34" */
    public static String formatPublished(long ms) {
        if (ms <= 0) return "";
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        return c.get(Calendar.DAY_OF_MONTH) + " "
                + MONTHS_SHORT[c.get(Calendar.MONTH) + 1] + " в "
                + String.format(Locale.getDefault(), "%02d:%02d",
                c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
    }

    public static String formatUpdated(long ms) {
        if (ms <= 0) return "";
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.getDefault());
        return f.format(new Date(ms));
    }

    public static String weekdayName(int day, int month, int year) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(year, month - 1, day);
        return WEEKDAYS[c.get(Calendar.DAY_OF_WEEK) - 1];
    }

    /** Название дня из заголовка "Расписание на пятницу 04.12.2026". */
    public static String weekdayFromTitle(String title) {
        if (title == null) return "";
        String t = title.toLowerCase(Locale.ROOT);
        String[] days = {"понедельник", "вторник", "среду", "четверг",
                "пятницу", "субботу", "воскресенье"};
        for (String d : days) {
            if (t.contains(d)) return capitalize(d);
        }
        return "";
    }

    /** "Сегодня" / "Завтра" или null. */
    public static String relativeBadge(ScheduleItem item) {
        if (!item.hasTargetDate()) return null;
        Calendar today = Calendar.getInstance();
        today.set(Calendar.HOUR_OF_DAY, 0);
        today.set(Calendar.MINUTE, 0);
        today.set(Calendar.SECOND, 0);
        today.set(Calendar.MILLISECOND, 0);
        long diff = item.targetDateMs() - today.getTimeInMillis();
        long days = Math.round(diff / 86400000.0);
        if (days == 0) return "Сегодня";
        if (days == 1) return "Завтра";
        return null;
    }

    public static String stripTags(String html) {
        if (html == null) return "";
        return html.replaceAll("(?s)<[^>]*>", " ").replaceAll("\\s+", " ").trim();
    }

    public static String unescape(String s) {
        if (s == null) return "";
        return s.replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&nbsp;", " ");
    }
}
