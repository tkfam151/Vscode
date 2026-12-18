package net.classcode.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/**
 * ClassCode Remote, installed on the smartboard. It shows the code to type at
 * classcode.net/remote on a phone, and the switch that lets phones tap this board.
 */
public class MainActivity extends Activity {
    private static final int INK = 0xFF111827, MUTED = 0xFF6B7280, BLUE = 0xFF2563EB, LINE = 0xFFE5E7EB,
            GREEN = 0xFF16A34A, RED = 0xFFDC2626;

    private static final int SCREEN_REQUEST = 7;
    private LinearLayout page;
    // Without the accessibility service (a TV, or a board that won't turn it on), the app itself
    // still links to classcode.net/remote while it is open, so teachers can share their screen here.
    private RealtimeLink showLink;
    private ShareView showShare;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Problems.watch(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // ClassCode look: a navy-to-blue background over the whole screen, the app on a white card
        GradientDrawable sky = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {0xFF0B1F4D, 0xFF1E3A8A, 0xFF2563EB});
        getWindow().setBackgroundDrawable(sky);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.TRANSPARENT);
        scroll.setFillViewport(true);
        LinearLayout outer = new LinearLayout(this);
        outer.setOrientation(LinearLayout.VERTICAL);
        outer.setGravity(Gravity.CENTER_HORIZONTAL);
        outer.setPadding(dp(24), dp(28), dp(24), dp(28));
        TextView brand = new TextView(this);
        brand.setText("ClassCode");
        brand.setTextSize(22);
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        brand.setTextColor(Color.WHITE);
        brand.setLetterSpacing(0.04f);
        brand.setPadding(0, 0, 0, dp(14));
        outer.addView(brand);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(32), dp(24), dp(32), dp(32));
        GradientDrawable card = new GradientDrawable();
        card.setColor(Color.WHITE);
        card.setCornerRadius(dp(24));
        page.setBackground(card);
        if (Build.VERSION.SDK_INT >= 21) page.setElevation(dp(12));
        outer.addView(page, new LinearLayout.LayoutParams(cardWidth(), ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView foot = new TextView(this);
        foot.setText("classcode.net/remote");
        foot.setTextSize(14);
        foot.setTextColor(0xCCFFFFFF);
        foot.setPadding(0, dp(14), 0, 0);
        outer.addView(foot);
        scroll.addView(outer);
        setContentView(scroll);
        Updater.schedule(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        BoardService.listener = this::show;
        Updater.listener = this::show;
        Updater.front = this;
        show();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!overApps()) stopShowOnly(); // allowed over other apps: keep listening for a share
        Updater.listener = null;
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        stopShowOnly();
    }

    /** 🪟 True when "Display over other apps" is allowed for ClassCode. */
    private boolean overApps() {
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
    }

    private void askOverApps() {
        // Google TV can hide or break this screen, so try each way in turn
        Intent[] ways = Build.VERSION.SDK_INT >= 23 ? new Intent[] {
                new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())),
                new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)),
                new Intent(Settings.ACTION_SETTINGS)
        } : new Intent[] {new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))};
        for (Intent i : ways) {
            try {
                startActivity(i);
                return;
            } catch (Exception ignored) {
                // next way
            }
        }
        toast("This TV has no page for it. Use the adb line below from a computer.");
    }

    @Override
    public void onBackPressed() {
        if (showShare != null && showShare.showing()) showShare.stop();
        else super.onBackPressed();
    }

    // ------------------------------------------------------- show-only mode --
    private void startShowOnly() {
        if (showLink != null || BoardService.instance != null) return;
        // with "Display over other apps" the shared screen also shows over other apps
        showShare = new ShareView(overApps() ? getApplicationContext() : this);
        final ShareView share = showShare;
        showLink = new RealtimeLink(RealtimeLink.SUPABASE_URL, RealtimeLink.SUPABASE_KEY, BoardService.code(this), new RealtimeLink.Listener() {
            @Override
            public void onTouch(String action, float x, float y) {
                // tapping needs the accessibility service
            }

            @Override
            public void onLinkChanged(boolean connected) {
                runOnUiThread(MainActivity.this::show);
            }

            @Override
            public void onShare(String kind, JSONObject payload, RealtimeLink from) {
                share.handle(kind, payload, (event, p) -> {
                    try {
                        from.broadcast(event, p);
                    } catch (Exception ignored) {
                    }
                });
            }

            @Override
            public JSONObject info() throws org.json.JSONException {
                android.util.DisplayMetrics m = new android.util.DisplayMetrics();
                getWindowManager().getDefaultDisplay().getRealMetrics(m);
                JSONObject info = new JSONObject().put("name", BoardService.boardName(MainActivity.this))
                        .put("w", m.widthPixels).put("h", m.heightPixels).put("lan", new JSONArray());
                String key = share.publicKey();
                if (key != null) info.put("key", key);
                return info;
            }
        });
        showLink.start();
    }

    private void stopShowOnly() {
        if (showLink != null) showLink.stop();
        showLink = null;
        if (showShare != null) showShare.stop();
    }

    @Override
    protected void onPause() {
        super.onPause();
        BoardService.listener = null;
        if (Updater.front == this) Updater.front = null;
    }

    /** Draws the page again, keeping the TV remote on the same control. */
    private boolean showing;

    /** Rebuilds the page at most once per moment, however many things change at once (keeps a TV smooth). */
    private void show() {
        if (showing) return;
        showing = true;
        page.postDelayed(() -> {
            showing = false;
            if (isFinishing()) return;
            int keep = Focus.index(page);
            build();
            Focus.restore(page, keep);
        }, 150);
    }

    private void build() {
        page.removeAllViews();
        text("📺 ClassCode Remote", 30, true, INK);
        String problem = Problems.last(this);
        if (problem != null) {
            text("⚠ The app stopped last time. Please send a photo of this to whoever set up ClassCode:", 16, true, RED);
            text(problem, 12, false, MUTED);
            button("📤 Share this crash log", v -> shareText("ClassCode Remote crash log", problem), true);
            button("📋 Copy the crash log", v -> {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("ClassCode crash log", problem));
                toast("Copied. Paste it in a message to whoever set up ClassCode.");
            }, false);
            button("Hide this message", v -> {
                Problems.clear(this);
                show();
            }, false);
        }
        text("Tap this board from a phone. On the phone, go to classcode.net/remote and type the code shown here.", 16, false, MUTED);
        BoardService s = BoardService.instance;
        checklist(s != null);
        if (s == null) {
            text("First: turn on ClassCode Remote", 20, true, INK);
            text("Android only lets an app tap the screen once you allow it. Open Accessibility settings, find ClassCode Remote (it may be under Downloaded apps or Installed services) and turn it on. Then come back here.", 16, false, INK);
            button("Open Accessibility settings", v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)), true);
            if (restricted()) {
                text("⚠ Android is blocking this switch, so it turns itself off again: ClassCode Remote was installed from a downloaded file (for example with Downloader).", 16, true, RED);
                text("Fix it once: install ClassCode Setup from classcode.net/ClassCodeSetup.apk, open it, and follow its 3 steps (uninstall this app, allow installs, install). Then the switch stays on.", 15, false, INK);
            }
            text("If Android says it's a restricted setting: open App info, tap ⋮ at the top, choose Allow restricted settings, then try again. Google TV has no ⋮ menu: use ClassCode Setup.", 14, false, MUTED);
            button("Open App info", v -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))), false);
            if (Build.VERSION.SDK_INT >= 33) text("If the switch turns itself off again (Google TV has no ⋮ menu), Android blocked it because the app came from a file. Allow it once from a computer with adb: adb shell appops set " + getPackageName() + " ACCESS_RESTRICTED_SETTINGS allow, then turn the switch on again.", 13, false, MUTED);

            // Some TVs (Google TV) never let it be turned on. Showing a teacher's screen still works.
            startShowOnly();
            text("🖥 Show a teacher's screen (no switch needed)", 20, true, INK);
            text("While this app is open, a teacher, admin or owner can show their computer's screen here: on the computer, open classcode.net/remote, sign in, type this code and press 🖥 Share my screen. Press Back (or ✕ Stop showing) to hide it. Tapping from a phone needs the switch above.", 16, false, INK);
            text(BoardService.spaced(BoardService.code(this)), 48, true, INK);
            RealtimeLink l = showLink;
            if (l != null && l.connected()) text("🟢 Ready for a shared screen.", 16, true, GREEN);
            else text("⏳ Connecting to ClassCode… The board needs internet.", 16, true, RED);
            button("New code", v -> {
                stopShowOnly();
                BoardService.newCode(this);
                show();
            }, false);
            text("🪟 Display over other apps", 18, true, INK);
            if (overApps()) text("✅ Allowed: a shared screen shows even when another app is open, while ClassCode keeps running.", 14, false, GREEN);
            else {
                text("Allow it so a shared screen also shows over other apps. Turn on ClassCode Remote on the next screen.", 14, false, MUTED);
                button("Allow display over other apps", v -> askOverApps(), false);
                text("If that page shows an error (Google TV often hides it), allow it once from a computer with adb: adb shell appops set " + getPackageName() + " SYSTEM_ALERT_WINDOW allow", 13, false, MUTED);
            }
            installButton();
            updateSection();
            return;
        }
        stopShowOnly(); // the accessibility service links now

        Switch on = new Switch(this);
        on.setText("Let phones tap this board");
        on.setTextSize(18);
        on.setTextColor(INK);
        on.setChecked(BoardService.isOn(this));
        on.setPadding(0, dp(8), 0, dp(8));
        on.setOnCheckedChangeListener((v, checked) -> BoardService.setOn(this, checked));
        add(on);
        if (!BoardService.isOn(this)) {
            text("Phones can't tap this board right now.", 16, false, MUTED);
        } else {
            text("On the phone, open", 16, false, MUTED);
            text("classcode.net/remote", 30, true, BLUE);
            text("and type this code", 16, false, MUTED);
            text(BoardService.spaced(BoardService.code(this)), 48, true, INK);
            if (s.linked()) text("🟢 Ready. Phones can link now.", 16, true, GREEN);
            else text("⏳ Connecting to ClassCode… The board needs internet.", 16, true, RED);
            button("New code", v -> {
                BoardService.newCode(this);
                toast("Linked phones need the new code now.");
                show();
            }, false);

            text("🖥 Screen view for teachers", 18, true, INK);
            if (ScreenService.running()) {
                text("On. Teachers, admins and owners who sign in on classcode.net/remote and tap ⚡ Faster (on this Wi-Fi) can see this screen and touch anywhere. " + BoardService.watchers() + " watching now.", 14, false, MUTED);
                button("Turn off screen view", v -> startService(new Intent(this, ScreenService.class).setAction(ScreenService.ACTION_STOP)), false);
            } else {
                text("Off. Without it, signed-in teachers can still touch anywhere, but can't see the screen. Phones that aren't signed in as a teacher, admin or owner only get the TAP button.", 14, false, MUTED);
                button("Turn on screen view", v -> askForScreen(), false);
            }

            text("🖥 Show a teacher's computer here", 18, true, INK);
            text("Teachers, admins and owners can show their computer's screen on this board: on the computer, open classcode.net/remote, sign in, type this code and press 🖥 Share my screen. Tap ✕ Stop showing on the board to hide it.", 14, false, MUTED);

            List<String> ips = BoardService.addresses();
            if (s.port() > 0 && !ips.isEmpty()) {
                text("Faster on the same Wi-Fi", 18, true, INK);
                text("If the phone is on the same Wi-Fi as this board, you can open this in its web browser instead, with the same code. Taps get there quicker:", 14, false, MUTED);
                for (String ip : ips) text(ip + ":" + s.port(), 22, true, BLUE);
            } else if (s.failed()) {
                text("The same-Wi-Fi option couldn't start. classcode.net/remote still works.", 14, false, MUTED);
            }
        }
        text("Anyone with the code can tap this screen, so only share it with people you trust. Tap New code to unlink every phone. To stop completely, turn ClassCode Remote off in Accessibility settings.", 14, false, MUTED);
        button("Open Accessibility settings", v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)), false);
        installButton();
        updateSection();
    }

    /** 🔄 Updates by itself from the latest ClassCode release (see Updater). */
    private void updateSection() {
        text("🔄 Updates (version " + Updater.version(this) + ")", 18, true, INK);
        Switch auto = new Switch(this);
        auto.setText("Update by itself");
        auto.setTextSize(16);
        auto.setTextColor(INK);
        auto.setChecked(Updater.isOn(this));
        auto.setOnCheckedChangeListener((v, on) -> Updater.setOn(this, on));
        add(auto);
        String st = Updater.status(this);
        text(st.isEmpty() ? "Checks every 6 hours and installs new versions. It waits while a teacher's screen is showing." : st, 14, false, MUTED);
        button("Check for updates", v -> Updater.check(this, true), false);
    }

    /** 📦 APK and APKM installer (APKM bundles don't open on a TV by themselves). */
    private void installButton() {
        text("📦 Install an app", 18, true, INK);
        text("Install an APK or APKM file you downloaded, or one from a link.", 14, false, MUTED);
        button("Install an APK or APKM", v -> open(new Intent(this, InstallActivity.class)), false);
    }

    // ------------------------------------------------------------ screen view --
    private void askForScreen() {
        MediaProjectionManager m = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        try {
            startActivityForResult(m.createScreenCaptureIntent(), SCREEN_REQUEST);
        } catch (ActivityNotFoundException e) {
            toast("This board can't share its screen.");
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != SCREEN_REQUEST) {
            super.onActivityResult(request, result, data);
            return;
        }
        if (result != RESULT_OK || data == null) {
            toast("Screen view stays off.");
            return;
        }
        Intent i = new Intent(this, ScreenService.class).putExtra(ScreenService.EXTRA_RESULT, result).putExtra(ScreenService.EXTRA_DATA, data);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i);
        else startService(i);
    }

    // ------------------------------------------------------------------ helpers --
    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void add(View v) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        page.addView(v, lp);
        Focus.mark(v);
    }

    /**
     * ✅ Setup checklist: what the remote needs, each with its state and a button to the exact
     * settings page. Android never lets an app turn these on by itself, so each is one tap for the owner.
     */
    private void checklist(boolean serviceOn) {
        text("✅ Setup checklist", 20, true, INK);
        boolean blocked = restricted();
        row(!blocked, "Installed so its switch can be turned on", "Installed from a file, so Android blocks the switch: use ClassCode Setup (classcode.net/ClassCodeSetup.apk)",
                null, null);
        row(serviceOn, "ClassCode Remote switch is on (phones can tap this board)", "ClassCode Remote switch is off",
                "Open Accessibility settings", () -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        boolean installs = Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
        row(installs, "Can install updates", "Can't install updates yet",
                "Allow installing apps", () -> open(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))));
        if (!serviceOn) row(overApps(), "Shows a shared screen over other apps", "Can't show over other apps yet",
                "Allow display over other apps", this::askOverApps);
        text("Installed by: " + installer() + " · Android " + Build.VERSION.RELEASE, 13, false, MUTED);
        final String log = BoardService.log(this);
        if (!log.isEmpty()) {
            text("🧾 What the switch did:\n" + log.trim(), 12, false, MUTED);
            button("📤 Share this with whoever set up ClassCode", v -> shareText("ClassCode Remote switch log",
                    "Installed by: " + installer() + "\nAndroid " + Build.VERSION.RELEASE + ", " + Build.MODEL + ", app " + Updater.version(this) + "\n" + log), false);
        }
    }

    private String installer() {
        try {
            String p = Build.VERSION.SDK_INT >= 30 ? getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName()
                    : getPackageManager().getInstallerPackageName(getPackageName());
            if (p == null) return "a file or a computer";
            if (p.equals("net.classcode.setup")) return "ClassCode Setup ✅";
            return p;
        } catch (Throwable t) {
            return "unknown";
        }
    }

    private void row(boolean ok, String yes, String no, String label, Runnable fix) {
        text((ok ? "✅ " : "⬜ ") + (ok ? yes : no), 15, !ok, ok ? GREEN : INK);
        if (!ok && label != null) button(label, v -> fix.run(), false);
    }

    private void shareText(String subject, String body) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, body);
        try {
            startActivity(Intent.createChooser(send, subject));
        } catch (Exception e) {
            toast("This board can't share. Take a photo of the screen instead.");
        }
    }

    /** Android 13+ blocks the Accessibility switch of an app installed from a downloaded file. */
    private boolean restricted() {
        if (Build.VERSION.SDK_INT < 33) return false;
        try {
            android.app.AppOpsManager ops = (android.app.AppOpsManager) getSystemService(APP_OPS_SERVICE);
            int mode = ops.unsafeCheckOpNoThrow("android:access_restricted_settings", android.os.Process.myUid(), getPackageName());
            return mode == android.app.AppOpsManager.MODE_ERRORED;
        } catch (Throwable t) {
            return false;
        }
    }

    private int cardWidth() {
        return Math.min(dp(760), getResources().getDisplayMetrics().widthPixels - dp(48));
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        // turned or resized: the card follows the new width, the background already fills it
        ViewGroup.LayoutParams lp = page.getLayoutParams();
        lp.width = cardWidth();
        page.setLayoutParams(lp);
    }

    private void text(CharSequence s, float sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.15f);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        if (sp >= 40) {
            // the board's code: a big tile that is easy to read from the back of the room
            t.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
            t.setLetterSpacing(0.12f);
            t.setGravity(Gravity.CENTER);
            t.setTextColor(0xFF1E3A8A);
            t.setPadding(dp(16), dp(18), dp(16), dp(18));
            GradientDrawable tile = new GradientDrawable();
            tile.setColor(0xFFEFF6FF);
            tile.setCornerRadius(dp(18));
            tile.setStroke(dp(2), 0xFFBFDBFE);
            t.setBackground(tile);
        } else if (bold && sp >= 18 && page.getChildCount() > 0) {
            t.setPadding(0, dp(14), 0, 0); // a section heading: a little room above
        }
        add(t);
    }

    private void button(String label, View.OnClickListener click, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setMinHeight(dp(56));
        b.setTextColor(primary ? Color.WHITE : INK);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(14));
        bg.setColor(primary ? BLUE : 0xFFF8FAFC);
        bg.setStroke(dp(1), primary ? BLUE : 0xFFCBD5E1);
        b.setBackground(bg);
        b.setOnClickListener(click);
        add(b);
    }

    private void open(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            toast("This board doesn't have that settings page. Look for Accessibility in its Settings app.");
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
