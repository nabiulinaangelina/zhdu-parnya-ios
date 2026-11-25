package com.zhduparnya.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

public class CountdownWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int widgetId : widgetIds) {
            updateWidget(context, manager, widgetId);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, CountdownWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(component);
        if (widgetIds.length > 0) {
            new CountdownWidgetProvider().onUpdate(context, manager, widgetIds);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        SharedPreferences preferences = context.getSharedPreferences(
            "countdown_widget", Context.MODE_PRIVATE
        );
        String name = preferences.getString("name", "Жду парня");
        String end = preferences.getString("end", "");
        String who = preferences.getString("who", "парень");
        String adjective = preferences.getString("adjective", "");
        long daysLeft = daysUntil(end);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.countdown_widget);
        views.setTextViewText(R.id.widget_title, name);
        if (daysLeft < 0) {
            views.setTextViewText(R.id.widget_days, "Открой приложение");
            views.setTextViewText(R.id.widget_subtitle, "чтобы настроить дату встречи");
        } else if (daysLeft == 0) {
            views.setTextViewText(R.id.widget_days, capitalize(who) + " дома! 🎉");
            views.setTextViewText(R.id.widget_subtitle, "время обниматься");
        } else {
            views.setTextViewText(R.id.widget_days, daysLeft + " " + dayWord(daysLeft));
            views.setTextViewText(R.id.widget_subtitle, "осталось до встречи");
        }
        String word = adjective.trim();
        if (!word.isEmpty()) {
            word = word.substring(0, 1).toUpperCase(new Locale("ru", "RU")) + word.substring(1);
            views.setTextViewText(R.id.widget_word, who + " — " + word);
        } else {
            views.setTextViewText(R.id.widget_word, "Последнее слово появится здесь");
        }

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(context, widgetId, launch, flags);
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
        }
        manager.updateAppWidget(widgetId, views);
    }

    private static String capitalize(String value) {
        if (value == null || value.trim().isEmpty()) return "Парень";
        String trimmed = value.trim();
        return trimmed.substring(0, 1).toUpperCase(new Locale("ru", "RU")) + trimmed.substring(1);
    }

    private static String dayWord(long days) {
        long lastTwo = days % 100;
        long last = days % 10;
        if (lastTwo >= 11 && lastTwo <= 14) return "дней";
        if (last == 1) return "день";
        if (last >= 2 && last <= 4) return "дня";
        return "дней";
    }

    private static long daysUntil(String date) {
        try {
            String[] parts = date.split("-");
            int year = Integer.parseInt(parts[0]);
            int month = Integer.parseInt(parts[1]);
            int day = Integer.parseInt(parts[2]);
            Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US);
            utc.clear();
            utc.set(year, month - 1, day);
            long targetDay = utc.getTimeInMillis() / 86_400_000L;

            Calendar today = Calendar.getInstance();
            int todayYear = today.get(Calendar.YEAR);
            int todayMonth = today.get(Calendar.MONTH);
            int todayDay = today.get(Calendar.DAY_OF_MONTH);
            Calendar todayUtc = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US);
            todayUtc.clear();
            todayUtc.set(todayYear, todayMonth, todayDay);
            long currentDay = todayUtc.getTimeInMillis() / 86_400_000L;
            return Math.max(0, targetDay - currentDay);
        } catch (Exception ignored) {
            return -1;
        }
    }
}
