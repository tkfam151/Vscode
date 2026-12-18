package net.classcode.app;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * 🖥 Share my screen: a teacher on classcode.net/remote (on a computer) shows their screen on
 * this board. The page sends "share" (its public key and its sign-in, sealed with ShareCrypto),
 * the board checks the sign-in is a teacher, admin or owner and answers "shared", then the page
 * sends sealed JPEG pictures ("sf") until it sends "ss" (stop). The pictures are shown full
 * screen over everything, with a Stop button, until the teacher stops or none come for 15 s.
 * From the accessibility service it covers every app; from the ClassCode app itself (a TV or
 * board where the service can't be turned on) it covers the app's own screen.
 */
final class ShareView {
    interface Reply {
        void send(String event, JSONObject payload);
    }

    private final Context service;
    private final Handler main = new Handler(Looper.getMainLooper());
    private ShareCrypto crypto;
    private volatile String sid;
    private volatile byte[] key;
    private volatile long lastN = -1, lastFrame;
    private FrameLayout view;
    private ImageView image;

    ShareView(Context service) {
        this.service = service;
        try {
            crypto = new ShareCrypto();
        } catch (Exception e) {
            crypto = null; // this board can't do it: the page is told to update the app
        }
    }

    /** The key announced with the board's name, or null if sharing can't work here. */
    ShareCrypto crypto() {
        return crypto;
    }

    String publicKey() {
        return crypto == null ? null : Base64.encodeToString(crypto.publicKey(), Base64.NO_WRAP);
    }

    private static byte[] bytes(JSONObject p, String name) {
        String s = p.optString(name, "");
        if (s.isEmpty() || s.length() > 400000) throw new IllegalArgumentException(name);
        return Base64.decode(s, Base64.DEFAULT);
    }

    /** From the Realtime thread. */
    void handle(String kind, final JSONObject p, final Reply reply) {
        if (crypto == null || p == null) return;
        final String s = p.optString("s", "");
        if (!s.matches("[0-9a-f]{8,32}")) return;
        try {
            if (kind.equals("share")) {
                final byte[] k = crypto.sessionKey(bytes(p, "k"));
                final String token = new String(ShareCrypto.open(k, bytes(p, "iv"), bytes(p, "c"), "start:" + s), "UTF-8");
                new Thread(() -> {
                    boolean ok = BoardService.checkStaff(token);
                    if (ok) {
                        key = k;
                        lastN = -1;
                        lastFrame = SystemClock.uptimeMillis();
                        sid = s;
                        main.post(this::watch);
                    }
                    answer(reply, s, ok, ok ? "" : "staff");
                }, "share-check").start();
            } else if (s.equals(sid)) {
                byte[] k = key;
                if (kind.equals("sf")) {
                    // Hand the picture to the drawing thread, which always takes the newest one and skips
                    // any it didn't get to: a slow board (a Chromecast) then stays live instead of lagging.
                    synchronized (frames) {
                        newest = p;
                        newestReply = reply;
                        frames.notify();
                    }
                    startDrawing();
                } else if (kind.equals("ss")) {
                    ShareCrypto.open(k, bytes(p, "iv"), bytes(p, "c"), "stop:" + s);
                    stop();
                }
            }
        } catch (Exception ignored) {
            // not sealed for this board: ignore it
        }
    }

    private static void answer(Reply reply, String s, boolean ok, String why) {
        try {
            reply.send("shared", new JSONObject().put("s", s).put("ok", ok).put("why", why));
        } catch (Exception ignored) {
        }
    }

    // ---------------------------------------------------- newest-frame drawing --
    private final Object frames = new Object();
    private JSONObject newest;
    private Reply newestReply;
    private Thread drawer;

    private synchronized void startDrawing() {
        if (drawer != null) return;
        drawer = new Thread(() -> {
            while (true) {
                JSONObject p;
                Reply reply;
                synchronized (frames) {
                    while (newest == null) {
                        try {
                            frames.wait();
                        } catch (InterruptedException e) {
                            return;
                        }
                    }
                    p = newest;
                    reply = newestReply;
                    newest = null;
                }
                try {
                    draw(p, reply);
                } catch (Throwable ignored) {
                    // a bad picture: wait for the next one
                }
            }
        }, "share-draw");
        drawer.setDaemon(true);
        drawer.start();
    }

    private void draw(JSONObject p, final Reply reply) throws Exception {
        final String s = p.optString("s", "");
        byte[] k = key;
        if (k == null || !s.equals(sid)) return;
        long n = p.optLong("n", -1);
        if (n <= lastN) return;
        byte[] jpeg = ShareCrypto.open(k, bytes(p, "iv"), bytes(p, "c"), "f:" + s + ":" + n);
        lastN = n;
        lastFrame = SystemClock.uptimeMillis();
        final Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
        if (b != null) main.post(() -> {
            if (s.equals(sid)) show(b, reply);
        });
    }

    /** True while a shared screen is on show (main thread). */
    boolean showing() {
        return view != null;
    }

    /** Hides the shared screen and forgets the share. Any thread. */
    void stop() {
        sid = null;
        key = null;
        main.post(this::hide);
    }

    private void watch() {
        if (sid == null) return;
        if (SystemClock.uptimeMillis() - lastFrame > 15000) {
            stop();
            return;
        }
        main.postDelayed(this::watch, 3000);
    }

    // ---------------------------------------------------------------- showing --
    private int dp(float v) {
        return Math.round(v * service.getResources().getDisplayMetrics().density);
    }

    private void show(Bitmap b, final Reply reply) {
        if (view == null) {
            view = new FrameLayout(service);
            view.setBackgroundColor(Color.BLACK);
            image = new ImageView(service);
            image.setScaleType(ImageView.ScaleType.FIT_CENTER);
            view.addView(image, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            TextView close = new TextView(service);
            close.setText("✕ Stop showing");
            close.setTextSize(16);
            close.setTypeface(Typeface.DEFAULT_BOLD);
            close.setTextColor(Color.WHITE);
            close.setPadding(dp(14), dp(8), dp(14), dp(8));
            GradientDrawable bg = new GradientDrawable();
            bg.setCornerRadius(dp(18));
            bg.setColor(0x99000000);
            close.setBackground(bg);
            close.setFocusable(true); // a TV remote's arrows and OK can press it
            close.setOnClickListener(v -> {
                String s = sid;
                stop();
                if (s != null) new Thread(() -> answer(reply, s, false, "closed"), "share-closed").start();
            });
            FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.END);
            at.setMargins(dp(12), dp(12), dp(12), dp(12));
            view.addView(close, at);
            Focus.mark(close);
            // 🪟 Without the accessibility service, "Display over other apps" shows it over any app.
            boolean overApps = !(service instanceof android.accessibilityservice.AccessibilityService);
            if (overApps) {
                // a TV remote's Back hides it
                close.setOnKeyListener((v, code, e) -> {
                    if (code == android.view.KeyEvent.KEYCODE_BACK && e.getAction() == android.view.KeyEvent.ACTION_UP) close.performClick();
                    return code == android.view.KeyEvent.KEYCODE_BACK;
                });
            }
            @SuppressWarnings("deprecation")
            int type = !overApps ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                    : android.os.Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
                    (overApps ? 0 : WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE) | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                            | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                    PixelFormat.OPAQUE);
            try {
                if (service instanceof Activity) ((Activity) service).addContentView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                else ((WindowManager) service.getSystemService(Context.WINDOW_SERVICE)).addView(view, lp);
                if (overApps) close.requestFocus();
            } catch (Exception e) {
                view = null;
                image = null;
                return;
            }
        }
        image.setImageBitmap(b);
        anyFrameAt = SystemClock.uptimeMillis();
    }

    /** When any shared screen last showed a picture (the auto-updater waits while one is on). */
    static volatile long anyFrameAt;

    private void hide() {
        if (view == null) return;
        try {
            if (service instanceof Activity) {
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
            } else ((WindowManager) service.getSystemService(Context.WINDOW_SERVICE)).removeView(view);
        } catch (Exception ignored) {
        }
        view = null;
        image = null;
    }
}
