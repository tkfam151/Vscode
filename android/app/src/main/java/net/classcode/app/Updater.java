package net.classcode.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * 🔄 Keeps the board app up to date. Every 6 hours (and when the app opens) it reads version.txt
 * from the latest GitHub release; if that is newer it downloads ClassCode.apk, checks it is this
 * app signed with the same key, and installs it. On Android 12+ that needs no tap; older Android
 * asks first (the app shows an Install button). It waits while a teacher's screen is showing.
 */
final class Updater {
    private static final String BASE = "https://github.com/tkfam151/Vscode/releases/latest/download/";
    private static final String RELEASES = "https://github.com/tkfam151/Vscode/releases/";
    private static final String API = "https://api.github.com/repos/tkfam151/Vscode/releases?per_page=30";

    /** {versionCode, version}: version.txt when it's there, else the newest app-v release tag. */
    private static String[] newest() throws IOException {
        long best = 0;
        String bestName = null;
        try {
            org.json.JSONArray all = new org.json.JSONArray(text(API));
            for (int i = 0; i < all.length(); i++) {
                org.json.JSONObject r = all.getJSONObject(i);
                String tag = r.optString("tag_name", "");
                if (r.optBoolean("draft") || r.optBoolean("prerelease") || !tag.matches("app-v\\d+\\.\\d+\\.\\d+")) continue;
                String[] p = tag.substring(5).split("\\.");
                long code = Long.parseLong(p[0]) * 10000 + Long.parseLong(p[1]) * 100 + Long.parseLong(p[2]);
                if (code > best) {
                    best = code;
                    bestName = tag.substring(5);
                }
            }
        } catch (Exception e) {
            // GitHub's list can be busy: fall back to version.txt
        }
        if (bestName != null) return new String[] {String.valueOf(best), bestName};
        String[] v = text(BASE + "version.txt").trim().split("\\s+");
        return new String[] {v[0], v.length > 1 ? v[1] : v[0]};
    }
    private static final long EVERY = 6 * 3600_000L, FIRST = 60_000L;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static volatile boolean scheduled, running;
    /** The screen that can show Android's "Install?" question right now, if any. */
    static volatile Activity front;
    /** Called on the main thread when the status line changes. */
    static volatile Runnable listener;

    private Updater() {
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("update", Context.MODE_PRIVATE);
    }

    static boolean isOn(Context c) {
        return prefs(c).getBoolean("auto", true);
    }

    static void setOn(Context c, boolean on) {
        prefs(c).edit().putBoolean("auto", on).apply();
        if (on) schedule(c);
    }

    /** A short line for the app's screen, e.g. "Up to date (2.4.3)". */
    static String status(Context c) {
        return prefs(c).getString("status", "");
    }

