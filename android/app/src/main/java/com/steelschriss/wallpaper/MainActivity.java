package com.steelschriss.wallpaper;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SaveAsPlugin.class);
        registerPlugin(LiveWallpaperPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
