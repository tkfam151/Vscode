package net.classcode.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.view.View;
import android.view.ViewGroup;

import java.util.ArrayList;

/** 🎯 A clean blue ring (with a thin white line inside) and a small lift on whatever a TV remote has selected. */
final class Focus {
    private static final int RING = 0xFF2563EB;

    private Focus() {
    }

    /** Marks a button, switch or text box so you can see when it's selected. */
    static void mark(View v) {
        if (v == null || !v.isFocusable()) return;
        float d = v.getResources().getDisplayMetrics().density;
        GradientDrawable outer = new GradientDrawable();
        outer.setCornerRadius(18 * d);
        outer.setColor(Color.TRANSPARENT);
        outer.setStroke(Math.round(3 * d), RING);
        // a thin white line inside, so the ring also stands out on blue buttons
        GradientDrawable inner = new GradientDrawable();
        inner.setCornerRadius(15 * d);
        inner.setColor(Color.TRANSPARENT);
        inner.setStroke(Math.round(2 * d), Color.WHITE);
        android.graphics.drawable.LayerDrawable ring = new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[] {outer, inner});
        int in = Math.round(3 * d);
        ring.setLayerInset(1, in, in, in, in);
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[] {android.R.attr.state_focused}, ring);
        s.addState(new int[] {}, new ColorDrawable(Color.TRANSPARENT));
        v.setForeground(s);
        // no grey Android box on top of the ring
        if (android.os.Build.VERSION.SDK_INT >= 26) v.setDefaultFocusHighlightEnabled(false);
        View.OnFocusChangeListener before = v.getOnFocusChangeListener();
        v.setOnFocusChangeListener((view, has) -> {
            view.animate().scaleX(has ? 1.03f : 1f).scaleY(has ? 1.03f : 1f).setDuration(110).start();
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
