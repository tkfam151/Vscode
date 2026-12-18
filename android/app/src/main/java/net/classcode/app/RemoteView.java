package net.classcode.app;

import android.os.SystemClock;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.Charset;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 🌍 See and touch the board from anywhere: a signed-in teacher's phone on classcode.net/remote
 * (any network, not only this Wi-Fi) asks to view the screen. Everything is sealed with the same
 * keys as "Share my screen" (ShareCrypto, docs/js/screen-share.js):
 *   "view" {s, k, iv, c}    the phone's key and its sealed sign-in; the board checks it's staff
 *   "vt"   {s, n, iv, c}    a sealed touch or key ("tap,0.5,0.5", "dpad_up", "keep"); n only goes up
 *   "vs"   {s, iv, c}       stop
 * The board answers "viewok" {s, ok} and sends "vf" {s, n, iv, c} screen pictures (screen view on).
 */
final class RemoteView {
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final long QUIET_MS = 20000;   // a phone that sends nothing for this long is gone
    private static final long FRAME_MS = 300;     // about 3 pictures a second over the internet

    private static final class Viewer {
        byte[] key;
        long lastN = -1, seen = SystemClock.uptimeMillis(), sent;
        int frames;
    }

    private final BoardService board;
    private final Map<String, Viewer> viewers = new ConcurrentHashMap<>();
    private volatile boolean sending;

    RemoteView(BoardService board) {
        this.board = board;
    }

    int count() {
        drop();
        return viewers.size();
    }

    private static byte[] bytes(JSONObject p, String name) {
        String s = p.optString(name, "");
        if (s.isEmpty() || s.length() > 20000) throw new IllegalArgumentException(name);
        return Base64.decode(s, Base64.DEFAULT);
    }

    /** From the Realtime thread. */
    void handle(String kind, JSONObject p, RealtimeLink from) {
        if (p == null) return;
        final String s = p.optString("s", "");
        if (!s.matches("[0-9a-f]{8,32}")) return;
        try {
            if (kind.equals("view")) {
                ShareCrypto crypto = board.crypto();
                if (crypto == null) return;
                final byte[] k = crypto.sessionKey(bytes(p, "k"));
                final String token = new String(ShareCrypto.open(k, bytes(p, "iv"), bytes(p, "c"), "view:" + s), UTF8);
                new Thread(() -> {
                    boolean ok = BoardService.checkStaff(token);
                    if (ok && viewers.size() < 4) {
                        Viewer v = new Viewer();
                        v.key = k;
                        viewers.put(s, v);
                        ScreenService.viewersChanged();
                        BoardService.changed();
                    }
                    try {
                        from.broadcast("viewok", new JSONObject().put("s", s).put("ok", ok).put("screen", ScreenService.running()));
                    } catch (Exception ignored) {
                    }
                }, "view-check").start();
                return;
            }
            Viewer v = viewers.get(s);
            if (v == null) return;
            if (kind.equals("vt")) {
                long n = p.optLong("n", -1);
                if (n <= v.lastN) return; // an old one again: someone replaying it
                String[] f = new String(ShareCrypto.open(v.key, bytes(p, "iv"), bytes(p, "c"), "t:" + s + ":" + n), UTF8).split(",");
                v.lastN = n;
                v.seen = SystemClock.uptimeMillis();
                if (!f[0].equals("keep")) board.performAs(true, f[0], f.length > 1 ? num(f[1]) : Float.NaN, f.length > 2 ? num(f[2]) : Float.NaN);
            } else if (kind.equals("vs")) {
                ShareCrypto.open(v.key, bytes(p, "iv"), bytes(p, "c"), "stop:" + s);
                viewers.remove(s);
                ScreenService.viewersChanged();
                BoardService.changed();
            }
        } catch (Exception ignored) {
            // not sealed for this board: ignore it
        }
    }

    private static float num(String s) {
        try {
            return Float.parseFloat(s);
        } catch (NumberFormatException e) {
            return Float.NaN;
        }
    }

    private void drop() {
        long now = SystemClock.uptimeMillis();
        boolean gone = false;
        for (Iterator<Viewer> i = viewers.values().iterator(); i.hasNext(); ) {
            if (now - i.next().seen > QUIET_MS) {
                i.remove();
                gone = true;
            }
        }
        if (gone) ScreenService.viewersChanged();
    }

    /** A new screen picture: sealed for each phone and sent, at most about 3 a second, never queued up. */
    void frame(final byte[] jpeg, final RealtimeLink link) {
        if (viewers.isEmpty() || link == null || !link.connected() || sending) return;
        final long now = SystemClock.uptimeMillis();
        sending = true;
        new Thread(() -> {
            try {
                for (Map.Entry<String, Viewer> e : viewers.entrySet()) {
                    Viewer v = e.getValue();
                    if (now - v.sent < FRAME_MS) continue;
                    v.sent = now;
                    int n = ++v.frames;
                    byte[][] sealed = ShareCrypto.seal(v.key, jpeg, "vf:" + e.getKey() + ":" + n);
                    link.broadcast("vf", new JSONObject().put("s", e.getKey()).put("n", n)
                            .put("iv", Base64.encodeToString(sealed[0], Base64.NO_WRAP))
                            .put("c", Base64.encodeToString(sealed[1], Base64.NO_WRAP)));
                }
            } catch (Exception ignored) {
                // a picture that couldn't go: the next one will
            } finally {
                sending = false;
            }
        }, "view-frame").start();
    }
}
