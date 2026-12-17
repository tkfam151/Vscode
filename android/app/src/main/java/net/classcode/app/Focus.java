package net.classcode.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.view.View;
import android.view.ViewGroup;

import java.util.ArrayList;

/** 🎯 A thick blue ring and a little zoom on whatever a TV remote has selected. */
final class Focus {
    private static final int RING = 0xFF0EA5E9;

    private Focus() {
    }

    /** Marks a button, switch or text box so you can see when it's selected. */
    static void mark(View v) {
        if (v == null || !v.isFocusable()) return;
        float d = v.getResources().getDisplayMetrics().density;
        GradientDrawable outer = new GradientDrawable();
        outer.setCornerRadius(12 * d);
        outer.setColor(0x220EA5E9);
        outer.setStroke(Math.round(5 * d), RING);
        // a thin white line inside, so the ring also stands out on blue buttons
        GradientDrawable inner = new GradientDrawable();
        inner.setCornerRadius(8 * d);
        inner.setColor(Color.TRANSPARENT);
        inner.setStroke(Math.round(2 * d), Color.WHITE);
        android.graphics.drawable.LayerDrawable ring = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] {outer, inner});
        int in = Math.round(5 * d);
        ring.setLayerInset(1, in, in, in, in);
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[] {android.R.attr.state_focused}, ring);
        s.addState(new int[] {}, new ColorDrawable(Color.TRANSPARENT));
        v.setForeground(s);
        View.OnFocusChangeListener before = v.getOnFocusChangeListener();
        v.setOnFocusChangeListener((view, has) -> {
            view.animate().scaleX(has ? 1.05f : 1f).scaleY(has ? 1.05f : 1f).setDuration(120).start();
            view.setElevation(has ? 8 * d : 0);
            if (before != null) before.onFocusChange(view, has);
        });
    }

    /** The position of the selected control among the page's controls, or -1. */
    static int index(ViewGroup page) {
        ArrayList<View> all = page.getFocusables(View.FOCUS_FORWARD);
        View f = page.findFocus();
        return f == null ? -1 : all.indexOf(f);
    }

    /** Selects the control at that position again (or the first one), so the remote always has one. */
    static void restore(ViewGroup page, int i) {
        ArrayList<View> all = page.getFocusables(View.FOCUS_FORWARD);
        if (all.isEmpty()) return;
        all.get(i >= 0 && i < all.size() ? i : 0).requestFocus();
    }
}
