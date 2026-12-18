package net.classcode.app;

import android.util.Base64;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Links the board to phones through ClassCode's Supabase Realtime server, so a phone can use
 * classcode.net/remote from anywhere. Both join the broadcast channel "remote:<code>"; the
 * phone sends "t" (a touch) and "ping", and the board answers "ping" with "board" (its name and
 * screen size). A small WebSocket client speaking Phoenix JSON (vsn 1.0.0), with no libraries.
 */
final class RealtimeLink {
    // The same public values as docs/config.js (the anon key is meant to be public).
    static final String SUPABASE_URL = "https://fbifmpxkjkcyflxsxxmb.supabase.co";
    static final String SUPABASE_KEY = "sb_publishable_GL-P5TXXJOtkQLOh-kyMzA_pQC7gLnn";

    interface Listener {
        void onTouch(String action, float x, float y);

        void onLinkChanged(boolean connected);

        /** 🖥 Share my screen: "share", "sf" (a picture) or "ss" (stop), sealed by the page. */
        void onShare(String kind, JSONObject payload, RealtimeLink link);

        JSONObject info() throws JSONException;
    }

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private final String base, key, topic;
    private final Listener listener;
    private final SecureRandom random = new SecureRandom();
    private final Object writeLock = new Object();
    private volatile boolean running = true;
    private volatile boolean connected;
    private volatile Socket socket;
    private volatile OutputStream out;
    private int ref;
    private String joinRef = "0";
    private long delay = 1000;

    RealtimeLink(String base, String key, String code, Listener listener) {
        this.base = base;
        this.key = key;
        this.topic = "realtime:remote:" + code;
        this.listener = listener;
    }

    boolean connected() {
        return connected;
    }

    void start() {
        Thread t = new Thread(this::run, "realtime-link");
        t.setDaemon(true);
        t.start();
    }

    void stop() {
        running = false;
        close();
    }

    private void run() {
        while (running) {
            try {
                connectAndListen();
            } catch (Exception ignored) {
                // dropped: try again after a short wait
            }
            setConnected(false);
            close();
            if (!running) return;
            try {
                Thread.sleep(delay);
            } catch (InterruptedException e) {
                return;
            }
            delay = Math.min(delay * 2, 30000);
        }
    }

    private void setConnected(boolean c) {
        if (connected == c) return;
        connected = c;
        listener.onLinkChanged(c);
    }

