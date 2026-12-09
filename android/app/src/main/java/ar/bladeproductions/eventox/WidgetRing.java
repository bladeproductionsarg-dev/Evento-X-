package ar.bladeproductions.eventox;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import java.text.NumberFormat;
import java.util.Locale;

/**
 * The double ring of Inicio, drawn for the widget: today's steps outside (mint), this week's gym days inside
 * (violet), the number in the middle. Same geometry as home.js (viewBox 250, r 110 / 84, strokes 18 / 14).
 * The app tells us the step goal and the gym week (see HealthStepsPlugin.setWidgetRing); steps come from
 * StepsRepository, so the outer ring is always as fresh as the number.
 */
final class WidgetRing {
    static final int SIZE = 480;
    private static final int TRACK = 0xFF262036;
    private static Typeface bold, semi;

    private WidgetRing() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("evento_x_widget", Context.MODE_PRIVATE); }

    /** Daily goal (the app's choices are 5.000 to 12.000; 8.000 until the app says otherwise). */
    static int goal(Context c) { return Math.max(1000, prefs(c).getInt("goal", 8000)); }
    static int gymCount(Context c) { return Math.max(0, prefs(c).getInt("gymCount", 0)); }
    /** Gym days planned this week; 0 when no days are chosen. */
    static int gymGoal(Context c) { return Math.max(0, prefs(c).getInt("gymGoal", 0)); }

    /** Returns true when something changed and the widgets need a redraw. */
    static boolean save(Context c, int goal, int gymCount, int gymGoal) {
        SharedPreferences p = prefs(c);
        if (p.getInt("goal", -1) == goal && p.getInt("gymCount", -1) == gymCount && p.getInt("gymGoal", -1) == gymGoal) return false;
        p.edit().putInt("goal", goal).putInt("gymCount", gymCount).putInt("gymGoal", gymGoal).apply();
        return true;
    }

    static float stepShare(StepsState state, int goal) {
        return state.hasNumber() ? Math.min(1f, state.count / (float) goal) : 0f;
    }

    static String goalLabel(int goal, Locale locale) { return "de " + NumberFormat.getIntegerInstance(locale).format(goal); }

    private static void fonts(Context c) {
        if (bold != null) return;
        try {
            bold = c.getResources().getFont(R.font.manrope_extrabold);
            semi = c.getResources().getFont(R.font.manrope_semibold);
        } catch (RuntimeException e) {
            bold = Typeface.create("sans-serif", Typeface.BOLD);
            semi = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        }
    }

    static Bitmap draw(Context c, String number, String label, float stepShare, float gymShare) {
        fonts(c);
        Bitmap bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        float k = SIZE / 250f;
        arc(canvas, 110 * k, 18 * k, stepShare, 0xFF8FF3D9, 0xFF3FCFAE);
        arc(canvas, 84 * k, 14 * k, gymShare, 0xFFC9A2FF, 0xFF7C3AED);

        float centre = SIZE / 2f;
        float room = 128 * k; // fits inside the gym ring with air around it
        Paint big = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        big.setTypeface(bold);
        big.setColor(0xFFF6F3FF);
        big.setTextAlign(Paint.Align.CENTER);
        big.setLetterSpacing(-0.03f);
        big.setTextSize(52 * k);
        float width = big.measureText(number);
        if (width > room) big.setTextSize(big.getTextSize() * room / width);
        Paint small = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        small.setTypeface(semi);
        small.setColor(0xFFB5A9CA);
        small.setTextAlign(Paint.Align.CENTER);
        small.setTextSize(15 * k);
        float labelWidth = small.measureText(label);
        if (labelWidth > room) small.setTextSize(small.getTextSize() * room / labelWidth);

        Paint.FontMetrics m = big.getFontMetrics();
        float numberHeight = -m.ascent * 0.72f; // digits sit well below the ascent line
        float gap = 7 * k;
        float labelHeight = small.getTextSize() * 0.75f;
        float top = centre - (numberHeight + gap + labelHeight) / 2f;
        canvas.drawText(number, centre, top + numberHeight, big);
        canvas.drawText(label, centre, top + numberHeight + gap + labelHeight, small);
        return bitmap;
    }

    private static void arc(Canvas canvas, float r, float stroke, float share, int from, int to) {
        float centre = SIZE / 2f;
        RectF box = new RectF(centre - r, centre - r, centre + r, centre + r);
        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        track.setColor(TRACK);
        canvas.drawOval(box, track);
        if (share <= 0f) return;
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setShader(new LinearGradient(centre - r, centre - r, centre + r, centre + r, from, to, Shader.TileMode.CLAMP));
        // A sliver still reads as progress; a full ring closes without the round caps overlapping.
        float sweep = share >= 1f ? 360f : Math.max(4f, 360f * share);
        canvas.drawArc(box, -90f, sweep, false, paint);
    }
}
