package com.steelschriss.wallpaper;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.wallpaper.WallpaperService;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Native live wallpaper. Renders the lotus mandala, orbiting soul nodes with labels,
 * harmonic rings, touch ripples and subliminal resonance. The microphone is used only
 * when the user switched audio reactive on and granted permission. Only a loudness
 * level is read; no audio is recorded or stored.
 */
public class SolsticeWallpaperService extends WallpaperService {

    public static final String PREFS = "solstice_wallpaper";

    @Override
    public Engine onCreateEngine() {
        return new SolsticeEngine();
    }

    private static int parseHexColor(String value, int fallback) {
        if (value == null) return fallback;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return fallback;
        try {
            return Color.parseColor(trimmed);
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }

    private static float clamp(float v, float lo, float hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    private static int withAlpha(int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        return Color.argb(a, Color.red(color), Color.green(color), Color.blue(color));
    }

    private class SolsticeEngine extends Engine {
        private static final long FRAME_MS = 16L;
        private static final int MAX_PARTICLES = 80;
        private static final int MAX_SOULS = 4;
        private static final int MAX_RIPPLES = 8;
        private static final int RING_COUNT = 4;
        private static final int RING_STEPS = 64;
        private static final int LOTUS_PETALS = 8;
        private static final int STAR_POINTS = 8;
        private static final int SAMPLE_RATE = 16000;

        private final Handler handler = new Handler(Looper.getMainLooper());

        private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

        private final Path ringPath = new Path();
        private final Path petalPath = new Path();
        private final Path starPath = new Path();
        private final RectF badgeRect = new RectF();

        private final float[] partX = new float[MAX_PARTICLES];
        private final float[] partY = new float[MAX_PARTICLES];
        private final float[] partVx = new float[MAX_PARTICLES];
        private final float[] partVy = new float[MAX_PARTICLES];
        private final float[] partSize = new float[MAX_PARTICLES];
        private final float[] partPhase = new float[MAX_PARTICLES];

        private final String[] soulLabels = new String[MAX_SOULS];
        private final int[] soulColors = new int[MAX_SOULS];
        private final float[] soulPosX = new float[MAX_SOULS];
        private final float[] soulPosY = new float[MAX_SOULS];
        private int activeSoulCount = 2;

        private final boolean[] ripActive = new boolean[MAX_RIPPLES];
        private final float[] ripX = new float[MAX_RIPPLES];
        private final float[] ripY = new float[MAX_RIPPLES];
        private final float[] ripAge = new float[MAX_RIPPLES];
        private final float[] ripMaxAge = new float[MAX_RIPPLES];
        private final int[] ripColor = new int[MAX_RIPPLES];

        private final short[] audioBuf = new short[512];
        private boolean audioReactive = false;
        private AudioRecord recorder = null;
        private float level = 0f;

        private final Runnable frameRunner = new Runnable() {
            @Override
            public void run() {
                drawFrame();
            }
        };

        private boolean isVisible = false;
        private final long startUptimeMs = SystemClock.uptimeMillis();
        private int width = 0;
        private int height = 0;

        private int skyTop;
        private int skyHorizon;
        private int groundTop;
        private int accent;
        private int secondary;
        private float animationSpeed = 1.0f;
        private float glowIntensity = 1.0f;
        private float particleDensity = 1.0f;

        private boolean subliminalEnabled = true;
        private long lastPartnerPulseMs = 0L;
        private float partnerPulseIntensity = 0.0f;

        private Shader skyGradientShader;
        private Shader glowRadialShader;
        private Shader vignetteShader;

        SolsticeEngine() {
            setTouchEventsEnabled(true);

            fillPaint.setStyle(Paint.Style.FILL);
            strokePaint.setStyle(Paint.Style.STROKE);
            textPaint.setTextAlign(Paint.Align.CENTER);
            textPaint.setFakeBoldText(true);

            java.util.Random rand = new java.util.Random(2026L);
            for (int i = 0; i < MAX_PARTICLES; i++) {
                partX[i] = rand.nextFloat();
                partY[i] = rand.nextFloat();
                partVx[i] = (rand.nextFloat() - 0.5f) * 0.015f;
                partVy[i] = 0.018f + rand.nextFloat() * 0.032f;
                partSize[i] = 1.0f + rand.nextFloat() * 2.2f;
                partPhase[i] = rand.nextFloat() * 6.28318f;
            }

            soulLabels[0] = "Soul I";
            soulColors[0] = 0xFF00F5FF;
            soulLabels[1] = "Soul II";
            soulColors[1] = 0xFFFF23C3;

            loadSanitizedConfig();
        }

        private void loadSanitizedConfig() {
            SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            skyTop = parseHexColor(p.getString("skyTop", null), 0xFF030510);
            skyHorizon = parseHexColor(p.getString("skyHorizon", null), 0xFF0A1026);
            groundTop = parseHexColor(p.getString("groundTop", null), 0xFF04060E);
            accent = parseHexColor(p.getString("accent", null), 0xFF00F5FF);
            secondary = parseHexColor(p.getString("secondary", null), 0xFFFF23C3);

            animationSpeed = clamp(p.getFloat("speed", 1.0f), 0.2f, 3.0f);
            glowIntensity = clamp(p.getFloat("glow", 1.0f), 0.3f, 2.5f);
            particleDensity = clamp(p.getFloat("density", 1.0f), 0.2f, 2.0f);

            audioReactive = p.getBoolean("audioReactive", false);
            subliminalEnabled = p.getBoolean("subliminalResonance", true);
            lastPartnerPulseMs = p.getLong("partnerPulseTs", 0L);
            partnerPulseIntensity = clamp(p.getFloat("partnerPulseStrength", 0.0f), 0.0f, 1.0f);

            String soulsJson = p.getString("soulsJson", null);
            if (soulsJson != null && !soulsJson.isEmpty()) {
                try {
                    JSONArray arr = new JSONArray(soulsJson);
                    activeSoulCount = Math.min(MAX_SOULS, Math.max(1, arr.length()));
                    for (int i = 0; i < activeSoulCount; i++) {
                        JSONObject obj = arr.getJSONObject(i);
                        soulLabels[i] = obj.optString("label", "Soul " + (i + 1));
                        soulColors[i] = parseHexColor(obj.optString("color", null), i % 2 == 0 ? accent : secondary);
                    }
                } catch (Exception ignored) {
                    activeSoulCount = 2;
                }
            } else {
                activeSoulCount = 2;
            }

            buildShaders();
        }

        private void startAudio() {
            if (!audioReactive || recorder != null) {
                return;
            }
            if (ContextCompat.checkSelfPermission(
                    SolsticeWallpaperService.this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            AudioRecord rec = null;
            try {
                int min = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                if (min <= 0) {
                    return;
                }
                rec = new AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    Math.max(min, 2048));
                if (rec.getState() != AudioRecord.STATE_INITIALIZED) {
                    rec.release();
                    return;
                }
                rec.startRecording();
                if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                    rec.release();
                    return;
                }
                recorder = rec;
            } catch (Exception e) {
                if (rec != null) {
                    try {
                        rec.release();
                    } catch (Exception ignored) {
                        // Already released.
                    }
                }
                recorder = null;
            }
        }

        private void stopAudio() {
            AudioRecord rec = recorder;
            recorder = null;
            level = 0f;
            if (rec == null) {
                return;
            }
            try {
                rec.stop();
            } catch (Exception ignored) {
                // Not recording.
            }
            try {
                rec.release();
            } catch (Exception ignored) {
                // Already released.
            }
        }

        private void readAudioLevel() {
            AudioRecord rec = recorder;
            if (rec == null) {
                return;
            }
            int n;
            try {
                n = rec.read(audioBuf, 0, audioBuf.length);
            } catch (Exception e) {
                stopAudio();
                return;
            }
            if (n > 0) {
                double sum = 0.0;
                for (int i = 0; i < n; i++) {
                    double s = audioBuf[i] / 32768.0;
                    sum += s * s;
                }
                float rms = (float) Math.sqrt(sum / n);
                float target = clamp(rms * 6f, 0f, 1f);
                level = level * 0.7f + target * 0.3f;
            } else if (n < 0) {
                stopAudio();
            } else {
                level *= 0.9f;
            }
        }

        private void buildShaders() {
            if (width <= 0 || height <= 0) return;
            float min = Math.min(width, height);

            skyGradientShader = new LinearGradient(
                0f, 0f, 0f, height,
                new int[] {skyTop, skyHorizon, groundTop},
                new float[] {0f, 0.52f, 1f},
                Shader.TileMode.CLAMP
            );

            glowRadialShader = new RadialGradient(
                width * 0.5f, height * 0.43f, min * 0.58f,
                new int[] {withAlpha(accent, 190), withAlpha(accent, 0)},
                null,
                Shader.TileMode.CLAMP
            );

            vignetteShader = new RadialGradient(
                width * 0.5f, height * 0.5f, Math.max(width, height) * 0.72f,
                new int[] {Color.TRANSPARENT, Color.argb(165, 2, 4, 10)},
                new float[] {0.38f, 1f},
                Shader.TileMode.CLAMP
            );
        }

        @Override
        public void onTouchEvent(MotionEvent event) {
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_MOVE) {
                spawnTouchRipple(event.getX(), event.getY());
            }
            super.onTouchEvent(event);
        }

        private void spawnTouchRipple(float x, float y) {
            for (int i = 0; i < MAX_RIPPLES; i++) {
                if (!ripActive[i]) {
                    ripActive[i] = true;
                    ripX[i] = x;
                    ripY[i] = y;
                    ripAge[i] = 0f;
                    ripMaxAge[i] = 1.25f;
                    ripColor[i] = accent;
                    break;
                }
            }
        }

        @Override
        public void onSurfaceChanged(SurfaceHolder holder, int format, int w, int h) {
            super.onSurfaceChanged(holder, format, w, h);
            width = w;
            height = h;
            buildShaders();
            if (isVisible) {
                handler.removeCallbacks(frameRunner);
                handler.post(frameRunner);
            }
        }

        @Override
        public void onVisibilityChanged(boolean visible) {
            isVisible = visible;
            handler.removeCallbacks(frameRunner);
            if (visible) {
                loadSanitizedConfig();
                if (audioReactive) {
                    startAudio();
                } else {
                    stopAudio();
                }
                handler.post(frameRunner);
            } else {
                stopAudio();
            }
        }

        @Override
        public void onSurfaceDestroyed(SurfaceHolder holder) {
            super.onSurfaceDestroyed(holder);
            isVisible = false;
            handler.removeCallbacks(frameRunner);
            stopAudio();
        }

        @Override
        public void onDestroy() {
            isVisible = false;
            handler.removeCallbacks(frameRunner);
            stopAudio();
            super.onDestroy();
        }

        private void drawFrame() {
            if (!isVisible) return;

            readAudioLevel();

            SurfaceHolder holder = getSurfaceHolder();
            Canvas canvas = null;

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    canvas = holder.lockHardwareCanvas();
                }
            } catch (Exception ignored) {}

            if (canvas == null) {
                try {
                    canvas = holder.lockCanvas();
                } catch (Exception ignored) {}
            }

            if (canvas != null && width > 0 && height > 0) {
                try {
                    renderFrame(canvas);
                } finally {
                    try {
                        holder.unlockCanvasAndPost(canvas);
                    } catch (Exception ignored) {}
                }
            }

            handler.removeCallbacks(frameRunner);
            if (isVisible) {
                handler.postDelayed(frameRunner, FRAME_MS);
            }
        }

