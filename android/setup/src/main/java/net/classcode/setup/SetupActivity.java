package net.classcode.setup;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * ClassCode Setup: installs ClassCode Remote with PackageInstaller, the way an app store does.
 * Android 13+ blocks the Accessibility switch of an app installed from a downloaded file (on
 * Google TV the switch just turns itself off again); installed from here, it can be turned on.
 * Three steps: uninstall the old copy, allow this app to install apps, install.
 */
public class SetupActivity extends Activity {
    static final String REMOTE = "net.classcode.app";
    static final String[] LINKS = {
            "https://github.com/tkfam151/Vscode/releases/latest/download/ClassCode.apk",
            "https://classcode.net/ClassCode.apk"
    };
    static final int INK = 0xFF0F172A, MUTED = 0xFF475569, GREEN = 0xFF15803D, RED = 0xFFB91C1C, BLUE = 0xFF2563EB;

    private final Handler main = new Handler(Looper.getMainLooper());
    private LinearLayout page;
    private String status;
    private boolean working;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView scroll = new ScrollView(this);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(32);
        page.setPadding(pad, pad, pad, pad);
        scroll.addView(page);
        setContentView(scroll);
        handle(getIntent());
    }

    @Override
    protected void onResume() {
        super.onResume();
        show();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handle(intent);
    }

    private void show() {
        page.removeAllViews();
        text("📺 ClassCode Setup", 28, true, INK);
        text("Installs ClassCode Remote so its switch in Accessibility settings can be turned on. "
                + "Android 13 and newer (and Google TV) block that switch for apps installed from a downloaded file, "
                + "so it turns itself off again.", 16, false, MUTED);
        if (status != null) text(status, 16, true, status.startsWith("✅") ? GREEN : status.startsWith("⏳") ? BLUE : RED);

        PackageInfo old = installed();
        boolean done = old != null && getPackageName().equals(installerOf());
        text("1. Uninstall the old ClassCode Remote", 20, true, INK);
        if (old == null) text("✅ Not installed.", 15, false, GREEN);
        else if (done) text("✅ Installed by ClassCode Setup (version " + old.versionName + "). Nothing to uninstall.", 15, false, GREEN);
        else {
            text("Version " + old.versionName + " is installed from a file, so its switch is blocked. Uninstall it first.", 15, false, MUTED);
            button("Uninstall the old ClassCode Remote", v -> uninstall());
        }

        text("2. Allow ClassCode Setup to install apps", 20, true, INK);
        if (canInstall()) text("✅ Allowed.", 15, false, GREEN);
        else button("Allow installing apps", v -> allowInstalls());

        text("3. Install ClassCode Remote", 20, true, INK);
        if (done) {
            text("✅ Installed. Now open Accessibility settings and turn on ClassCode Remote.", 15, false, GREEN);
            button("Open Accessibility settings", v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
            button("Open ClassCode Remote", v -> {
                Intent i = getPackageManager().getLaunchIntentForPackage(REMOTE);
                if (i == null) i = getPackageManager().getLeanbackLaunchIntentForPackage(REMOTE);
                if (i != null) open(i);
            });
        } else if (old != null) {
            text("Do step 1 first.", 15, false, MUTED);
        } else {
            Button b = button(working ? "⏳ Installing…" : "Install ClassCode Remote", v -> install());
            b.setEnabled(!working && canInstall());
        }
        page.post(() -> {
            View first = page.findFocus();
            if (first == null) {
                for (int i = 0; i < page.getChildCount(); i++) {
                    View c = page.getChildAt(i);
                    if (c instanceof Button && c.isEnabled()) {
                        c.requestFocus();
                        break;
                    }
                }
            }
        });
    }

    // -------------------------------------------------------------- the steps --
    private PackageInfo installed() {
        try {
            return getPackageManager().getPackageInfo(REMOTE, 0);
        } catch (PackageManager.NameNotFoundException e) {
            return null;
        }
    }

    /** Which app installed ClassCode Remote (this one when it was installed from here). */
    private String installerOf() {
        try {
            if (Build.VERSION.SDK_INT >= 30) return getPackageManager().getInstallSourceInfo(REMOTE).getInstallingPackageName();
            return getPackageManager().getInstallerPackageName(REMOTE);
        } catch (Exception e) {
            return null;
        }
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
    }

    private void uninstall() {
        try {
            startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + REMOTE)));
        } catch (ActivityNotFoundException e) {
            open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + REMOTE)));
        }
    }

    private void allowInstalls() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                return;
            } catch (Exception ignored) {
                // next way
            }
        }
        open(new Intent(Settings.ACTION_SECURITY_SETTINGS));
    }

    private void install() {
        if (working) return;
        working = true;
        status = "⏳ Getting ClassCode Remote…";
        show();
        new Thread(() -> {
            String problem = null;
            try {
                PackageInstaller pi = getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(REMOTE);
                // installed like an app store: Android then lets the owner turn on its Accessibility switch
                if (Build.VERSION.SDK_INT >= 33) params.setPackageSource(PackageInstaller.PACKAGE_SOURCE_STORE);
                int id = pi.createSession(params);
                PackageInstaller.Session s = pi.openSession(id);
                try {
                    try (InputStream in = apk(); OutputStream out = s.openWrite("ClassCode.apk", 0, -1)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        s.fsync(out);
                    }
                    Intent back = new Intent(this, SetupActivity.class).setAction("net.classcode.setup.DONE");
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getActivity(this, id, back, flags).getIntentSender());
                } finally {
                    s.close();
                }
            } catch (Exception e) {
                problem = "Couldn't install: " + e.getMessage() + ". Check the TV has internet, then try again.";
            }
            final String p = problem;
            main.post(() -> {
                if (p != null) {
                    working = false;
                    status = p;
                } else {
                    status = "⏳ Installing… Press Install when Android asks.";
                }
                show();
            });
        }, "setup-install").start();
    }

    /** The copy inside this app, or the newest one from the internet. */
    private InputStream apk() throws IOException {
        try {
            return getAssets().open("ClassCode.apk");
        } catch (IOException noCopy) {
            IOException last = noCopy;
            for (String link : LINKS) {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setInstanceFollowRedirects(true);
                    if (c.getResponseCode() == 200) return c.getInputStream();
                    last = new IOException("HTTP " + c.getResponseCode());
                } catch (IOException e) {
                    last = e;
                }
            }
            throw last;
        }
    }

    private void handle(Intent intent) {
        if (intent == null || !"net.classcode.setup.DONE".equals(intent.getAction())) return;
        int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) {
                try {
                    startActivity(ask);
                    return;
                } catch (Exception ignored) {
                    // fall through to the failure message
                }
            }
        }
        working = false;
        if (st == PackageInstaller.STATUS_SUCCESS) {
            status = "✅ ClassCode Remote is installed. Turn it on in Accessibility settings (step 3).";
        } else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) {
            status = "Install was cancelled. Press Install ClassCode Remote to try again.";
        } else if (st == PackageInstaller.STATUS_FAILURE_CONFLICT || st == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) {
            status = "Android wouldn't install it over the old ClassCode Remote. Uninstall the old one (step 1), then try again.";
        } else {
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            status = "Couldn't install" + (msg == null ? "." : ": " + msg);
        }
        if (page != null) show();
    }

    // ---------------------------------------------------------------- widgets --
    private void open(Intent intent) {
        try {
            startActivity(intent);
        } catch (Exception e) {
            status = "This TV doesn't have that settings page. Look for it in the TV's Settings app.";
            show();
        }
    }

    private TextView text(String s, int sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setPadding(0, dp(bold ? 16 : 4), 0, dp(4));
        page.addView(t);
        return t;
    }

    private Button button(String label, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTextColor(Color.WHITE);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(20), dp(12), dp(20), dp(12));
        b.setFocusable(true);
        b.setOnClickListener(click);
        final GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        bg.setColor(BLUE);
        b.setBackground(bg);
        // the TV remote's selection: a thick blue-and-white ring
        b.setOnFocusChangeListener((v, has) -> {
            bg.setStroke(has ? dp(5) : 0, has ? 0xFF0EA5E9 : Color.TRANSPARENT);
            bg.setColor(has ? 0xFF1D4ED8 : BLUE);
            v.setScaleX(has ? 1.05f : 1f);
            v.setScaleY(has ? 1.05f : 1f);
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        lp.bottomMargin = dp(8);
        page.addView(b, lp);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
