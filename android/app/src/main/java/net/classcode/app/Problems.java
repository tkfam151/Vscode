package net.classcode.app;

import android.content.Context;
import android.os.Build;

import java.io.PrintWriter;
import java.io.StringWriter;

/**
 * Keeps the last crash, so the ClassCode app can show it on the board's screen (there is no
 * other way to see what went wrong on a TV or smartboard).
 */
final class Problems {
    private static boolean watching;

    static synchronized void watch(Context c) {
        if (watching) return;
        watching = true;
        final Context app = c.getApplicationContext();
        final Thread.UncaughtExceptionHandler before = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, t) -> {
            save(app, t);
            if (before != null) before.uncaughtException(thread, t);
        });
    }

    static void save(Context c, Throwable t) {
        try {
            StringWriter w = new StringWriter();
            t.printStackTrace(new PrintWriter(w));
            String version = "?";
            try {
                version = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
            } catch (Throwable ignored) {
            }
            String when = new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss Z", java.util.Locale.ROOT).format(new java.util.Date());
            String text = "ClassCode Remote " + version + ", " + when + "\nAndroid " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + "), "
                    + Build.MANUFACTURER + " " + Build.MODEL + ", thread " + Thread.currentThread().getName() + "\n" + w;
            if (text.length() > 4000) text = text.substring(0, 4000);
            BoardService.prefs(c).edit().putString("problem", text).commit();
        } catch (Throwable ignored) {
        }
    }

    static String last(Context c) {
        return BoardService.prefs(c).getString("problem", null);
    }

    static void clear(Context c) {
        BoardService.prefs(c).edit().remove("problem").apply();
    }
}