        private void renderFrame(Canvas canvas) {
            float t = (SystemClock.uptimeMillis() - startUptimeMs) / 1000f * animationSpeed;
            float w = width;
            float h = height;
            float min = Math.min(w, h);
            float cx = w * 0.5f;
            float cy = h * 0.43f;

            float subliminalFade = 0.0f;
            if (subliminalEnabled && lastPartnerPulseMs > 0) {
                long elapsedMs = System.currentTimeMillis() - lastPartnerPulseMs;
                if (elapsedMs >= 0 && elapsedMs < 45000L) {
                    subliminalFade = (float) Math.exp(-elapsedMs / 12000.0) * partnerPulseIntensity;
                }
            }

            float basePulse = 1f + 0.035f * (float) Math.sin(t * 1.05f)
                + subliminalFade * 0.18f + level * 0.06f;

            fillPaint.setShader(skyGradientShader);
            fillPaint.setAlpha(255);
            canvas.drawRect(0f, 0f, w, h, fillPaint);

            fillPaint.setShader(glowRadialShader);
            float glowAlphaNorm = clamp(
                (0.44f + 0.18f * (float) Math.sin(t * 0.85f) + subliminalFade * 0.45f + level * 0.4f)
                    * glowIntensity, 0f, 1f);
            fillPaint.setAlpha((int) (glowAlphaNorm * 255f));
            canvas.drawRect(0f, 0f, w, h, fillPaint);
            fillPaint.setShader(null);

            int activeParticleCount = (int) (MAX_PARTICLES * clamp(particleDensity * 0.65f, 0.2f, 1f));
            for (int i = 0; i < activeParticleCount; i++) {
                float curY = ((partY[i] - t * partVy[i]) % 1f + 1f) % 1f;
                float curX = partX[i] + (float) Math.sin(t * 0.4f + partPhase[i]) * 0.02f;
                fillPaint.setColor(i % 2 == 0 ? secondary : accent);
                fillPaint.setAlpha((int) clamp(45f + 110f * (float) Math.sin(t * 1.5f + partPhase[i]), 0f, 255f));
                canvas.drawCircle(curX * w, curY * h, partSize[i] * (min / 520f), fillPaint);
            }

            for (int r = 0; r < RING_COUNT; r++) {
                float ringRad = min * (0.24f + r * 0.095f) * basePulse;
                int ringColor = (r % 2 == 0) ? accent : secondary;
                strokePaint.setColor(ringColor);
                strokePaint.setAlpha((int) (clamp((0.36f - r * 0.065f) * glowIntensity, 0.04f, 0.85f) * 255f));
                strokePaint.setStrokeWidth(r == 0 ? Math.max(2f, min * 0.0035f) : Math.max(1.1f, min * 0.002f));

                ringPath.reset();
                float harmonicPerturbation = (min * 0.011f) + (min * 0.016f * subliminalFade) + (min * 0.012f * level);
                for (int i = 0; i <= RING_STEPS; i++) {
                    double a = (i / (double) RING_STEPS) * Math.PI * 2.0;
                    double wobble = Math.sin(a * 3.0 + t * 0.95 + r * 1.15) * harmonicPerturbation;
                    float rx = cx + (float) (Math.cos(a) * (ringRad + wobble));
                    float ry = cy + (float) (Math.sin(a) * (ringRad * 0.94f + wobble));
                    if (i == 0) ringPath.moveTo(rx, ry);
                    else ringPath.lineTo(rx, ry);
                }
                ringPath.close();
                canvas.drawPath(ringPath, strokePaint);
            }

            float orbitRx = w * 0.34f;
            float orbitRy = h * 0.19f;
            for (int i = 0; i < activeSoulCount; i++) {
                double angle = t * 0.22 + (i / (double) activeSoulCount) * Math.PI * 2.0 + Math.sin(t * 0.65 + i * 1.4) * 0.18;
                float sx = cx + (float) Math.cos(angle) * orbitRx * basePulse;
                float sy = cy + (float) Math.sin(angle) * orbitRy * basePulse;
                soulPosX[i] = sx;
                soulPosY[i] = sy;

                int nodeCol = soulColors[i];

                strokePaint.setColor(nodeCol);
                strokePaint.setAlpha((int) (clamp(0.32f * glowIntensity, 0f, 1f) * 255f));
                strokePaint.setStrokeWidth(Math.max(1.2f, min * 0.0022f));
                canvas.drawLine(sx, sy, cx, cy, strokePaint);

                if (i == 1 && subliminalFade > 0.04f) {
                    float waveFraction = (t * 2.2f) % 1.0f;
                    float waveX = cx + (sx - cx) * waveFraction;
                    float waveY = cy + (sy - cy) * waveFraction;
                    fillPaint.setColor(Color.WHITE);
                    fillPaint.setAlpha((int) clamp(180f * subliminalFade, 0f, 255f));
                    canvas.drawCircle(waveX, waveY, Math.max(2.5f, min * 0.007f), fillPaint);
                }

                fillPaint.setColor(nodeCol);
                float nodeRadius = Math.max(5.5f, min * 0.013f);
                if (i == 1 && subliminalFade > 0.05f) {
                    nodeRadius *= (1.0f + 0.35f * subliminalFade);
                }
                fillPaint.setAlpha(235);
                canvas.drawCircle(sx, sy, nodeRadius, fillPaint);

                fillPaint.setAlpha((int) clamp(65f + 120f * (i == 1 ? subliminalFade : 0f), 0f, 255f));
                canvas.drawCircle(sx, sy, nodeRadius * 2.4f, fillPaint);

                float badgeW = Math.max(50f, min * 0.115f);
                float badgeH = Math.max(17f, min * 0.038f);
                badgeRect.set(sx - badgeW * 0.5f, sy + nodeRadius + 5f, sx + badgeW * 0.5f, sy + nodeRadius + 5f + badgeH);

                fillPaint.setColor(0xCD040712);
                canvas.drawRoundRect(badgeRect, badgeH * 0.5f, badgeH * 0.5f, fillPaint);

                strokePaint.setColor(nodeCol);
                strokePaint.setAlpha(175);
                strokePaint.setStrokeWidth(1.15f);
                canvas.drawRoundRect(badgeRect, badgeH * 0.5f, badgeH * 0.5f, strokePaint);

                textPaint.setColor(Color.WHITE);
                textPaint.setTextSize(Math.max(9.5f, min * 0.022f));
                canvas.drawText(soulLabels[i], sx, sy + nodeRadius + 5f + badgeH * 0.72f, textPaint);
            }

            renderLotusGeometry(canvas, cx, cy, min * 0.175f * basePulse, t);

            for (int r = 0; r < MAX_RIPPLES; r++) {
                if (!ripActive[r]) continue;
                ripAge[r] += 0.016f;
                if (ripAge[r] >= ripMaxAge[r]) {
                    ripActive[r] = false;
                    continue;
                }
                float progress = ripAge[r] / ripMaxAge[r];
                float radius = progress * min * 0.44f;
                strokePaint.setColor(ripColor[r]);
                strokePaint.setAlpha((int) ((1f - progress) * 185f));
                strokePaint.setStrokeWidth(Math.max(1.4f, (1f - progress) * min * 0.007f));
                canvas.drawCircle(ripX[r], ripY[r], radius, strokePaint);
            }

            fillPaint.setShader(vignetteShader);
            fillPaint.setAlpha(255);
            canvas.drawRect(0f, 0f, w, h, fillPaint);
            fillPaint.setShader(null);
        }