    static String version(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    /** Starts the 6-hourly check once per process. */
    static void schedule(Context ctx) {
        final Context c = ctx.getApplicationContext();
        if (scheduled) return;
        scheduled = true;
        main.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (isOn(c)) check(c, false);
                main.postDelayed(this, EVERY);
            }
        }, FIRST);
    }

    /** Checks now. byHand: the owner pressed Check for updates (installs even while sharing). */
    static void check(Context ctx, final boolean byHand) {
        final Context c = ctx.getApplicationContext();
        if (running) return;
        if (!byHand && ShareView.anyFrameAt != 0 && SystemClock.uptimeMillis() - ShareView.anyFrameAt < 120_000L) return;
        running = true;
        say(c, "⏳ Checking for updates…");
        new Thread(() -> {
            try {
                run(c);
            } catch (Throwable t) {
                say(c, "Couldn't check for updates: " + t.getMessage());
            } finally {
                running = false;
            }
        }, "updater").start();
    }

    private static void run(Context c) throws Exception {
        PackageManager pm = c.getPackageManager();
        PackageInfo me = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
        long mine = code(me);
        // the newest ClassCode Remote release (other apps' releases in the repo are skipped)
        String[] latest = newest();
        long theirs = Long.parseLong(latest[0]);
        String name = latest[1];
        if (theirs <= mine) {
            say(c, "✅ Up to date (" + me.versionName + ")");
            return;
        }
        say(c, "⬇ Downloading version " + name + "…");
        File f = new File(c.getCacheDir(), "update.apk");
        download(RELEASES + "download/app-v" + name + "/ClassCode.apk", f);

        PackageInfo got = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
        if (got == null || !c.getPackageName().equals(got.packageName)) throw new IOException("the download isn't the ClassCode app");
        if (code(got) <= mine) throw new IOException("the download isn't newer");
        if (got.signatures != null && got.signatures.length > 0 && !same(got.signatures, me.signatures))
            throw new IOException("version " + name + " is out, but it's signed with a different key than this one, so it can't install over it. Install it with ClassCode Setup (classcode.net/ClassCodeSetup.apk): it uninstalls this one and installs the new one. Only needed once");
        // Android itself also refuses an update signed with a different key.

        say(c, "⏳ Installing version " + name + "…");
        PackageInstaller pi = pm.getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(params);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("base.apk", 0, f.length())) {
                copy(in, out);
                s.fsync(out);
            }
            Intent back = new Intent(c, Done.class).putExtra("name", name);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, back, flags).getIntentSender());
        } catch (Exception e) {
            try {
                pi.abandonSession(id);
            } catch (Exception ignored) {
            }
            throw e;
        }
    }

    /** Hears how the install went. */
    public static class Done extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            String name = intent.getStringExtra("name");
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                Activity a = front;
                if (confirm != null && a != null) {
                    try {
                        a.startActivity(confirm);
                        say(c, "Version " + name + " is ready: press Install on Android's question.");
                        return;
                    } catch (Exception ignored) {
                    }
                }
                prefs(c).edit().putBoolean("waiting", true).apply();
                say(c, "Version " + name + " is ready. Open ClassCode and press Check for updates to install it.");
            } else if (st == PackageInstaller.STATUS_SUCCESS) {
                prefs(c).edit().putBoolean("waiting", false).apply();
                say(c, "✅ Updated to " + name);
            } else {
                String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                say(c, "Update to " + name + " didn't install" + (msg == null ? "." : ": " + msg));
            }
        }
    }

    /** After an update the app is closed by Android: open it again (some TVs allow this). */
    public static class Replaced extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
            say(c, "✅ Updated to " + version(c));
            try {
                c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {
            }
        }
    }

    // ------------------------------------------------------------------ helpers --
    private static void say(Context c, String line) {
        prefs(c).edit().putString("status", line).apply();
        Runnable l = listener;
        if (l != null) main.post(l);
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    private static boolean same(Signature[] a, Signature[] b) {
        if (b == null) return false;
        String[] x = new String[a.length], y = new String[b.length];
        for (int i = 0; i < a.length; i++) x[i] = a[i].toCharsString();
        for (int i = 0; i < b.length; i++) y[i] = b[i].toCharsString();
        Arrays.sort(x);
        Arrays.sort(y);
        return Arrays.equals(x, y);
    }

    private static HttpURLConnection open(String u) throws IOException {
        URL url = new URL(u);
        for (int hops = 0; hops < 6; hops++) {
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "ClassCodeRemote");
            int code = c.getResponseCode();
            String to = c.getHeaderField("Location");
            if (code >= 300 && code < 400 && to != null) {
                c.disconnect();
                url = new URL(url, to);
                if (!"https".equals(url.getProtocol())) throw new IOException("bad redirect");
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new IOException(code == 404 ? "automatic updates aren't switched on for ClassCode yet (no signing key)" : "GitHub answered " + code);
            }
            return c;
        }
        throw new IOException("too many redirects");
    }

    private static String text(String u) throws IOException {
        HttpURLConnection c = open(u);
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
            StringBuilder b = new StringBuilder();
            for (String line; (line = r.readLine()) != null && b.length() < 200; ) b.append(line).append('\n');
            return b.toString();
        } finally {
            c.disconnect();
        }
    }

    private static void download(String u, File f) throws IOException {
        HttpURLConnection c = open(u);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
            copy(in, out);
        } finally {
            c.disconnect();
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
    }
}
