package net.classcode.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * 📦 Install an app: installs an .apk, or an .apkm / .apks / .xapk bundle of split APKs (which a
 * TV's own installer can't open), with Android's PackageInstaller. The file can come from
 * "Open with" in a browser or file manager, from Choose a file, or from a link typed here.
 * Android always asks before it installs anything.
 */
public class InstallActivity extends Activity {
    private static final int INK = 0xFF111827, MUTED = 0xFF6B7280, BLUE = 0xFF2563EB, LINE = 0xFFE5E7EB,
            GREEN = 0xFF16A34A, RED = 0xFFDC2626;
    private static final int PICK = 11;
    private static final String RESULT = "net.classcode.app.INSTALL_RESULT";
    private static final List<String> ABIS = Arrays.asList("arm64_v8a", "armeabi_v7a", "armeabi", "x86", "x86_64", "mips", "mips64");

    private final Handler main = new Handler(Looper.getMainLooper());
    private LinearLayout page;
    private TextView status;
    private EditText link;
    private volatile boolean busy;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Problems.watch(this);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(0xFFF8FAFC);
        scroll.setFillViewport(true);
        LinearLayout outer = new LinearLayout(this);
        outer.setGravity(Gravity.CENTER_HORIZONTAL);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(24), dp(24), dp(24), dp(32));
        outer.addView(page, new LinearLayout.LayoutParams(Math.min(dp(640), getResources().getDisplayMetrics().widthPixels), ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.addView(outer);
        setContentView(scroll);

        text("📦 Install an app", 28, true, INK);
        text("Installs an APK, or an APKM, APKS or XAPK bundle that the TV can't open by itself. Download it in the browser, then use Open with ClassCode on the file, Choose a file, or type its link below. Android asks before it installs anything.", 16, false, MUTED);
        status = text("", 16, true, INK);
        button("Choose a file", v -> choose(), true);
        text("Or download from a link", 18, true, INK);
        link = new EditText(this);
        link.setHint("https://… .apk or .apkm");
        link.setSingleLine(true);
        link.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        link.setImeOptions(EditorInfo.IME_ACTION_GO);
        link.setOnEditorActionListener((v, id, e) -> {
            download();
            return true;
        });
        add(link);
        button("Download and install", v -> download(), false);
        text("If Android stops it: turn on Install unknown apps for ClassCode Remote (Settings → Apps → Security & restrictions on Google TV, or the button below), then try again.", 14, false, MUTED);
        button("Allow installing apps", v -> allowInstalls(), false);
        Focus.restore(page, 0);
        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        if (intent == null) return;
        if (RESULT.equals(intent.getAction())) {
            result(intent);
        } else if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            fromUri(intent.getData());
        }
    }

    // ------------------------------------------------------------ getting it --
    private void choose() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try {
            startActivityForResult(i, PICK);
        } catch (ActivityNotFoundException e) {
            try {
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
            } catch (ActivityNotFoundException e2) {
                say("This TV has no file picker. Use Open with ClassCode on the downloaded file, or type its link below.", RED);
            }
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK && result == RESULT_OK && data != null && data.getData() != null) fromUri(data.getData());
        else super.onActivityResult(request, result, data);
    }

    private void fromUri(final Uri uri) {
        if (busy) return;
        busy = true;
        say("Reading the file…", INK);
        new Thread(() -> {
            try {
                File f = fresh();
                try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(f)) {
                    if (in == null) throw new IOException("can't open the file");
                    copy(in, out);
                }
                install(f);
            } catch (Exception e) {
                fail("Couldn't read that file: " + e.getMessage());
            }
        }, "install-read").start();
    }

    private void download() {
        final String u = link.getText().toString().trim();
        if (!u.matches("(?i)https?://\\S+")) {
            say("Type a link that starts with https://", RED);
            return;
        }
        if (busy) return;
        busy = true;
        say("Downloading…", INK);
        new Thread(() -> {
            try {
                File f = fresh();
                URL url = new URL(u);
                for (int hops = 0; ; hops++) {
                    HttpURLConnection c = (HttpURLConnection) url.openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setInstanceFollowRedirects(false);
                    c.setRequestProperty("User-Agent", "ClassCodeRemote");
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400 && c.getHeaderField("Location") != null && hops < 5) {
                        url = new URL(url, c.getHeaderField("Location"));
                        c.disconnect();
                        if (!url.getProtocol().matches("https?")) throw new IOException("bad redirect");
                        continue;
                    }
                    if (code != 200) throw new IOException("the site answered " + code);
                    try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                        copy(in, out);
                    } finally {
                        c.disconnect();
                    }
                    break;
                }
                install(f);
            } catch (Exception e) {
                fail("Couldn't download it: " + e.getMessage());
            }
        }, "install-download").start();
    }

    private File fresh() {
        File f = new File(getCacheDir(), "install.bin");
        if (f.exists()) f.delete();
        return f;
    }

    private void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[65536];
        long total = 0, shown = 0;
        for (int n; (n = in.read(buf)) > 0; ) {
            out.write(buf, 0, n);
            total += n;
            if (total - shown > 4 << 20) {
                shown = total;
                final long mb = total >> 20;
                main.post(() -> status.setText("⏳ " + mb + " MB…"));
            }
        }
    }

    // ------------------------------------------------------------- installing --
    /** Picks the APKs to install: the file itself, or the ones inside a bundle. */
    private void install(File f) throws Exception {
        ZipFile zip;
        try {
            zip = new ZipFile(f);
        } catch (IOException e) {
            throw new IOException("it isn't an APK or APKM. An APKM that is locked (encrypted, from older APKMirror downloads) can't be opened: download it again, or get the APK");
        }
        try {
            if (zip.getEntry("AndroidManifest.xml") != null) {
                write(f, null, null);
                return;
            }
            List<ZipEntry> apks = new ArrayList<>();
            Enumeration<? extends ZipEntry> all = zip.entries();
            while (all.hasMoreElements()) {
                ZipEntry e = all.nextElement();
                String n = e.getName();
                if (!e.isDirectory() && n.toLowerCase(Locale.ROOT).endsWith(".apk") && !n.contains("..")) apks.add(e);
            }
            if (apks.isEmpty()) throw new IOException("there's no app inside it. A locked (encrypted) APKM can't be opened: download it again, or get the APK");
            write(null, zip, keep(apks));
        } finally {
            zip.close();
        }
    }

    /** Leaves out the processor splits this TV can't use (the rest are harmless). */
    private static List<ZipEntry> keep(List<ZipEntry> apks) {
        List<String> mine = new ArrayList<>();
        for (String a : Build.SUPPORTED_ABIS) mine.add(a.replace('-', '_'));
        List<ZipEntry> out = new ArrayList<>();
        boolean anyAbi = false;
        for (ZipEntry e : apks) {
            String abi = abiOf(e.getName());
            if (abi == null || mine.contains(abi)) out.add(e);
            if (abi != null && mine.contains(abi)) anyAbi = true;
        }
        if (!anyAbi) {
            // no split for this processor: keep them all and let Android decide
            boolean hadAbi = false;
            for (ZipEntry e : apks) if (abiOf(e.getName()) != null) hadAbi = true;
            if (hadAbi) return apks;
        }
        return out;
    }

    private static String abiOf(String name) {
        String n = name.substring(name.lastIndexOf('/') + 1).toLowerCase(Locale.ROOT);
        if (!n.startsWith("split_config.")) return null;
        String part = n.substring("split_config.".length(), n.length() - 4);
        return ABIS.contains(part) ? part : null;
    }

    private void write(File single, ZipFile zip, List<ZipEntry> parts) throws Exception {
        main.post(() -> status.setText("⏳ Getting it ready to install…"));
        PackageInstaller pi = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        // always let the owner say yes, even for updates of apps installed from here
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
        int id = pi.createSession(params);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            if (single != null) {
                try (InputStream in = new java.io.FileInputStream(single); OutputStream out = s.openWrite("base.apk", 0, single.length())) {
                    copy(in, out);
                    s.fsync(out);
                }
            } else {
                int i = 0;
                for (ZipEntry e : parts) {
                    try (InputStream in = zip.getInputStream(e); OutputStream out = s.openWrite("part" + (i++) + ".apk", 0, e.getSize())) {
                        copy(in, out);
                        s.fsync(out);
                    }
                }
            }
            Intent back = new Intent(this, InstallActivity.class).setAction(RESULT);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getActivity(this, id, back, flags).getIntentSender());
        } catch (Exception e) {
            try {
                pi.abandonSession(id);
            } catch (Exception ignored) {
            }
            throw e;
        }
        main.post(() -> status.setText("⏳ Installing… Android may ask you to confirm."));
    }

    private void result(Intent intent) {
        int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                try {
                    startActivity(confirm);
                    return;
                } catch (Exception e) {
                    fail("Android couldn't show the install question.");
                    return;
                }
            }
        }
        busy = false;
        if (st == PackageInstaller.STATUS_SUCCESS) {
            say("✅ Installed. You can open it from the TV's apps.", GREEN);
        } else {
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            if (st == PackageInstaller.STATUS_FAILURE_ABORTED) say("Not installed (cancelled).", RED);
            else if (st == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE) say("This app doesn't work on this TV" + (msg == null ? "." : ": " + msg), RED);
            else if (st == PackageInstaller.STATUS_FAILURE_CONFLICT) say("A different version is already installed and can't be replaced. Uninstall it first, then try again.", RED);
            else if (st == PackageInstaller.STATUS_FAILURE_STORAGE) say("Not enough space on the TV.", RED);
            else say("Not installed" + (msg == null ? "." : ": " + msg), RED);
        }
    }

    private void allowInstalls() {
        Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))
                : new Intent(Settings.ACTION_SECURITY_SETTINGS);
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
            } catch (ActivityNotFoundException e2) {
                say("Open Settings → Apps → Security & restrictions → Unknown sources, and turn on ClassCode Remote.", RED);
            }
        }
    }

    // ------------------------------------------------------------------ helpers --
    private void fail(final String msg) {
        busy = false;
        say(msg, RED);
    }

    private void say(final String msg, final int color) {
        main.post(() -> {
            status.setText(msg);
            status.setTextColor(color);
            status.requestFocus();
        });
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void add(View v) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        page.addView(v, lp);
        Focus.mark(v);
    }

    private TextView text(CharSequence s, float sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        add(t);
        return t;
    }

    private void button(String label, View.OnClickListener click, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setMinHeight(dp(56));
        b.setTextColor(primary ? Color.WHITE : INK);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(12));
        bg.setColor(primary ? BLUE : Color.WHITE);
        bg.setStroke(dp(1), primary ? BLUE : LINE);
        b.setBackground(bg);
        b.setOnClickListener(click);
        add(b);
    }
}
