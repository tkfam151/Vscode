package net.classcode.app;

import android.os.SystemClock;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * A tiny web server on the board, for phones on the same Wi-Fi.
 *   GET  /      the remote page (assets/remote.html)
 *   GET  /info  the board's name and screen size
 *   POST /do    code=K7QM2XPA&a=tap|down|move|up|back|home|recents|check&x=0..1&y=0..1
 *   GET  /ws?code=K7QM2XPA  a WebSocket: "down,0.5,0.5", "up", ... and "p,<time>" (echoed back).
 *        "auth,<ClassCode sign-in token>" makes it a teacher/admin/owner connection: those can
 *        touch anywhere, use Back/Home/Apps and get the screen as JPEG frames (binary messages).
 *        Every other connection, and POST /do, can only use the TAP button.
 * Ten wrong codes in a row lock it for a minute.
 */
final class RemoteServer {
    static final int PORT = 8765;
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final int MAX_CLIENTS = 16;

    private final BoardService board;
    private volatile ServerSocket socket;
    private volatile boolean running = true;
    private final Set<Socket> clients = Collections.newSetFromMap(new ConcurrentHashMap<Socket, Boolean>());
    private final Set<Session> staff = Collections.newSetFromMap(new ConcurrentHashMap<Session, Boolean>());
    private final ExecutorService screenSender = Executors.newCachedThreadPool();
    private volatile byte[] lastScreen;
    private int wrong;
    private long lockedUntil;
    private byte[] page;

    RemoteServer(BoardService board) {
        this.board = board;
    }

    /** Opens the port (8765, or any free one) and returns it. */
    int start() throws IOException {
        ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        try {
            s.bind(new InetSocketAddress(PORT), 16);
        } catch (IOException e) {
            s.close();
            s = new ServerSocket(0, 16);
        }
        socket = s;
        if (!running) {
            s.close();
            throw new IOException("stopped");
        }
        final ServerSocket listening = s;
        Thread t = new Thread(() -> {
            while (running) {
                try {
                    final Socket c = listening.accept();
                    if (clients.size() >= MAX_CLIENTS) {
                        c.close();
                        continue;
                    }
                    clients.add(c);
                    Thread w = new Thread(() -> serve(c), "remote-client");
                    w.setDaemon(true);
                    w.start();
                } catch (IOException e) {
                    if (!running) return;
                    try {
                        Thread.sleep(200);
                    } catch (InterruptedException ie) {
                        return;
                    }
                }
            }
        }, "remote-accept");
        t.setDaemon(true);
        t.start();
        return s.getLocalPort();
    }

    void stop() {
        running = false;
        screenSender.shutdownNow();
        ServerSocket s = socket;
        if (s != null) {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        }
        for (Socket c : clients) {
            try {
                c.close();
            } catch (IOException ignored) {
            }
        }
    }

    // ------------------------------------------------------------------ HTTP --
    private static final class Response {
        final int status;
        final String type;
        final byte[] body;

        Response(int status, String type, byte[] body) {
            this.status = status;
            this.type = type;
            this.body = body;
        }
    }

    private static Response json(int status, String body) {
        return new Response(status, "application/json", body.getBytes(UTF8));
    }

    private void serve(Socket c) {
        try {
            c.setSoTimeout(120000);
            c.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(c.getInputStream());
            OutputStream out = new BufferedOutputStream(c.getOutputStream());
            while (running) {
                String line = readLine(in);
                if (line == null) return;
                if (line.isEmpty()) continue;
                String[] parts = line.split(" ");
                if (parts.length < 3) return;
                String method = parts[0], target = parts[1];
                int length = 0;
                boolean close = parts[2].equals("HTTP/1.0");
                String upgrade = "", wsKey = null;
                for (String h; (h = readLine(in)) != null && !h.isEmpty(); ) {
                    int colon = h.indexOf(':');
                    if (colon < 0) continue;
                    String k = h.substring(0, colon).trim().toLowerCase(Locale.ROOT), v = h.substring(colon + 1).trim();
                    if (k.equals("content-length")) length = Integer.parseInt(v);
                    else if (k.equals("connection")) close = v.equalsIgnoreCase("close");
                    else if (k.equals("upgrade")) upgrade = v.toLowerCase(Locale.ROOT);
                    else if (k.equals("sec-websocket-key")) wsKey = v;
                }
                if (length < 0 || length > 4096) return;
                byte[] body = new byte[length];
                for (int got = 0; got < length; ) {
                    int n = in.read(body, got, length - got);
                    if (n < 0) return;
                    got += n;
                }
                int q = target.indexOf('?');
                String path = q < 0 ? target : target.substring(0, q);
                Map<String, String> params = new HashMap<>();
                if (q >= 0) form(target.substring(q + 1), params);
                form(new String(body, UTF8), params);
                if (method.equals("GET") && path.equals("/ws") && upgrade.equals("websocket") && wsKey != null) {
                    int ok = checkCode(params.get("code"));
                    if (ok != 200) {
                        write(out, json(ok, "{\"error\":\"" + (ok == 429 ? "wait" : "code") + "\"}"), true);
                        return;
                    }
                    socketLoop(in, out, wsKey);
                    return;
                }
                write(out, handle(method, path, params), close);
                if (close) return;
            }
        } catch (Exception ignored) {
            // the phone went away or sent something odd
        } finally {
            clients.remove(c);
            try {
                c.close();
            } catch (IOException ignored) {
            }
        }
    }

