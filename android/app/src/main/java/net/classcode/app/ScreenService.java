package net.classcode.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.WindowManager;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Screen view for signed-in teachers, admins and owners on the same Wi-Fi. The board's owner
 * turns it on in the app (Android asks first). Frames are only made while a teacher is
 * watching, so it costs nothing the rest of the time.
 */
public class ScreenService extends Service {
    static final String EXTRA_RESULT = "result", EXTRA_DATA = "data", ACTION_STOP = "net.classcode.app.STOP_SCREEN";
    static volatile ScreenService instance;

    private static final int LONG_SIDE = 800;     // pixels on the longer side of each frame
    private static final long FRAME_MS = 70;      // at most about 14 frames a second
    private static final int QUALITY = 45;        // JPEG quality

    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private Handler handler;
    private int width, height;
    private Bitmap rowBitmap;
    private long lastFrame;
    private boolean surfaceOn;
    private DisplayManager.DisplayListener turned;
    private final ByteArrayOutputStream jpeg = new ByteArrayOutputStream(64 * 1024);

    static boolean running() {
        ScreenService s = instance;
        return s != null && s.display != null;
    }

    /** Called when teachers start or stop watching. */
    static void viewersChanged() {
        ScreenService s = instance;
        if (s != null && s.handler != null) s.handler.post(s::updateSurface);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stop();
            return START_NOT_STICKY;
        }
        if (display != null) return START_NOT_STICKY;
        if (intent.getIntExtra(EXTRA_RESULT, 0) != android.app.Activity.RESULT_OK || intent.getParcelableExtra(EXTRA_DATA) == null) {
            refused("Android didn't give permission to record the screen.");
            return START_NOT_STICKY;
        }
        try {
            Notification n = notification();
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            else startForeground(1, n);
        } catch (Throwable t) {
            // Some TVs (a Chromecast with Google TV on Android 14) never really grant screen recording,
            // so Android refuses to start it. Say so on the app's page instead of stopping the app.
            refused("This TV doesn't let apps record its screen, so screen view can't turn on here. Phones can still tap the board, and teachers can still touch anywhere.");
            return START_NOT_STICKY;
        }
        try {
            int result = intent.getIntExtra(EXTRA_RESULT, 0);
            Intent data = intent.getParcelableExtra(EXTRA_DATA);
            MediaProjectionManager m = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            projection = data == null ? null : m.getMediaProjection(result, data);
            if (projection == null) {
                stop();
                return START_NOT_STICKY;
            }
            thread = new HandlerThread("screen-frames");
            thread.start();
            handler = new Handler(thread.getLooper());
            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    new Handler(Looper.getMainLooper()).post(ScreenService.this::stop);
                }
            }, handler);

            DisplayMetrics m2 = new DisplayMetrics();
            ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m2);
            float scale = Math.min(1f, LONG_SIDE / (float) Math.max(m2.widthPixels, m2.heightPixels));
            width = Math.max(2, Math.round(m2.widthPixels * scale) & ~1);
            height = Math.max(2, Math.round(m2.heightPixels * scale) & ~1);
            reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
            reader.setOnImageAvailableListener(this::onImage, handler);
            display = projection.createVirtualDisplay("ClassCode screen view", width, height, m2.densityDpi,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, null, null, handler);
            // when the screen turns (a game goes sideways), the picture turns with it
            turned = new DisplayManager.DisplayListener() {
                @Override public void onDisplayAdded(int id) {}
                @Override public void onDisplayRemoved(int id) {}
                @Override public void onDisplayChanged(int id) {
                    if (id == Display.DEFAULT_DISPLAY) reshape();
                }
            };
            ((DisplayManager) getSystemService(DISPLAY_SERVICE)).registerDisplayListener(turned, handler);
            instance = this;
            surfaceOn = false;
            handler.post(this::updateSurface);
            BoardService.screenChanged(true);
        } catch (Throwable e) {
            refused("Screen view couldn't start: " + e.getMessage());
        }
        return START_NOT_STICKY;
    }

    /** Why screen view didn't turn on last time (shown on the app's page), or null. */
    static volatile String problem;

    private void refused(String why) {
        problem = why;
        BoardService.log(this, "screen view: " + why);
        stop();
    }

    private Notification notification() {
        Intent stop = new Intent(this, ScreenService.class).setAction(ACTION_STOP);
        PendingIntent pi = PendingIntent.getService(this, 0, stop, Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel("screen", "Screen view", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "screen");
        } else {
            b = new Notification.Builder(this);
        }
        return b.setSmallIcon(android.R.drawable.presence_video_online)
                .setContentTitle("ClassCode screen view is on")
                .setContentText("Signed-in teachers on this Wi-Fi can see this screen. Tap to turn it off.")
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    /** The screen turned: make the picture the new way round (runs on the frame thread). */
    private void reshape() {
        try {
            if (display == null) return;
            DisplayMetrics m = new DisplayMetrics();
            ((WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
            float scale = Math.min(1f, LONG_SIDE / (float) Math.max(m.widthPixels, m.heightPixels));
            int w = Math.max(2, Math.round(m.widthPixels * scale) & ~1);
            int h = Math.max(2, Math.round(m.heightPixels * scale) & ~1);
            if (w == width && h == height) return;
            ImageReader old = reader;
            width = w;
            height = h;
            rowBitmap = null;
            reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
            reader.setOnImageAvailableListener(this::onImage, handler);
            display.resize(w, h, m.densityDpi);
            if (surfaceOn) display.setSurface(reader.getSurface());
            if (old != null) old.close();
        } catch (Throwable e) {
            BoardService.log(this, "screen view: couldn't turn the picture: " + e.getMessage());
        }
    }

    /** Only draw frames while someone is watching. */
    private void updateSurface() {
        if (display == null) return;
        boolean want = BoardService.watchers() > 0;
        if (want == surfaceOn) return;
        surfaceOn = want;
        display.setSurface(want ? reader.getSurface() : null);
    }

    private void onImage(ImageReader r) {
        Image img = null;
        try {
            img = r.acquireLatestImage();
            if (img == null) return;
            long now = SystemClock.uptimeMillis();
            if (!surfaceOn || now - lastFrame < FRAME_MS) return;
            lastFrame = now;
            Image.Plane plane = img.getPlanes()[0];
            int w = img.getWidth(), h = img.getHeight();
            int rowPixels = plane.getRowStride() / plane.getPixelStride();
            if (rowBitmap == null || rowBitmap.getWidth() != rowPixels || rowBitmap.getHeight() != h) {
                rowBitmap = Bitmap.createBitmap(rowPixels, h, Bitmap.Config.ARGB_8888);
            }
            ByteBuffer buffer = plane.getBuffer();
            buffer.rewind();
            rowBitmap.copyPixelsFromBuffer(buffer);
            Bitmap frame = rowPixels == w ? rowBitmap : Bitmap.createBitmap(rowBitmap, 0, 0, w, h);
            jpeg.reset();
            frame.compress(Bitmap.CompressFormat.JPEG, QUALITY, jpeg);
            if (frame != rowBitmap) frame.recycle();
            BoardService.frame(jpeg.toByteArray());
        } catch (Exception ignored) {
            // a frame we could not read: skip it
        } finally {
            if (img != null) img.close();
        }
    }

    void stop() {
        boolean was = display != null;
        if (turned != null) {
            try {
                ((DisplayManager) getSystemService(DISPLAY_SERVICE)).unregisterDisplayListener(turned);
            } catch (Exception ignored) {
            }
            turned = null;
        }
        if (display != null) display.release();
        display = null;
        if (reader != null) reader.close();
        reader = null;
        if (projection != null) {
            try {
                projection.stop();
            } catch (Exception ignored) {
            }
        }
        projection = null;
        if (thread != null) thread.quitSafely();
        thread = null;
        handler = null;
        if (instance == this) instance = null;
        if (was) BoardService.screenChanged(false);
        try {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
        } catch (Throwable ignored) {
            // it never became a foreground service
        }
        stopSelf();
        BoardService.changed();
    }

    @Override
    public void onDestroy() {
        if (display != null) stop();
        super.onDestroy();
    }
}
