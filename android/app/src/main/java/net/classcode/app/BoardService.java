package net.classcode.app;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Path;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Runs on the board. Once the owner turns on "ClassCode Remote" in Accessibility settings, it
 * taps the screen where a linked phone says. Phones reach it through classcode.net/remote
 * (RealtimeLink) or, on the same Wi-Fi, straight at the board's own address (RemoteServer).
 */
public class BoardService extends AccessibilityService implements RealtimeLink.Listener {
    /** Letters and numbers that are hard to mix up (no 0/O, 1/I/L). */
    private static final String CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static volatile BoardService instance;
    /** Called on the main thread when the service or its server starts or stops. */
    static Runnable listener;

    private static final int TAP = 0, DOWN = 1, MOVE = 2, UP = 3, BACK = 4, HOME = 5, RECENTS = 6,
            KEY_UP = 7, KEY_DOWN = 8, KEY_LEFT = 9, KEY_RIGHT = 10, KEY_OK = 11;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<float[]> queue = new ArrayDeque<>();
    private boolean busy;
    private GestureDescription.StrokeDescription held; // a finger kept down (Android 8+)
    private boolean pressed; // a finger kept down (Android 7)
    private float startX, startY, lastX, lastY;
    private long pressedAt;

    private volatile RemoteServer server;
    private volatile int port;
    private volatile boolean failed;
    private RealtimeLink link;
    private ShareView share;
    /** 🌍 Signed-in teachers' phones that see and touch this board over the internet. */
    final RemoteView view = new RemoteView(this);
    private View landscape; // 🔄 an invisible window that keeps the screen in landscape
    private WifiManager.WifiLock fastWifi, awakeWifi;

    // ---------------------------------------------------------------- settings --
    /** A short record of what the service did and when, shown in the app's checklist (last 15 lines). */
    static void log(Context c, String what) {
        try {
            SharedPreferences p = prefs(c);
            String when = new java.text.SimpleDateFormat("MM-dd HH:mm:ss", Locale.ROOT).format(new java.util.Date());
            String all = p.getString("svclog", "") + when + " " + what + "\n";
            String[] lines = all.split("\n");
            if (lines.length > 15) {
                StringBuilder b = new StringBuilder();
                for (int i = lines.length - 15; i < lines.length; i++) b.append(lines[i]).append('\n');
                all = b.toString();
            }
            p.edit().putString("svclog", all).commit();
        } catch (Throwable ignored) {
        }
    }

    static String log(Context c) {
        return prefs(c).getString("svclog", "");
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("board", MODE_PRIVATE);
    }

    /** The 8-character code that links phones to this board. */
    static String code(Context c) {
        String code = prefs(c).getString("code", null);
        return code != null && code.length() == 8 ? code : newCode(c);
    }