    // ------------------------------------------------------------- WebSocket --
    /** One phone's open connection. */
    private static final class Session {
        final OutputStream out;
        final AtomicBoolean sending = new AtomicBoolean();
        final AtomicBoolean checking = new AtomicBoolean();
        volatile boolean staff;

        Session(OutputStream out) {
            this.out = out;
        }
    }

    int staffCount() {
        return staff.size();
    }

    /** A new screen frame: each watching phone gets it unless it is still busy with the last one. */
    void sendScreen(byte[] jpeg) {
        lastScreen = jpeg;
        for (final Session s : staff) {
            if (!s.sending.compareAndSet(false, true)) continue; // slow phone: skip this frame
            try {
                screenSender.execute(() -> {
                    try {
                        sendFrame(s.out, 0x2, jpeg);
                    } catch (IOException e) {
                        staff.remove(s);
                    } finally {
                        s.sending.set(false);
                    }
                });
            } catch (Exception e) {
                s.sending.set(false);
            }
        }
    }

    void screenState(boolean on) {
        if (!on) lastScreen = null;
        for (Session s : staff) {
            try {
                sendFrame(s.out, 0x1, ("screen," + (on ? "on" : "off")).getBytes(UTF8));
            } catch (IOException ignored) {
            }
        }
    }

