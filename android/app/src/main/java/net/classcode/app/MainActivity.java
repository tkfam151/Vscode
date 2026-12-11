package net.classcode.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * ClassCode Remote. Install it on the smartboard and on a phone:
 * the board ("This is the board") lets linked phones tap its screen, and
 * the phone ("This is the remote") finds the board on the same Wi-Fi and shows the buttons.
 */
public class MainActivity extends Activity {
    private static final String HOME = "home", BOARD = "board", REMOTE = "remote";
    private static final int INK = 0xFF111827, MUTED = 0xFF6B7280, BLUE = 0xFF2563EB, LINE = 0xFFE5E7EB;

    private SharedPreferences prefs;
    private FrameLayout root;
    private LinearLayout page;
    private String screen = HOME;
    private WebView controller;

    // finding boards on the Wi-Fi
    private NsdManager nsd;
    private NsdManager.DiscoveryListener discovery;
    private WifiManager.MulticastLock multicast;
    private final ArrayDeque<NsdServiceInfo> toResolve = new ArrayDeque<>();
    private boolean resolving;
    private final Map<String, String> found = new LinkedHashMap<>();
    private LinearLayout foundList;
    private TextView foundNote;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFFF8FAFC);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout outer = new LinearLayout(this);
        outer.setGravity(Gravity.CENTER_HORIZONTAL);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(24), dp(24), dp(24), dp(32));
        outer.addView(page, new LinearLayout.LayoutParams(Math.min(dp(640), getResources().getDisplayMetrics().widthPixels), ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.addView(outer);
        root.addView(scroll);
        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        BoardService.listener = () -> {
            if (screen.equals(BOARD) && controller == null) showBoard();
        };
        if (controller != null) return;
        String mode = prefs.getString("mode", "");
        if (mode.equals(BOARD)) showBoard();
        else if (mode.equals(REMOTE)) showRemote();
        else showHome();
    }

    @Override
    protected void onPause() {
        super.onPause();
        BoardService.listener = null;
        stopLooking();
    }

    // ------------------------------------------------------------------ screens --
    private void reset(String name) {
        stopLooking();
        screen = name;
        page.removeAllViews();
        foundList = null;
        foundNote = null;
    }

    private void showHome() {
        reset(HOME);
        prefs.edit().remove("mode").apply();
        text("ClassCode Remote", 30, true, INK);
        text("Tap the smartboard from a phone. Put this app on the board and on the phone, and keep both on the same Wi-Fi.", 17, false, MUTED);
        button(page, "📺  This is the board", v -> {
            prefs.edit().putString("mode", BOARD).apply();
            showBoard();
        }, true);
        button(page, "📱  This is the remote (phone)", v -> {
            prefs.edit().putString("mode", REMOTE).apply();
            showRemote();
        }, true);
        text("A phone without the app can use its web browser instead: the board shows the address to open.", 14, false, MUTED);
    }

    private void showBoard() {
        reset(BOARD);
        text("📺 This is the board", 28, true, INK);
        BoardService s = BoardService.instance;
        if (s == null) {
            text("Turn on ClassCode Remote", 20, true, INK);
            text("Android only lets an app tap the screen once you allow it. Open Accessibility settings, find ClassCode Remote (it may be under Downloaded apps or Installed services) and turn it on. Then come back here.", 16, false, INK);
            button(page, "Open Accessibility settings", v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)), true);
            text("If Android says it's a restricted setting: open App info, tap ⋮ at the top, choose Allow restricted settings, then try again.", 14, false, MUTED);
            button(page, "Open App info", v -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))), false);
        } else {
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
            } else if (s.port() > 0) {
                text("On the phone, open ClassCode and choose This is the remote. It finds this board by itself. Or open this in the phone's web browser:", 16, false, INK);
                List<String> ips = BoardService.addresses();
                if (ips.isEmpty()) text("Connect this board to Wi-Fi first.", 18, true, 0xFFDC2626);
                for (String ip : ips) text(ip + ":" + s.port(), 34, true, BLUE);
                text("Code", 16, false, MUTED);
                String code = BoardService.code(this);
                text(code.substring(0, 3) + " " + code.substring(3), 44, true, INK);
                button(page, "New code", v -> {
                    BoardService.newCode(this);
                    toast("Phones need the new code now.");
                    showBoard();
                }, false);
            } else if (s.failed()) {
                text("Couldn't start. Turn the switch off and on again.", 16, true, 0xFFDC2626);
            } else {
                text("Starting…", 16, false, MUTED);
            }
            text("The phone must be on the same Wi-Fi. Anyone with the code can tap this screen, so only share it with people you trust. To stop completely, turn ClassCode Remote off in Accessibility settings.", 14, false, MUTED);
            button(page, "Open Accessibility settings", v -> open(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)), false);
        }
        button(page, "Change: board or remote", v -> showHome(), false);
    }

    private void showRemote() {
        reset(REMOTE);
        text("📱 Remote", 28, true, INK);
        text("Boards on this Wi-Fi", 18, true, INK);
        foundList = new LinearLayout(this);
        foundList.setOrientation(LinearLayout.VERTICAL);
        add(foundList);
        foundNote = text("", 14, false, MUTED);
        text("Or type the address shown on the board", 18, true, INK);
        final EditText address = new EditText(this);
        address.setHint("192.168.1.20:8765");
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setText(prefs.getString("last", ""));
        address.setTextSize(20);
        add(address);
        button(page, "Connect", v -> {
            String a = address.getText().toString().trim().replaceFirst("^https?://", "").replaceAll("/+$", "");
            if (a.isEmpty()) {
                toast("Type the address shown on the board.");
                return;
            }
            if (!a.contains(":")) a += ":" + RemoteServer.PORT;
            openController(a);
        }, true);
        button(page, "Change: board or remote", v -> showHome(), false);
        found.clear();
        renderFound();
        startLooking();
    }

    private void renderFound() {
        if (foundList == null) return;
        foundList.removeAllViews();
        for (Map.Entry<String, String> e : found.entrySet()) {
            final String addr = e.getValue();
            String name = e.getKey().replaceFirst("^ClassCode ", "");
            button(foundList, "📺  " + name, v -> openController(addr), true);
        }
        if (foundNote != null) {
            foundNote.setText(found.isEmpty()
                    ? "Looking… Open ClassCode on the board and choose This is the board. Both need to be on the same Wi-Fi."
                    : "Tap a board to connect.");
        }
    }

    // ------------------------------------------------------------- the remote --
    @SuppressLint("SetJavaScriptEnabled")
    private void openController(final String address) {
        prefs.edit().putString("last", address).apply();
        stopLooking();
        closeController();
        controller = new WebView(this);
        WebSettings s = controller.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        controller.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith("http://" + address + "/");
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    toast("Can't reach the board. Check it shows its code and is on the same Wi-Fi.");
                    closeController();
                    if (screen.equals(REMOTE)) startLooking();
                }
            }
        });
        root.addView(controller, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        controller.loadUrl("http://" + address + "/");
    }

    private void closeController() {
        if (controller == null) return;
        root.removeView(controller);
        controller.destroy();
        controller = null;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && controller != null) {
            closeController();
            if (screen.equals(REMOTE)) startLooking();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    // ------------------------------------------------------- finding boards --
    private void startLooking() {
        if (discovery != null) return;
        try {
            nsd = (NsdManager) getSystemService(NSD_SERVICE);
            WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            if (wifi != null) {
                multicast = wifi.createMulticastLock("classcode-remote");
                multicast.setReferenceCounted(false);
                multicast.acquire();
            }
            discovery = new NsdManager.DiscoveryListener() {
                @Override
                public void onStartDiscoveryFailed(String type, int error) {
                    runOnUiThread(() -> {
                        discovery = null;
                        if (foundNote != null) foundNote.setText("Couldn't look for boards. Type the address shown on the board.");
                    });
                }

                @Override public void onStopDiscoveryFailed(String type, int error) { }
                @Override public void onDiscoveryStarted(String type) { }
                @Override public void onDiscoveryStopped(String type) { }

                @Override
                public void onServiceFound(NsdServiceInfo info) {
                    runOnUiThread(() -> {
                        toResolve.add(info);
                        resolveNext();
                    });
                }

                @Override
                public void onServiceLost(NsdServiceInfo info) {
                    runOnUiThread(() -> {
                        found.remove(info.getServiceName());
                        renderFound();
                    });
                }
            };
            nsd.discoverServices(BoardService.SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discovery);
        } catch (Exception e) {
            discovery = null;
        }
    }

    @SuppressWarnings("deprecation")
    private void resolveNext() {
        if (resolving || discovery == null || toResolve.isEmpty()) return;
        resolving = true;
        nsd.resolveService(toResolve.poll(), new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo info, int error) {
                runOnUiThread(() -> {
                    resolving = false;
                    resolveNext();
                });
            }

            @Override
            public void onServiceResolved(NsdServiceInfo info) {
                runOnUiThread(() -> {
                    resolving = false;
                    InetAddress host = info.getHost();
                    if (host instanceof Inet4Address && discovery != null) {
                        found.put(info.getServiceName(), host.getHostAddress() + ":" + info.getPort());
                        renderFound();
                    }
                    resolveNext();
                });
            }
        });
    }

    private void stopLooking() {
        if (discovery != null && nsd != null) {
            try {
                nsd.stopServiceDiscovery(discovery);
            } catch (Exception ignored) {
            }
        }
        discovery = null;
        toResolve.clear();
        resolving = false;
        if (multicast != null && multicast.isHeld()) multicast.release();
        multicast = null;
    }

    // ------------------------------------------------------------------ helpers --
    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private void add(View v) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        page.addView(v, lp);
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

    private void button(LinearLayout parent, String label, View.OnClickListener click, boolean primary) {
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
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        parent.addView(b, lp);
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