        private void renderLotusGeometry(Canvas canvas, float cx, float cy, float r, float t) {
            float g = clamp(glowIntensity, 0f, 1.5f);
            canvas.save();
            canvas.translate(cx, cy);

            fillPaint.setColor(accent);
            fillPaint.setAlpha((int) (clamp(0.32f * g, 0f, 1f) * 255f));
            canvas.drawCircle(0f, 0f, r * 0.82f, fillPaint);

            canvas.save();
            canvas.rotate(t * 12f);
            float stepAngle = 360f / LOTUS_PETALS;
            for (int i = 0; i < LOTUS_PETALS; i++) {
                canvas.save();
                canvas.rotate(stepAngle * i);

                petalPath.reset();
                petalPath.moveTo(0f, -r * 0.18f);
                petalPath.quadTo(r * 0.28f, -r * 0.52f, 0f, -r * 0.86f);
                petalPath.quadTo(-r * 0.28f, -r * 0.52f, 0f, -r * 0.18f);
                petalPath.close();

                fillPaint.setColor(i % 2 == 0 ? accent : secondary);
                fillPaint.setAlpha((int) (clamp(0.22f * g, 0f, 1f) * 255f));
                canvas.drawPath(petalPath, fillPaint);

                strokePaint.setColor(Color.WHITE);
                strokePaint.setAlpha((int) (clamp(0.78f * g, 0f, 1f) * 255f));
                strokePaint.setStrokeWidth(Math.max(1.4f, r * 0.014f));
                canvas.drawPath(petalPath, strokePaint);

                canvas.restore();
            }
            canvas.restore();

            canvas.save();
            canvas.rotate(-t * 22f);
            starPath.reset();
            int totalPts = STAR_POINTS * 2;
            for (int i = 0; i < totalPts; i++) {
                double a = (i / (double) totalPts) * Math.PI * 2.0;
                float rad = (i % 2 == 0) ? r * 0.48f : r * 0.22f;
                float px = (float) (Math.cos(a) * rad);
                float py = (float) (Math.sin(a) * rad);
                if (i == 0) starPath.moveTo(px, py);
                else starPath.lineTo(px, py);
            }
            starPath.close();

            strokePaint.setColor(Color.WHITE);
            strokePaint.setAlpha(210);
            strokePaint.setStrokeWidth(Math.max(1.4f, r * 0.012f));
            canvas.drawPath(starPath, strokePaint);
            canvas.restore();

            fillPaint.setColor(Color.WHITE);
            fillPaint.setAlpha(245);
            canvas.drawCircle(0f, 0f, r * 0.08f, fillPaint);

            canvas.restore();
        }
    }
}
