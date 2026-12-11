package net.classcode.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * ClassCode for Android: classcode.net in a full-screen browser view, made for classroom
 * smartboards, tablets and phones. Pop-up pages (print previews, worksheets) open over the top
 * with Close and Print buttons, downloads are saved to the Downloads folder, and links to other
 * sites open in the device's browser.
 */
public class MainActivity extends Activity {
    static final String HOME = "https://classcode.net/";
    private static final int FILE_REQUEST = 1;
    private static final int PERMISSION_REQUEST = 2;
    private static final int STORAGE_REQUEST = 3;

    private FrameLayout root;
    private WebView web;
    private final List<View> popups = new ArrayList<>();
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private String[] pendingSave; // base64, mime, name while asking for storage permission

    // Makes window.print() work, and saves files the page builds itself (blob: and data: links).
    private static final String HELPER_JS = "(function(){if(window.__classcodeApp)return;window.__classcodeApp=1;"
            + "window.print=function(){ClassCodeApp.print();};"
            + "function save(href,name){if(!/^(blob|data):/.test(href))return false;"
            + "fetch(href).then(function(r){return r.blob();}).then(function(b){var f=new FileReader();"
            + "f.onload=function(){var s=String(f.result);ClassCodeApp.saveFile(s.slice(s.indexOf(',')+1),b.type||'application/octet-stream',name||'download');};"
            + "f.readAsDataURL(b);}).catch(function(e){ClassCodeApp.toast('Could not save the file');});return true;}"
            + "var click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){"
            + "if(this.hasAttribute('download')&&save(this.href,this.getAttribute('download')))return;return click.call(this);};"
            + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');"
            + "if(a&&save(a.href,a.getAttribute('download')))e.preventDefault();},true);})();";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 19) WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(true);
        web = makeWebView();
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (state != null) web.restoreState(state);
        else web.loadUrl(startUrl(getIntent()));
    }

    private String startUrl(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data != null && "https".equals(data.getScheme()) && isOurs(data)) return data.toString();
        return HOME;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getData() != null) web.loadUrl(startUrl(intent));
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    /** classcode.net and its database (sign-in, password links) stay in the app. */
    static boolean isOurs(Uri u) {
        String host = u.getHost();
        if (host == null) return false;
        host = host.toLowerCase();
        return host.equals("classcode.net") || host.endsWith(".classcode.net") || host.endsWith(".supabase.co");
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView makeWebView() {
        final WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " ClassCodeApp/" + appVersion());
        w.addJavascriptInterface(new Bridge(w), "ClassCodeApp");
        w.setWebViewClient(new Client());
        w.setWebChromeClient(new Chrome());
        w.setDownloadListener((url, userAgent, disposition, mime, length) -> {
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                String name = URLUtil.guessFileName(url, disposition, mime);
                w.evaluateJavascript("(function(){var a=document.createElement('a');a.href=" + jsString(url) + ";a.setAttribute('download'," + jsString(name) + ");a.click();})()", null);
                return;
            }
            try {
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                String name = URLUtil.guessFileName(url, disposition, mime);
                r.setMimeType(mime);
                r.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
                r.addRequestHeader("User-Agent", userAgent);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                toast("Downloading " + name);
            } catch (Exception e) {
                openOutside(Uri.parse(url));
            }
        });
        return w;
    }

    private String appVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "1";
        }
    }

    static String jsString(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : s.toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private void openOutside(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            toast("There is no app on this device to open that link.");
        }
    }

    void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private void injectHelpers(final WebView w) {
        w.evaluateJavascript(HELPER_JS, null);
    }

    // -------------------------------------------------------------- pages --
    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return route(view, request.getUrl());
        }

        @SuppressWarnings("deprecation")
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return route(view, Uri.parse(url));
        }

        private boolean route(WebView view, Uri u) {
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            if (scheme.equals("blob") || scheme.equals("data") || scheme.equals("about") || scheme.equals("javascript")) return false;
            if (scheme.equals("file")) return !u.toString().startsWith("file:///android_asset/");
            if ((scheme.equals("https") || scheme.equals("http")) && isOurs(u)) return false;
            String host = u.getHost() == null ? "" : u.getHost();
            if (host.endsWith("accounts.google.com")) toast("Google sign-in opens in the web browser. In the app, sign in with your email and password or a login card.");
            openOutside(u);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            injectHelpers(view);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            injectHelpers(view);
            CookieManager.getInstance().flush();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (Build.VERSION.SDK_INT >= 23 && request.isForMainFrame() && view == web) view.loadUrl("file:///android_asset/offline.html");
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onReceivedError(WebView view, int code, String description, String url) {
            if (Build.VERSION.SDK_INT < 23 && view == web) view.loadUrl("file:///android_asset/offline.html");
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message resultMsg) {
            WebView child = makeWebView();
            openPopup(child);
            ((WebView.WebViewTransport) resultMsg.obj).setWebView(child);
            resultMsg.sendToTarget();
            // pages written with document.write() don't always report loading; add the helpers anyway
            Handler h = new Handler(Looper.getMainLooper());
            for (int ms : new int[] {300, 1000, 2500}) h.postDelayed(() -> injectHelpers(child), ms);
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            closePopup(window);
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent i = params.createIntent();
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(Intent.createChooser(i, "Choose a file"), FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                toast("There is no app on this device to pick files.");
                return false;
            }
            return true;
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(() -> {
                if (!isOurs(request.getOrigin())) {
                    request.deny();
                    return;
                }
                List<String> need = new ArrayList<>();
                for (String r : request.getResources()) {
                    if (r.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) need.add(Manifest.permission.RECORD_AUDIO);
                    if (r.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) need.add(Manifest.permission.CAMERA);
                }
                List<String> missing = new ArrayList<>();
                if (Build.VERSION.SDK_INT >= 23) for (String p : need) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
                if (missing.isEmpty()) request.grant(request.getResources());
                else {
                    pendingPermission = request;
                    requestPermissions(missing.toArray(new String[0]), PERMISSION_REQUEST);
                }
            });
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            fullscreenView = view;
            fullscreenCallback = callback;
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }

        @Override
        public void onHideCustomView() {
            if (fullscreenView != null) root.removeView(fullscreenView);
            fullscreenView = null;
            if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
            fullscreenCallback = null;
        }
    }

    // ------------------------------------------------------------- pop-ups --
    private void openPopup(final WebView child) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.WHITE);
        box.setTag(child);
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        bar.setBackgroundColor(Color.rgb(243, 244, 246));
        int pad = (int) (6 * getResources().getDisplayMetrics().density);
        bar.setPadding(pad, pad, pad, pad);
        Button print = new Button(this);
        print.setText("Print");
        print.setOnClickListener(v -> printPage(child));
        Button close = new Button(this);
        close.setText("Close");
        close.setOnClickListener(v -> closePopup(child));
        bar.addView(print);
        bar.addView(close);
        box.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        box.addView(child, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        root.addView(box, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        popups.add(box);
    }

    private void closePopup(WebView child) {
        for (int i = popups.size() - 1; i >= 0; i--) {
            View box = popups.get(i);
            if (box.getTag() == child) {
                root.removeView(box);
                popups.remove(i);
                child.destroy();
                return;
            }
        }
    }

    void printPage(WebView w) {
        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (pm == null) {
            toast("Printing is not available on this device.");
            return;
        }
        String title = w.getTitle() == null || w.getTitle().isEmpty() ? "ClassCode" : w.getTitle();
        pm.print(title, w.createPrintDocumentAdapter(title), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    // -------------------------------------------------- from the page's JS --
    private class Bridge {
        private final WebView owner;

        Bridge(WebView owner) {
            this.owner = owner;
        }

        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> printPage(owner));
        }

        @JavascriptInterface
        public void toast(final String text) {
            runOnUiThread(() -> MainActivity.this.toast(text));
        }

        @JavascriptInterface
        public void saveFile(final String base64, final String mime, final String name) {
            runOnUiThread(() -> save(base64, mime, name));
        }
    }

    private void save(String base64, String mime, String name) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (safe.isEmpty()) safe = "download";
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new Exception("no space");
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(bytes);
                }
            } else {
                if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    pendingSave = new String[] {base64, mime, name};
                    requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE_REQUEST);
                    return;
                }
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("no folder");
                File f = new File(dir, safe);
                for (int n = 1; f.exists(); n++) f = new File(dir, n + "-" + safe);
                try (FileOutputStream out = new FileOutputStream(f)) {
                    out.write(bytes);
                }
            }
            toast("Saved to Downloads: " + safe);
        } catch (Exception e) {
            toast("Could not save " + safe);
        }
    }

    // ------------------------------------------------------------ results --
    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == FILE_REQUEST && fileCallback != null) {
            Uri[] picked = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    picked = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
                } else picked = WebChromeClient.FileChooserParams.parseResult(result, data);
            }
            fileCallback.onReceiveValue(picked);
            fileCallback = null;
            return;
        }
        super.onActivityResult(request, result, data);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request == PERMISSION_REQUEST && pendingPermission != null) {
            boolean all = results.length > 0;
            for (int r : results) all &= r == PackageManager.PERMISSION_GRANTED;
            if (all) pendingPermission.grant(pendingPermission.getResources());
            else pendingPermission.deny();
            pendingPermission = null;
        } else if (request == STORAGE_REQUEST && pendingSave != null) {
            String[] p = pendingSave;
            pendingSave = null;
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) save(p[0], p[1], p[2]);
            else toast("Allow storage to save files to Downloads.");
        }
    }

    // ---------------------------------------------------------------- back --
    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (fullscreenView != null) {
                new Chrome().onHideCustomView();
                return true;
            }
            if (!popups.isEmpty()) {
                View box = popups.get(popups.size() - 1);
                WebView child = (WebView) box.getTag();
                if (child.canGoBack()) child.goBack();
                else closePopup(child);
                return true;
            }
            if (web.canGoBack()) {
                web.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }
}
