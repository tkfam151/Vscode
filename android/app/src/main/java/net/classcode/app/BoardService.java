package net.classcode.app;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Path;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;

import java.io.IOException;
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
 * listens on the home Wi-Fi (see RemoteServer) and taps the screen where a linked phone says.
 */
public class BoardService extends AccessibilityService {
    static final String SERVICE_TYPE = "_classcode._tcp";
    static volatile BoardService instance;
    /** Called on the main thread when the service or its server starts or stops. */
    static Runnable listener;

    private static final int TAP = 0, DOWN = 1, MOVE = 2, UP = 3, BACK = 4, HOME = 5, RECENTS = 6;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<float[]> queue = new ArrayDeque<>();
    private boolean busy;
    private GestureDescription.StrokeDescription held; // a finger kept down (Android 8+)
    private boolean pressed; // a finger kept down (Android 7)
    private float startX, startY, lastX, lastY;
    private long pressedAt;

    private RemoteServer server;
    private volatile int port;
    private volatile boolean failed;
    private NsdManager nsd;
    private NsdManager.RegistrationListener registration;

    // ---------------------------------------------------------------- settings --
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("board", MODE_PRIVATE);
    }

    static String code(Context c) {
        String code = prefs(c).getString("code", null);
        return code != null ? code : newCode(c);
    }

    static String newCode(Context c) {
        String code = String.format(Locale.ROOT, "%06d", new SecureRandom().nextInt(1000000));
        prefs(c).edit().putString("code", code).commit();
        return code;
    }

    static boolean isOn(Context c) {
        return prefs(c).getBoolean("on", true);
    }

    static void setOn(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply();
        BoardService s = instance;
        if (s != null) {
            if (on) s.startRemote();
            else s.stopRemote();
        }
    }

    int port() {
        return port;
    }

    boolean failed() {
        return failed;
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
        instance = this;
        if (isOn(this)) startRemote();
        changed();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        shutdown();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        shutdown();
        super.onDestroy();
    }

    private void shutdown() {
        stopRemote();
        if (instance == this) instance = null;
        changed();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
    }

    @Override
    public void onInterrupt() {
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
                    register(got);
                }
                changed();
            });
        }, "remote-start").start();
    }

    void stopRemote() {
        unregister();
        final RemoteServer s = server;
        server = null;
        port = 0;
        if (s != null) new Thread(s::stop, "remote-stop").start();
        changed();
    }

    /** Lets phones with the app find this board without typing its address. */
    private void register(int p) {
        try {
            nsd = (NsdManager) getSystemService(NSD_SERVICE);
            NsdServiceInfo info = new NsdServiceInfo();
            info.setServiceName("ClassCode " + boardName(this));
            info.setServiceType(SERVICE_TYPE);
            info.setPort(p);
            registration = new NsdManager.RegistrationListener() {
                @Override public void onRegistrationFailed(NsdServiceInfo i, int e) { }
                @Override public void onUnregistrationFailed(NsdServiceInfo i, int e) { }
                @Override public void onServiceRegistered(NsdServiceInfo i) { }
                @Override public void onServiceUnregistered(NsdServiceInfo i) { }
            };
            nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, registration);
        } catch (Exception e) {
            registration = null;
        }
    }

    private void unregister() {
        if (nsd != null && registration != null) {
            try {
                nsd.unregisterService(registration);
            } catch (Exception ignored) {
            }
        }
        registration = null;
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
            switch (op) {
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
                busy = false;
                held = null;
                pump();
            }
        }, main);
        if (!busy) held = null;
    }
}