    private void close() {
        final Socket s = socket;
        socket = null;
        if (s == null) return;
        Runnable shut = () -> {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        };
        // closing a TLS socket sends a goodbye over the network, which Android forbids on the main thread
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) new Thread(shut, "realtime-close").start();
        else shut.run();
    }

    private synchronized String nextRef() {
        return String.valueOf(++ref);
    }

    // ------------------------------------------------------------- connecting --
    private void connectAndListen() throws IOException, JSONException {
        URI u = URI.create(base);
        boolean tls = "https".equals(u.getScheme());
        String host = u.getHost();
        int port = u.getPort() > 0 ? u.getPort() : (tls ? 443 : 80);
        Socket s;
        if (tls) {
            SSLSocket ssl = (SSLSocket) SSLSocketFactory.getDefault().createSocket(host, port);
            ssl.startHandshake();
            if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, ssl.getSession())) {
                ssl.close();
                throw new IOException("certificate is not for " + host);
            }
            s = ssl;
        } else {
            s = new Socket();
            s.connect(new InetSocketAddress(host, port), 15000);
        }
        if (!running) {
            s.close();
            return;
        }
        socket = s;
        s.setSoTimeout(70000); // the server answers our heartbeat every 25 s
        s.setTcpNoDelay(true);
        out = s.getOutputStream();
        InputStream in = new BufferedInputStream(s.getInputStream());

        byte[] nonce = new byte[16];
        random.nextBytes(nonce);
        String wsKey = Base64.encodeToString(nonce, Base64.NO_WRAP);
        String path = "/realtime/v1/websocket?apikey=" + URLEncoder.encode(key, "UTF-8") + "&vsn=1.0.0";
        String request = "GET " + path + " HTTP/1.1\r\n"
                + "Host: " + host + (u.getPort() > 0 ? ":" + port : "") + "\r\n"
                + "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                + "Sec-WebSocket-Key: " + wsKey + "\r\n"
                + "Sec-WebSocket-Version: 13\r\n"
                + "User-Agent: ClassCodeRemote\r\n\r\n";
        synchronized (writeLock) {
            out.write(request.getBytes(UTF8));
            out.flush();
        }
        String status = readLine(in);
        if (status == null || !status.matches("HTTP/1\\.[01] 101.*")) throw new IOException("not upgraded: " + status);
        String accept = null;
        for (String h; (h = readLine(in)) != null && !h.isEmpty(); ) {
            if (h.toLowerCase(Locale.ROOT).startsWith("sec-websocket-accept:")) accept = h.substring(21).trim();
        }
        if (!expectedAccept(wsKey).equals(accept)) throw new IOException("bad websocket answer");

        joinRef = nextRef();
        JSONObject config = new JSONObject()
                .put("broadcast", new JSONObject().put("self", false).put("ack", false))
                .put("presence", new JSONObject().put("key", ""))
                .put("private", false);
        send(new JSONObject().put("topic", topic).put("event", "phx_join")
                .put("payload", new JSONObject().put("config", config))
                .put("ref", joinRef).put("join_ref", joinRef));

        final Socket mine = s;
        Thread beat = new Thread(() -> {
            while (running && socket == mine) {
                try {
                    Thread.sleep(25000);
                    if (socket != mine) return;
                    send(new JSONObject().put("topic", "phoenix").put("event", "heartbeat")
                            .put("payload", new JSONObject()).put("ref", nextRef()));
                } catch (Exception e) {
                    return;
                }
            }
        }, "realtime-heartbeat");
        beat.setDaemon(true);
        beat.start();

        while (running && socket == mine) handle(new JSONObject(readMessage(in)));
    }

    private void handle(JSONObject m) throws IOException, JSONException {
        String event = m.optString("event");
        boolean ours = topic.equals(m.optString("topic"));
        if (event.equals("phx_reply") && ours && joinRef.equals(m.optString("ref"))) {
            JSONObject p = m.optJSONObject("payload");
            if (p == null || !"ok".equals(p.optString("status"))) throw new IOException("join refused");
            delay = 1000;
            setConnected(true);
            announce(listener.info());
        } else if (event.equals("broadcast") && ours) {
            JSONObject outer = m.optJSONObject("payload");
            if (outer == null) return;
            JSONObject p = outer.optJSONObject("payload");
            String kind = outer.optString("event");
            if (kind.equals("t") && p != null) {
                listener.onTouch(p.optString("a"), (float) p.optDouble("x", Double.NaN), (float) p.optDouble("y", Double.NaN));
            } else if (kind.equals("ping")) {
                // send the phone's own time back, so it can show the delay
                JSONObject info = listener.info();
                if (p != null && p.has("t")) info.put("t", p.get("t"));
                announce(info);
            } else if ((kind.equals("share") || kind.equals("sf") || kind.equals("ss") || kind.equals("view") || kind.equals("vt") || kind.equals("vs")) && p != null) {
                listener.onShare(kind, p, this);
            }
        } else if ((event.equals("phx_error") || event.equals("phx_close")) && ours) {
            throw new IOException("channel closed");
        }
    }

    /** Tells phones this board is here (its name and screen size). */
    private void announce(JSONObject info) throws IOException, JSONException {
        send(new JSONObject().put("topic", topic).put("event", "broadcast")
                .put("payload", new JSONObject().put("type", "broadcast").put("event", "board").put("payload", info))
                .put("ref", nextRef()).put("join_ref", joinRef));
    }

    /** Sends a broadcast to the phones and computers on this board's channel. */
    void broadcast(String event, JSONObject payload) throws IOException, JSONException {
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            // never use the network on the main thread (Android stops the app)
            final JSONObject p = payload;
            new Thread(() -> {
                try {
                    broadcast(event, p);
                } catch (Exception ignored) {
                }
            }, "realtime-send").start();
            return;
        }
        send(new JSONObject().put("topic", topic).put("event", "broadcast")
                .put("payload", new JSONObject().put("type", "broadcast").put("event", event).put("payload", payload))
                .put("ref", nextRef()).put("join_ref", joinRef));
    }

    private void send(JSONObject message) throws IOException {
        writeFrame(0x1, message.toString().getBytes(UTF8));
    }

    // -------------------------------------------------------------- WebSocket --
    private static String expectedAccept(String key) {
        try {
            byte[] sha = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(UTF8));
            return Base64.encodeToString(sha, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    private void writeFrame(int opcode, byte[] data) throws IOException {
        ByteArrayOutputStream f = new ByteArrayOutputStream(data.length + 14);
        f.write(0x80 | opcode);
        if (data.length < 126) f.write(0x80 | data.length);
        else if (data.length < 65536) {
            f.write(0x80 | 126);
            f.write(data.length >>> 8);
            f.write(data.length & 0xFF);
        } else {
            f.write(0x80 | 127);
            for (int i = 7; i >= 0; i--) f.write(i >= 4 ? 0 : (data.length >>> (8 * i)) & 0xFF);
        }
        byte[] mask = new byte[4];
        random.nextBytes(mask);
        f.write(mask, 0, 4);
        for (int i = 0; i < data.length; i++) f.write(data[i] ^ mask[i & 3]);
        synchronized (writeLock) {
            OutputStream o = out;
            if (o == null || socket == null) throw new IOException("not connected");
            o.write(f.toByteArray());
            o.flush();
        }
    }

    private String readMessage(InputStream in) throws IOException {
        ByteArrayOutputStream message = new ByteArrayOutputStream();
        while (true) {
            int b0 = in.read(), b1 = in.read();
            if (b0 < 0 || b1 < 0) throw new EOFException();
            boolean fin = (b0 & 0x80) != 0;
            int opcode = b0 & 0x0F;
            long length = b1 & 0x7F;
            if (length == 126) length = (readByte(in) << 8) | readByte(in);
            else if (length == 127) {
                length = 0;
                for (int i = 0; i < 8; i++) length = (length << 8) | readByte(in);
            }
            if (length < 0 || length > (1 << 20)) throw new IOException("message too big");
            byte[] mask = (b1 & 0x80) != 0 ? readFully(in, 4) : null;
            byte[] data = readFully(in, (int) length);
            if (mask != null) for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
            if (opcode == 0x8) throw new EOFException("closed by server");
            if (opcode == 0x9) {
                writeFrame(0xA, data);
                continue;
            }
            if (opcode == 0xA) continue;
            message.write(data);
            if (message.size() > (1 << 20)) throw new IOException("message too big");
            if (fin) return new String(message.toByteArray(), UTF8);
        }
    }

    private static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException();
        return b;
    }

    private static byte[] readFully(InputStream in, int n) throws IOException {
        byte[] b = new byte[n];
        for (int got = 0; got < n; ) {
            int r = in.read(b, got, n - got);
            if (r < 0) throw new EOFException();
            got += r;
        }
        return b;
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int ch;
        while ((ch = in.read()) != -1 && ch != '\n') {
            if (ch != '\r') b.write(ch);
            if (b.size() > 8192) throw new IOException("line too long");
        }
        if (ch == -1 && b.size() == 0) return null;
        return new String(b.toByteArray(), UTF8);
    }
}