    /** Touches arrive one after another with no waiting for answers: the quickest way in. */
    private void socketLoop(InputStream in, OutputStream out, String key) throws Exception {
        byte[] sha = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(UTF8));
        String accept = android.util.Base64.encodeToString(sha, android.util.Base64.NO_WRAP);
        synchronized (out) {
            out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                    + accept + "\r\n\r\n").getBytes(UTF8));
            out.flush();
        }
        final Session session = new Session(out);
        ByteArrayOutputStream message = new ByteArrayOutputStream();
        try {
            while (running) {
                int b0 = in.read(), b1 = in.read();
                if (b0 < 0 || b1 < 0) return;
                boolean fin = (b0 & 0x80) != 0;
                int opcode = b0 & 0x0F;
                int length = b1 & 0x7F;
                if (length == 126) length = (in.read() << 8) | in.read();
                else if (length == 127) return; // nothing we accept is that big
                if (length < 0 || length > 16384 || (b1 & 0x80) == 0) return; // phones must mask what they send
                byte[] mask = readFully(in, 4), data = readFully(in, length);
                for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
                if (opcode == 0x8) {
                    sendFrame(out, 0x8, new byte[0]);
                    return;
                }
                if (opcode == 0x9) {
                    sendFrame(out, 0xA, data);
                    continue;
                }
                if (opcode == 0xA) continue;
                message.write(data);
                if (message.size() > 16384) return;
                if (!fin) continue;
                String text = new String(message.toByteArray(), UTF8);
                message.reset();
                if (text.startsWith("p,")) {
                    sendFrame(out, 0x1, text.getBytes(UTF8)); // echo, so the phone can show the delay
                } else if (text.startsWith("auth,")) {
                    signIn(session, text.substring(5));
                } else {
                    String[] f = text.split(",");
                    board.performAs(session.staff, f[0], f.length > 1 ? number(f[1]) : Float.NaN, f.length > 2 ? number(f[2]) : Float.NaN);
                }
            }
        } finally {
            if (staff.remove(session)) ScreenService.viewersChanged();
        }
    }

    /** Checks the ClassCode sign-in with the server, away from the touch thread. */
    private void signIn(final Session session, final String token) {
        if (session.staff || !session.checking.compareAndSet(false, true)) return;
        Thread t = new Thread(() -> {
            try {
                boolean ok = board.checkStaff(token);
                if (ok && running) {
                    session.staff = true;
                    staff.add(session);
                    sendFrame(session.out, 0x1, ("auth,ok," + (ScreenService.running() ? "on" : "off")).getBytes(UTF8));
                    byte[] last = lastScreen;
                    if (last != null) sendFrame(session.out, 0x2, last);
                    ScreenService.viewersChanged();
                } else {
                    sendFrame(session.out, 0x1, "auth,no".getBytes(UTF8));
                }
            } catch (IOException ignored) {
            } finally {
                session.checking.set(false);
            }
        }, "remote-sign-in");
        t.setDaemon(true);
        t.start();
    }

    private static void sendFrame(OutputStream out, int opcode, byte[] data) throws IOException {
        ByteArrayOutputStream f = new ByteArrayOutputStream(data.length + 10);
        f.write(0x80 | opcode);
        if (data.length < 126) f.write(data.length);
        else if (data.length < 65536) {
            f.write(126);
            f.write(data.length >>> 8);
            f.write(data.length & 0xFF);
        } else {
            f.write(127);
            for (int i = 7; i >= 0; i--) f.write(i >= 4 ? 0 : (data.length >>> (8 * i)) & 0xFF);
        }
        f.write(data, 0, data.length);
        synchronized (out) {
            out.write(f.toByteArray());
            out.flush();
        }
    }

    private static byte[] readFully(InputStream in, int n) throws IOException {
        byte[] b = new byte[n];
        for (int got = 0; got < n; ) {
            int r = in.read(b, got, n - got);
            if (r < 0) throw new IOException("closed");
            got += r;
        }
        return b;
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int ch;
        while ((ch = in.read()) != -1) {
            if (ch == '\n') break;
            if (ch != '\r') b.write(ch);
            if (b.size() > 8192) throw new IOException("line too long");
        }
        if (ch == -1 && b.size() == 0) return null;
        return new String(b.toByteArray(), UTF8);
    }

    private static void form(String s, Map<String, String> into) {
        if (s == null || s.isEmpty()) return;
        for (String pair : s.split("&")) {
            int eq = pair.indexOf('=');
            try {
                String k = URLDecoder.decode(eq < 0 ? pair : pair.substring(0, eq), "UTF-8");
                String v = eq < 0 ? "" : URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                into.put(k, v);
            } catch (Exception ignored) {
            }
        }
    }

    private static void write(OutputStream out, Response r, boolean close) throws IOException {
        String reason;
        switch (r.status) {
            case 200: reason = "OK"; break;
            case 204: reason = "No Content"; break;
            case 403: reason = "Forbidden"; break;
            case 404: reason = "Not Found"; break;
            case 429: reason = "Too Many Requests"; break;
            default: reason = "Error"; break;
        }
        String head = "HTTP/1.1 " + r.status + " " + reason + "\r\n"
                + "Content-Type: " + r.type + "\r\n"
                + "Content-Length: " + r.body.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "Connection: " + (close ? "close" : "keep-alive") + "\r\n\r\n";
        out.write(head.getBytes(UTF8));
        out.write(r.body);
        out.flush();
    }

    private Response handle(String method, String path, Map<String, String> q) throws IOException {
        if (method.equals("GET") && (path.equals("/") || path.equals("/index.html"))) {
            return new Response(200, "text/html; charset=utf-8", page());
        }
        if (method.equals("GET") && path.equals("/info")) {
            int[] s = board.screenSize();
            return json(200, "{\"app\":\"ClassCode Remote\",\"name\":" + quote(BoardService.boardName(board))
                    + ",\"w\":" + s[0] + ",\"h\":" + s[1] + "}");
        }
        if (method.equals("POST") && path.equals("/do")) {
            int ok = checkCode(q.get("code"));
            if (ok == 429) return json(429, "{\"error\":\"wait\"}");
            if (ok == 403) return json(403, "{\"error\":\"code\"}");
            String a = q.get("a");
            if (a != null && !a.equals("check")) board.performAs(false, a, number(q.get("x")), number(q.get("y")));
            return json(200, "{\"ok\":true}");
        }
        if (path.equals("/favicon.ico")) return new Response(204, "text/plain", new byte[0]);
        return json(404, "{\"error\":\"not found\"}");
    }

    private synchronized int checkCode(String given) {
        long now = SystemClock.elapsedRealtime();
        if (now < lockedUntil) return 429;
        byte[] want = BoardService.code(board).getBytes(UTF8);
        if (given != null && MessageDigest.isEqual(BoardService.clean(given).getBytes(UTF8), want)) {
            wrong = 0;
            return 200;
        }
        if (++wrong >= 10) {
            wrong = 0;
            lockedUntil = now + 60000;
        }
        return 403;
    }

    private static float number(String s) {
        try {
            float f = Float.parseFloat(s);
            return Float.isInfinite(f) ? Float.NaN : f;
        } catch (Exception e) {
            return Float.NaN;
        }
    }

    private synchronized byte[] page() throws IOException {
        if (page == null) {
            try (InputStream in = board.getAssets().open("remote.html")) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
                page = b.toByteArray();
            }
        }
        return page;
    }

    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029) b.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
