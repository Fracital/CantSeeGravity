package com.cantseegravity.mobile;

import android.webkit.JavascriptInterface;

public final class MobileBridge {
    static {
        System.loadLibrary("csg_mobile");
    }

    public static final int LIFE_FOREGROUND = 0;
    public static final int LIFE_BACKGROUND = 1;
    public static final int LIFE_LOW_MEMORY = 2;

    public static native boolean nativeInit(float viewportW, float viewportH);
    public static native void nativeDestroy();
    public static native void nativeSetLifecycle(int state);
    public static native void nativeSetSafeArea(float top, float right, float bottom, float left);
    public static native boolean nativeHandleBack();
    public static native boolean nativeDispatchAction(String action, String arg);
    public static native String nativeSnapshotJson();
    public static native byte[] nativeBuildChannelBinding(byte[] input);

    @JavascriptInterface
    public boolean dispatchAction(String action, String arg) {
        return nativeDispatchAction(action, arg);
    }

    @JavascriptInterface
    public String snapshotJson() {
        return nativeSnapshotJson();
    }
}