    static String newCode(Context c) {
        SecureRandom r = new SecureRandom();
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 8; i++) b.append(CODE_CHARS.charAt(r.nextInt(CODE_CHARS.length())));
        String code = b.toString();
        prefs(c).edit().putString("code", code).commit();
        BoardService s = instance;
        if (s != null && s.server != null) {
            s.stopRemote();
            s.startRemote();
        }
        return code;
    }

    /** "K7QM2XPA" -> "K7QM 2XPA" */
    static String spaced(String code) {
        return code.substring(0, 4) + " " + code.substring(4);
    }

    /** Phones only accept codes typed with these letters; anything else is ignored. */
    static String clean(String typed) {
        return typed == null ? "" : typed.toUpperCase(Locale.ROOT).replaceAll("[^0-9A-Z]", "");
    }

    static boolean isOn(Context c) {
        return prefs(c).getBoolean("on", true);
    }

    static void setOn(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply();
        BoardService s = instance;
        if (s != null) {
            try {
                if (on) s.startRemote();
                else s.stopRemote();
            } catch (Throwable t) {
                Problems.save(c, t); // keep the service on
            }
        }
    }

    int port() {
        return port;
    }

    boolean failed() {
        return failed;
    }

    boolean linked() {
        RealtimeLink l = link;
        return l != null && l.connected();
    }

    // ------------------------------------------------- RealtimeLink.Listener --
    @Override
    public void onTouch(String action, float x, float y) {
        // classcode.net/remote: anyone with the code, so only the TAP button works
        performAs(false, action, x, y);
    }

    // ------------------------------------------------------- who may do what --
    /**
     * Without a teacher, admin or owner sign-in, a phone can only press and release in the
     * middle of the screen (the TAP button). Signed-in staff can touch anywhere and use
     * Back, Home and Apps.
     */
    void performAs(boolean staff, String action, float x, float y) {
        if (!staff) {
            if (!action.equals("down") && !action.equals("up") && !action.equals("tap")) return;
            x = 0.5f;
            y = 0.5f;
        }
        perform(action, x, y);
    }

    /** Asks ClassCode whether this sign-in belongs to a teacher, admin or owner. */
    static boolean checkStaff(String token) {
        if (token == null || token.length() > 8192 || !token.matches("[A-Za-z0-9._~+/=-]+")) return false;
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(RealtimeLink.SUPABASE_URL + "/rest/v1/rpc/is_staff").openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(10000);
            c.setReadTimeout(10000);
            c.setDoOutput(true);
            c.setRequestProperty("apikey", RealtimeLink.SUPABASE_KEY);
            c.setRequestProperty("Authorization", "Bearer " + token);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = c.getOutputStream()) {
                o.write("{}".getBytes("UTF-8"));
            }
            if (c.getResponseCode() != 200) return false;
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[256];
                for (int n; (n = in.read(buf)) > 0 && b.size() < 1024; ) b.write(buf, 0, n);
            }
            return b.toString("UTF-8").trim().equals("true");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ------------------------------------------------------------ screen view --
    /** How many signed-in staff phones are connected (screen frames go to them). */
    ShareCrypto crypto() {
        ShareView v = share;
        return v == null ? null : v.crypto();
    }

    static int watchers() {
        BoardService s = instance;
        RemoteServer r = s == null ? null : s.server;
        return (r == null ? 0 : r.staffCount()) + (s == null ? 0 : s.view.count());
    }

    static void frame(byte[] jpeg) {
        BoardService s = instance;
        if (s != null) s.view.frame(jpeg, s.link);
        RemoteServer r = s == null ? null : s.server;
        if (r != null) r.sendScreen(jpeg);
    }

    static void screenChanged(boolean on) {
        BoardService s = instance;
        RemoteServer r = s == null ? null : s.server;
        if (r != null) r.screenState(on);
        changed();
    }

    // ------------------------------------------------------ 🖥 share my screen --
    @Override
    public void onShare(String kind, JSONObject payload, final RealtimeLink from) {
        if (kind.equals("view") || kind.equals("vt") || kind.equals("vs")) {
            view.handle(kind, payload, from);
            return;
        }
        ShareView v = share;
        if (v != null) v.handle(kind, payload, (event, p) -> {
            try {
                from.broadcast(event, p);
            } catch (Exception ignored) {
            }
        });
    }

    @Override
    public void onLinkChanged(boolean connected) {
        changed();
    }

    @Override
    public JSONObject info() throws JSONException {
        int[] s = screenSize();
        JSONArray lan = new JSONArray();
        if (port > 0) for (String ip : addresses()) lan.put(ip + ":" + port);
        JSONObject info = new JSONObject().put("name", boardName(this)).put("w", s[0]).put("h", s[1]).put("lan", lan);
        ShareView v = share;
        String key = v == null ? null : v.publicKey();
        if (key != null) info.put("key", key); // teachers on a computer can share their screen here
        info.put("screen", ScreenService.running()).put("keys", Build.VERSION.SDK_INT >= 33).put("v", 2);
        return info;
    }

    static String boardName(Context c) {
        String n = null;
        try {
            n = Settings.Global.getString(c.getContentResolver(), "device_name");
        } catch (Exception ignored) {
        }
        if (n == null || n.trim().isEmpty()) n = Build.MODEL;
        return n.trim();
    }

    /** This board's addresses on the local network, Wi-Fi and wired first. */
    static List<String> addresses() {
        List<String> first = new ArrayList<>(), rest = new ArrayList<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String name = ni.getName() == null ? "" : ni.getName();
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    (name.startsWith("wlan") || name.startsWith("eth") ? first : rest).add(a.getHostAddress());
                }
            }
        } catch (Exception ignored) {
        }
        first.addAll(rest);
        return first;
    }

    int[] screenSize() {
        DisplayMetrics m = new DisplayMetrics();
        ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
        return new int[] {m.widthPixels, m.heightPixels};
    }

    // --------------------------------------------------------------- lifecycle --
    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        log(this, "switch turned on: service started");
        instance = this;
        try {
            Problems.watch(this);
            Updater.schedule(this);
            if (share == null) share = new ShareView(this);
            applyLandscape();
            if (isOn(this)) startRemote();
            log(this, "service ready");
        } catch (Throwable t) {
            // keep the service on: the problem is shown in the ClassCode app
            log(this, "problem while starting: " + t);
            Problems.save(this, t);
        }
        changed();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        log(this, "Android stopped the service (switch off, app updated, or blocked)");
        shutdown();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        shutdown();
        super.onDestroy();
    }

    private void shutdown() {
        try {
            stopRemote();
        } catch (Throwable t) {
            Problems.save(this, t);
        }
        if (landscape != null) {
            try {
                ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(landscape);
            } catch (Throwable ignored) {
            }
            landscape = null;
        }
        if (instance == this) instance = null;
        changed();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
    }

    @Override
    public void onInterrupt() {
        log(this, "interrupted by Android");
    }

    static void changed() {
        new Handler(Looper.getMainLooper()).post(() -> {
            Runnable l = listener;
            if (l != null) l.run();
        });
    }

    void startRemote() {
        if (server != null) return;
        failed = false;
        keepWifiAwake(true);
        link = new RealtimeLink(RealtimeLink.SUPABASE_URL, RealtimeLink.SUPABASE_KEY, code(this), this);
        link.start();
        final RemoteServer s = new RemoteServer(this);
        server = s;
        new Thread(() -> {
            int p;
            try {
                p = s.start();
            } catch (IOException e) {
                p = 0;
            }
            final int got = p;
            main.post(() -> {
                if (server != s) {
                    s.stop();
                    return;
                }
                if (got == 0) {
                    server = null;
                    failed = true;
                } else {
                    port = got;
                }
                changed();
            });
        }, "remote-start").start();
    }

    void stopRemote() {
        keepWifiAwake(false);
        if (share != null) share.stop();
        if (link != null) link.stop();
        link = null;
        final RemoteServer s = server;
        server = null;
        port = 0;
        if (s != null) new Thread(s::stop, "remote-stop").start();
        changed();
    }

    /** Android lets Wi-Fi doze between packets, which can add a lot of delay to each tap. */
    @SuppressWarnings("deprecation")
    private void keepWifiAwake(boolean on) {
        try {
            if (on) {
                WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                if (wifi == null) return;
                if (awakeWifi == null) {
                    awakeWifi = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "classcode-remote");
                    awakeWifi.setReferenceCounted(false);
                }
                awakeWifi.acquire();
                if (Build.VERSION.SDK_INT >= 29) {
                    if (fastWifi == null) {
                        fastWifi = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "classcode-remote-fast");
                        fastWifi.setReferenceCounted(false);
                    }
                    fastWifi.acquire();
                }
            } else {
                if (awakeWifi != null && awakeWifi.isHeld()) awakeWifi.release();
                if (fastWifi != null && fastWifi.isHeld()) fastWifi.release();
            }
        } catch (Exception ignored) {
            // a board without Wi-Fi (wired) or one that refuses: carry on
        }
    }

    // ---------------------------------------------------------------- touches --
    /** From the server threads: x and y are 0..1 across the board's screen. */
    void perform(String action, final float x, final float y) {
        final int op;
        switch (action) {
            case "tap": op = TAP; break;
            case "down": op = DOWN; break;
            case "move": op = MOVE; break;
            case "up": op = UP; break;
            case "back": op = BACK; break;
            case "home": op = HOME; break;
            case "recents": op = RECENTS; break;
            case "dpad_up": op = KEY_UP; break;
            case "dpad_down": op = KEY_DOWN; break;
            case "dpad_left": op = KEY_LEFT; break;
            case "dpad_right": op = KEY_RIGHT; break;
            case "dpad_ok": op = KEY_OK; break;
            default: return;
        }
        main.post(() -> {
            float[] last = queue.peekLast();
            if (op == MOVE && last != null && last[0] == MOVE) {
                last[1] = x;
                last[2] = y;
            } else queue.add(new float[] {op, x, y});
            pump();
        });
    }

    private static float place(float v, int size) {
        if (Float.isNaN(v)) v = 0.5f;
        return Math.max(0, Math.min(size - 1, v * size));
    }

    private static Path point(float x, float y) {
        Path p = new Path();
        p.moveTo(x, y);
        return p;
    }

    /** Runs the waiting touches in order, one gesture at a time. */
    private void pump() {
        while (!busy && !queue.isEmpty()) {
            float[] o = queue.poll();
            int op = (int) o[0];
            int[] size = screenSize();
            float x = place(o[1], size[0]), y = place(o[2], size[1]);
            if (noTouch() && (op == TAP || op == DOWN || op == MOVE || op == UP)) {
                tvTouch(op, x, y, o[1] == 0.5f && o[2] == 0.5f);
                continue;
            }
            switch (op) {
                case KEY_UP:
                case KEY_DOWN:
                case KEY_LEFT:
                case KEY_RIGHT:
                case KEY_OK:
                    key(op);
                    break;
                case BACK:
                    performGlobalAction(GLOBAL_ACTION_BACK);
                    break;
                case HOME:
                    performGlobalAction(GLOBAL_ACTION_HOME);
                    break;
                case RECENTS:
                    performGlobalAction(GLOBAL_ACTION_RECENTS);
                    break;
                case TAP:
                    held = null;
                    pressed = false;
                    send(new GestureDescription.StrokeDescription(point(x, y), 0, 30));
                    break;
                case DOWN:
                    startX = lastX = x;
                    startY = lastY = y;
                    if (Build.VERSION.SDK_INT >= 26) {
                        held = new GestureDescription.StrokeDescription(point(x, y), 0, 20, true);
                        send(held);
                    } else {
                        pressed = true;
                        pressedAt = SystemClock.uptimeMillis();
                    }
                    break;
                case MOVE:
                    if (Build.VERSION.SDK_INT >= 26 && held != null) {
                        Path p = new Path();
                        p.moveTo(lastX, lastY);
                        p.lineTo(x, y);
                        lastX = x;
                        lastY = y;
                        held = held.continueStroke(p, 0, 20, true);
                        send(held);
                    } else if (pressed) {
                        lastX = x;
                        lastY = y;
                    }
                    break;
                case UP:
                    if (Build.VERSION.SDK_INT >= 26) {
                        if (held != null) {
                            GestureDescription.StrokeDescription end = held.continueStroke(point(lastX, lastY), 0, 20, false);
                            held = null;
                            send(end);
                        }
                    } else if (pressed) {
                        // Android 7 can't keep a finger down, so the whole press is played when it ends
                        pressed = false;
                        long ms = Math.max(30, Math.min(SystemClock.uptimeMillis() - pressedAt, 10000));
                        Path p = new Path();
                        p.moveTo(startX, startY);
                        if (startX != lastX || startY != lastY) p.lineTo(lastX, lastY);
                        send(new GestureDescription.StrokeDescription(p, 0, ms));
                    }
                    break;
                default:
                    break;
            }
        }
    }

    // ------------------------------------------------------- TVs (no touchscreen) --
    private Boolean touchless;

    /** A TV (Google TV, Chromecast) has no touchscreen, and its apps ignore pretend touches. */
    private boolean noTouch() {
        if (touchless == null) touchless = !getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_TOUCHSCREEN);
        return touchless;
    }

    /** The TV remote's arrows and OK (Android 13+). */
    private void key(int op) {
        if (Build.VERSION.SDK_INT < 33) return;
        int a = op == KEY_UP ? GLOBAL_ACTION_DPAD_UP : op == KEY_DOWN ? GLOBAL_ACTION_DPAD_DOWN : op == KEY_LEFT ? GLOBAL_ACTION_DPAD_LEFT
                : op == KEY_RIGHT ? GLOBAL_ACTION_DPAD_RIGHT : GLOBAL_ACTION_DPAD_CENTER;
        performGlobalAction(a);
    }

    private float tvX, tvY;

    /**
     * On a TV a touch becomes a press: the button under the finger is pressed (it needs the switch's
     * permission to read the screen), and the TAP button in the middle presses whatever the TV
     * remote has selected, like OK.
     */
    private void tvTouch(int op, float x, float y, boolean middle) {
        if (op == DOWN) {
            tvX = x;
            tvY = y;
            return;
        }
        if (op == MOVE) return;
        if (op == UP) {
            x = tvX;
            y = tvY;
        }
        if (middle && Build.VERSION.SDK_INT >= 33) {
            performGlobalAction(GLOBAL_ACTION_DPAD_CENTER);
            return;
        }
        if (!clickAt(x, y)) {
            if (Build.VERSION.SDK_INT >= 33) performGlobalAction(GLOBAL_ACTION_DPAD_CENTER);
            else send(new GestureDescription.StrokeDescription(point(x, y), 0, 30));
        }
    }

    /** Presses the button (or anything you can press) at this spot on the screen. */
    private boolean clickAt(float x, float y) {
        try {
            List<android.view.accessibility.AccessibilityNodeInfo> roots = new ArrayList<>();
            for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) {
                android.graphics.Rect r = new android.graphics.Rect();
                w.getBoundsInScreen(r);
                if (!r.contains((int) x, (int) y)) continue;
                android.view.accessibility.AccessibilityNodeInfo root = w.getRoot();
                if (root != null) roots.add(root);
            }
            if (roots.isEmpty() && getRootInActiveWindow() != null) roots.add(getRootInActiveWindow());
            for (android.view.accessibility.AccessibilityNodeInfo root : roots) {
                android.view.accessibility.AccessibilityNodeInfo hit = under(root, (int) x, (int) y, 0);
                while (hit != null && !hit.isClickable()) hit = hit.getParent();
                if (hit != null) {
                    hit.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_FOCUS);
                    if (hit.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK)) return true;
                }
            }
        } catch (Throwable t) {
            log(this, "tap on TV: " + t);
        }
        return false;
    }

    /** The deepest thing on screen under the spot (the one drawn on top). */
    private static android.view.accessibility.AccessibilityNodeInfo under(android.view.accessibility.AccessibilityNodeInfo n, int x, int y, int depth) {
        if (n == null || depth > 40) return null;
        android.graphics.Rect r = new android.graphics.Rect();
        n.getBoundsInScreen(r);
        if (!r.contains(x, y) || !n.isVisibleToUser()) return null;
        for (int i = n.getChildCount() - 1; i >= 0; i--) {
            android.view.accessibility.AccessibilityNodeInfo hit = under(n.getChild(i), x, y, depth + 1);
            if (hit != null) return hit;
        }
        return n;
    }

    // ------------------------------------------------------------- 🔄 landscape --
    static boolean landscapeOn(Context c) {
        return prefs(c).getBoolean("landscape", false);
    }

    /** Keeps the whole screen in landscape (for games like Geometry Dash), even for apps that want portrait. */
    static void setLandscape(Context c, boolean on) {
        prefs(c).edit().putBoolean("landscape", on).apply();
        BoardService s = instance;
        if (s != null) s.applyLandscape();
        changed();
    }

    @SuppressWarnings("deprecation")
    void applyLandscape() {
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        try {
            if (landscapeOn(this) && landscape == null) {
                View v = new View(this);
                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(0, 0, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, android.graphics.PixelFormat.TRANSLUCENT);
                lp.screenOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                wm.addView(v, lp);
                landscape = v;
            } else if (!landscapeOn(this) && landscape != null) {
                wm.removeView(landscape);
                landscape = null;
            }
        } catch (Throwable t) {
            landscape = null;
            log(this, "landscape: " + t);
        }
    }

    private void send(GestureDescription.StrokeDescription stroke) {
        GestureDescription g = new GestureDescription.Builder().addStroke(stroke).build();
        busy = dispatchGesture(g, new GestureResultCallback() {
            @Override
            public void onCompleted(GestureDescription d) {
                busy = false;
                pump();
            }

            @Override
            public void onCancelled(GestureDescription d) {
                log(BoardService.this, "a touch was cancelled by Android");
                busy = false;
                held = null;
                pump();
            }
        }, main);
        if (!busy) held = null;
    }
}
