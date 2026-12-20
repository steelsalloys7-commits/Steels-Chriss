package com.steelschriss.wallpaper;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.wallpaper.WallpaperService;
import android.view.SurfaceHolder;
import java.util.Random;

/**
 * Native live wallpaper. Draws a simplified version of the Solstice field and only
 * runs while the wallpaper is visible. It never touches the microphone.
 */
public class SolsticeWallpaperService extends WallpaperService {

    static final String PREFS = "solstice_wallpaper";

    @Override
    public Engine onCreateEngine() {
        return new SolsticeEngine();
    }

    static int parseColor(String value, int fallback) {
        if (value == null || value.trim().isEmpty()) {
            return fallback;
        }
        try {
            return Color.parseColor(value.trim());
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }

    static float clamp(float v, float lo, float hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    static int withAlpha(int color, int alpha) {
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }

    private class SolsticeEngine extends Engine {
        private static final long FRAME_MS = 33L;
        private static final int PARTICLES = 70;

        private final Handler handler = new Handler(Looper.getMainLooper());
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float[] px = new float[PARTICLES];
        private final float[] py = new float[PARTICLES];
        private final float[] pv = new float[PARTICLES];
        private final float[] ps = new float[PARTICLES];
        private final float[] pp = new float[PARTICLES];
        private final int[] ring = new int[3];
        private final Runnable frameRunner = new Runnable() {
            @Override
            public void run() {
                drawFrame();
            }
        };

        private boolean visible = false;
        private final long startMs = SystemClock.uptimeMillis();
        private int width = 0;
        private int height = 0;
        private int skyTop;
        private int skyHorizon;
        private int groundTop;
        private int accent;
        private int secondary;
        private float speed = 1f;
        private float glow = 1f;
        private float density = 1f;
        private Shader skyShader;
        private Shader glowShader;
        private Shader vignetteShader;

        SolsticeEngine() {
            Random random = new Random(2026);
            for (int i = 0; i < PARTICLES; i++) {
                px[i] = random.nextFloat();
                py[i] = random.nextFloat();
                pv[i] = 0.025f + random.nextFloat() * 0.05f;
                ps[i] = random.nextFloat();
                pp[i] = random.nextFloat() * 6.2831f;
            }
            loadConfig();
        }

        private void loadConfig() {
            SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            skyTop = parseColor(p.getString("skyTop", null), 0xFF040712);
            skyHorizon = parseColor(p.getString("skyHorizon", null), 0xFF1B2A4A);
            groundTop = parseColor(p.getString("groundTop", null), 0xFF0A0F1E);
            accent = parseColor(p.getString("accent", null), 0xFF7FDBFF);
            secondary = parseColor(p.getString("secondary", null), 0xFFFFFFFF);
            ring[0] = parseColor(p.getString("ring0", null), accent);
            ring[1] = parseColor(p.getString("ring1", null), accent);
            ring[2] = parseColor(p.getString("ring2", null), accent);
            speed = clamp(p.getFloat("speed", 1f), 0.2f, 3f);
            glow = clamp(p.getFloat("glow", 1f), 0.3f, 2f);
            density = clamp(p.getFloat("density", 1f), 0.2f, 2f);
            buildShaders();
        }

        private void buildShaders() {
            if (width <= 0 || height <= 0) {
                return;
            }
            float min = Math.min(width, height);
            skyShader = new LinearGradient(
                0f, 0f, 0f, height,
                new int[] {skyTop, skyHorizon, groundTop},
                new float[] {0f, 0.62f, 1f},
                Shader.TileMode.CLAMP);
            glowShader = new RadialGradient(
                width / 2f, height * 0.43f, min * 0.55f,
                new int[] {withAlpha(accent, 200), withAlpha(accent, 0)},
                null,
                Shader.TileMode.CLAMP);
            vignetteShader = new RadialGradient(
                width / 2f, height / 2f, Math.max(width, height) * 0.75f,
                new int[] {Color.TRANSPARENT, Color.argb(150, 0, 0, 0)},
                new float[] {0.55f, 1f},
                Shader.TileMode.CLAMP);
        }

        @Override
        public void onSurfaceChanged(SurfaceHolder holder, int format, int w, int h) {
            super.onSurfaceChanged(holder, format, w, h);
            width = w;
            height = h;
            buildShaders();
            if (visible) {
                handler.removeCallbacks(frameRunner);
                handler.post(frameRunner);
            }
        }

        @Override
        public void onVisibilityChanged(boolean isVisible) {
            visible = isVisible;
            handler.removeCallbacks(frameRunner);
            if (isVisible) {
                loadConfig();
                handler.post(frameRunner);
            }
        }

        @Override
        public void onSurfaceDestroyed(SurfaceHolder holder) {
            super.onSurfaceDestroyed(holder);
            visible = false;
            handler.removeCallbacks(frameRunner);
        }

        @Override
        public void onDestroy() {
            visible = false;
            handler.removeCallbacks(frameRunner);
            super.onDestroy();
        }

        private void drawFrame() {
            if (!visible) {
                return;
            }
            SurfaceHolder holder = getSurfaceHolder();
            Canvas canvas = null;
            try {
                canvas = holder.lockCanvas();
                if (canvas != null && width > 0 && height > 0 && skyShader != null) {
                    draw(canvas);
                }
            } catch (Exception ignored) {
                // Surface can disappear between frames; skip this frame.
            } finally {
                if (canvas != null) {
                    try {
                        holder.unlockCanvasAndPost(canvas);
                    } catch (Exception ignored) {
                        // Surface already gone.
                    }
                }
            }
            handler.removeCallbacks(frameRunner);
            if (visible) {
                handler.postDelayed(frameRunner, FRAME_MS);
            }
        }

        private void draw(Canvas canvas) {
            float t = (SystemClock.uptimeMillis() - startMs) / 1000f * speed;
            float w = width;
            float h = height;
            float min = Math.min(w, h);
            float cx = w / 2f;
            float cy = h * 0.43f;

            paint.setStyle(Paint.Style.FILL);
            paint.setShader(skyShader);
            paint.setAlpha(255);
            canvas.drawRect(0f, 0f, w, h, paint);

            float pulse = 0.45f + 0.2f * (float) Math.sin(t * 0.9f);
            paint.setShader(glowShader);
            paint.setAlpha((int) (clamp(pulse * glow, 0f, 1f) * 255f));
            canvas.drawRect(0f, 0f, w, h, paint);

            paint.setShader(null);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Math.max(2f, min * 0.004f));
            for (int i = 0; i < 3; i++) {
                float r = min * (0.16f + 0.13f * i) + (float) Math.sin(t * 0.8f + i * 1.7f) * min * 0.012f;
                paint.setColor(ring[i]);
                paint.setAlpha(170 - i * 30);
                canvas.drawCircle(cx, cy, r, paint);
            }

            paint.setStyle(Paint.Style.FILL);
            for (int i = 0; i < 3; i++) {
                float r = min * (0.16f + 0.13f * i);
                float dir = (i % 2 == 0) ? 1f : -1f;
                for (int k = 0; k < 6; k++) {
                    double angle = t * (0.3f + 0.15f * i) * dir + k * (Math.PI * 2.0 / 6.0);
                    float x = cx + (float) Math.cos(angle) * r;
                    float y = cy + (float) Math.sin(angle) * r;
                    paint.setColor(accent);
                    paint.setAlpha(220);
                    canvas.drawCircle(x, y, Math.max(3f, min * 0.007f), paint);
                }
            }

            int active = (int) (PARTICLES * clamp(density / 2f, 0.1f, 1f));
            for (int i = 0; i < active; i++) {
                float y = ((py[i] - t * pv[i]) % 1f + 1f) % 1f;
                float x = px[i] + (float) Math.sin(t * 0.5f + pp[i]) * 0.02f;
                paint.setColor(secondary);
                paint.setAlpha((int) (60f + 120f * ps[i]));
                canvas.drawCircle(x * w, y * h, 1.5f + ps[i] * 3f, paint);
            }

            paint.setShader(vignetteShader);
            paint.setAlpha(255);
            canvas.drawRect(0f, 0f, w, h, paint);
            paint.setShader(null);
        }
    }
}
