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
    static final int INK = 0xFF1C2333, MUTED = 0xFF5B6478, GREEN = 0xFF15803D, RED = 0xFFB91C1C, BLUE = 0xFF2563EB;

    private final Handler main = new Handler(Looper.getMainLooper());
    private LinearLayout page, col;
    private String status;
    private boolean working;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // classcode.net look: a soft light background, white cards with a thin border
        getWindow().setBackgroundDrawable(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] {0xFFEAF0FF, 0xFFF4F6FB, 0xFFF4F6FB}));
        ScrollView scroll = new ScrollView(this);
        LinearLayout outer = new LinearLayout(this);
        outer.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = dp(28);
        outer.setPadding(pad, pad, pad, pad);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        int w = Math.min(dp(900), getResources().getDisplayMetrics().widthPixels - 2 * pad);
        outer.addView(page, new LinearLayout.LayoutParams(w, LinearLayout.LayoutParams.WRAP_CONTENT));
        scroll.addView(outer);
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
        header();
        col = card(0, null, false);
        text("Installs ClassCode Remote so its switch in Accessibility settings can be turned on. "
                + "Android 13 and newer (and Google TV) block that switch for apps installed from a downloaded file, "
                + "so it turns itself off again.", 16, false, MUTED);
        if (status != null) text(status, 16, true, status.startsWith("✅") ? GREEN : status.startsWith("⏳") ? BLUE : RED);

        PackageInfo old = installed();
        boolean done = old != null && getPackageName().equals(installerOf());
        boolean step1 = old == null || done;
        col = card(1, "Uninstall the old ClassCode Remote", step1);
        if (old == null) text("✅ Not installed.", 15, false, GREEN);
        else if (done) text("✅ Installed by ClassCode Setup (version " + old.versionName + "). Nothing to uninstall.", 15, false, GREEN);
        else {
            text("Version " + old.versionName + " is installed from a file, so its switch is blocked. Uninstall it first.", 15, false, MUTED);
            button("Uninstall the old ClassCode Remote", v -> uninstall());
        }

        col = card(2, "Allow ClassCode Setup to install apps", canInstall());
        if (canInstall()) text("✅ Allowed.", 15, false, GREEN);
        else button("Allow installing apps", v -> allowInstalls());

        col = card(3, "Install ClassCode Remote", done);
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
            if (!b.isEnabled()) b.setAlpha(0.5f);
        }
        TextView foot = new TextView(this);
        foot.setText("classcode.net/setup");
        foot.setTextColor(MUTED);
        foot.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        foot.setGravity(Gravity.CENTER);
        page.addView(foot);
        page.post(() -> {
            if (page.findFocus() != null) return;
            for (View c : page.getFocusables(View.FOCUS_FORWARD)) {
                if (c instanceof Button && c.isEnabled()) {
                    c.requestFocus();
                    break;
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

    /** The top bar: the app's icon and name. */
    private void header() {
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(18), dp(14), dp(18), dp(14));
        GradientDrawable top = new GradientDrawable();
        top.setColor(Color.WHITE);
        top.setCornerRadius(dp(16));
        top.setStroke(dp(1), 0xFFDDE2EE);
        bar.setBackground(top);
        android.widget.ImageView icon = new android.widget.ImageView(this);
        icon.setImageDrawable(getApplicationInfo().loadIcon(getPackageManager()));
        bar.addView(icon, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView name = new TextView(this);
        name.setText("ClassCode Setup");
        name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        name.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        name.setTextColor(INK);
        name.setPadding(dp(14), 0, 0, 0);
        bar.addView(name);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(16);
        page.addView(bar, lp);
    }

    /** A white card; a step has a numbered circle that turns into a green tick when it's done. */
    private LinearLayout card(int step, String title, boolean ok) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(22), dp(18), dp(22), dp(20));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), ok ? 0xFFBBF7D0 : 0xFFDDE2EE);
        c.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(14);
        page.addView(c, lp);
        if (step > 0) {
            LinearLayout head = new LinearLayout(this);
            head.setGravity(Gravity.CENTER_VERTICAL);
            TextView n = new TextView(this);
            n.setText(ok ? "✓" : String.valueOf(step));
            n.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
            n.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            n.setTextColor(ok ? 0xFF166534 : Color.WHITE);
            n.setGravity(Gravity.CENTER);
            GradientDrawable round = new GradientDrawable();
            round.setShape(GradientDrawable.OVAL);
            round.setColor(ok ? 0xFFDCFCE7 : BLUE);
            n.setBackground(round);
            head.addView(n, new LinearLayout.LayoutParams(dp(40), dp(40)));
            TextView t = new TextView(this);
            t.setText(title);
            t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
            t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            t.setTextColor(INK);
            t.setPadding(dp(14), 0, 0, 0);
            head.addView(t);
            c.addView(head);
        }
        return c;
    }

    private TextView text(String s, int sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setPadding(0, dp(bold ? 12 : 6), 0, dp(4));
        col.addView(t);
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
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(16));
        bg.setColor(BLUE);
        b.setBackground(bg);
        b.setMinHeight(dp(52));
        if (Build.VERSION.SDK_INT >= 21) b.setStateListAnimator(null);
        // the TV remote's selection: a clean blue ring with a thin white line inside, and a small lift
        GradientDrawable outer = new GradientDrawable();
        outer.setCornerRadius(dp(18));
        outer.setStroke(dp(3), BLUE);
        GradientDrawable inner = new GradientDrawable();
        inner.setCornerRadius(dp(15));
        inner.setStroke(dp(2), Color.WHITE);
        android.graphics.drawable.LayerDrawable ring = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] {outer, inner});
        ring.setLayerInset(1, dp(3), dp(3), dp(3), dp(3));
        android.graphics.drawable.StateListDrawable fg = new android.graphics.drawable.StateListDrawable();
        fg.addState(new int[] {android.R.attr.state_focused}, ring);
        fg.addState(new int[] {}, new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
        b.setForeground(fg);
        if (Build.VERSION.SDK_INT >= 26) b.setDefaultFocusHighlightEnabled(false);
        b.setOnFocusChangeListener((v, has) -> v.animate().scaleX(has ? 1.03f : 1f).scaleY(has ? 1.03f : 1f).setDuration(110).start());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        lp.bottomMargin = dp(8);
        col.addView(b, lp);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
