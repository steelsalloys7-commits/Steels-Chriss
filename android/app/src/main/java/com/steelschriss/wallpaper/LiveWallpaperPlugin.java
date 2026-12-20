package com.steelschriss.wallpaper;

import android.Manifest;
import android.app.Activity;
import android.app.WallpaperManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Stores complete bond and field state and opens Android's live wallpaper preview. */
@CapacitorPlugin(
    name = "LiveWallpaper",
    permissions = {@Permission(strings = {Manifest.permission.RECORD_AUDIO}, alias = "microphone")}
)
public class LiveWallpaperPlugin extends Plugin {

    private static final String[] STRING_KEYS = {
        "skyTop", "skyHorizon", "groundTop", "accent", "secondary",
        "ring0", "ring1", "ring2", "fieldMode", "energyState", "emblemMode", "soulsJson"
    };
    private static final String[] NUMBER_KEYS = {"speed", "glow", "density"};

    @PluginMethod
    public void saveConfig(PluginCall call) {
        SharedPreferences.Editor editor = getContext()
            .getSharedPreferences(SolsticeWallpaperService.PREFS, Context.MODE_PRIVATE)
            .edit();
        for (String key : STRING_KEYS) {
            String value = call.getString(key);
            if (value != null) {
                editor.putString(key, value);
            }
        }
        for (String key : NUMBER_KEYS) {
            Float value = call.getFloat(key);
            if (value != null) {
                editor.putFloat(key, value);
            }
        }
        Boolean audio = call.getBoolean("audioReactive", false);
        editor.putBoolean("audioReactive", audio != null && audio);
        Boolean subliminal = call.getBoolean("subliminalResonance", true);
        editor.putBoolean("subliminalResonance", subliminal != null && subliminal);
        editor.apply();
        call.resolve();
    }

    @PluginMethod
    public void sendPartnerSignal(PluginCall call) {
        Float strength = call.getFloat("pulseStrength", 0.8f);
        Long ts = call.getLong("timestampMs", System.currentTimeMillis());
        SharedPreferences.Editor editor = getContext()
            .getSharedPreferences(SolsticeWallpaperService.PREFS, Context.MODE_PRIVATE)
            .edit();
        editor.putLong("partnerPulseTs", ts != null ? ts : System.currentTimeMillis());
        editor.putFloat("partnerPulseStrength", strength != null ? strength : 0.8f);
        editor.apply();
        call.resolve();
    }

    @PluginMethod
    public void requestAudioPermission(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            resolveGranted(call, true);
            return;
        }
        requestPermissionForAlias("microphone", call, "audioPermissionCallback");
    }

    @PermissionCallback
    private void audioPermissionCallback(PluginCall call) {
        resolveGranted(call, getPermissionState("microphone") == PermissionState.GRANTED);
    }

    private void resolveGranted(PluginCall call, boolean granted) {
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openPicker(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("The app screen is not available right now.");
            return;
        }

        ComponentName component = new ComponentName(getContext(), SolsticeWallpaperService.class);
        Intent preview = new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
        preview.putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, component);
        try {
            activity.startActivity(preview);
            JSObject ret = new JSObject();
            ret.put("opened", "preview");
            call.resolve(ret);
            return;
        } catch (ActivityNotFoundException ignored) {
            // Fall through to system chooser
        }

        try {
            activity.startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER));
            JSObject ret = new JSObject();
            ret.put("opened", "chooser");
            call.resolve(ret);
        } catch (ActivityNotFoundException e) {
            call.reject("This device has no live wallpaper picker.");
        }
    }
}
