package com.cantseegravity.mobile;

import android.app.Activity;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public final class MobileMainActivity extends Activity {
    private WebView webView;
    private final MobileBridge bridge = new MobileBridge();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        MobileBridge.nativeInit(dm.widthPixels / dm.density, dm.heightPixels / dm.density);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                view.evaluateJavascript(
                    "window.__CSG_API_BASE__ = 'https://api.kali.best';",
                    null
                );
            }
        });
        webView.addJavascriptInterface(bridge, "CsgMobileBridge");

        webView.setOnApplyWindowInsetsListener((View v, WindowInsets insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
            float d = dm.density;
            MobileBridge.nativeSetSafeArea(
                bars.top / d, bars.right / d, bars.bottom / d, bars.left / d
            );
            return insets;
        });

        setContentView(webView);
        webView.loadUrl("https://kali.best/");
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (MobileBridge.nativeHandleBack()) {
            if (webView != null) {
                webView.evaluateJavascript(
                    "window.__csgApplySnapshot && window.__csgApplySnapshot(JSON.parse(window.CsgMobileBridge.snapshotJson()));",
                    null
                );
            }
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onResume() {
        super.onResume();
        MobileBridge.nativeSetLifecycle(MobileBridge.LIFE_FOREGROUND);
    }

    @Override
    protected void onPause() {
        MobileBridge.nativeSetLifecycle(MobileBridge.LIFE_BACKGROUND);
        super.onPause();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            MobileBridge.nativeSetLifecycle(MobileBridge.LIFE_LOW_MEMORY);
        }
    }

    @Override
    protected void onDestroy() {
        MobileBridge.nativeDestroy();
        super.onDestroy();
    }
}
