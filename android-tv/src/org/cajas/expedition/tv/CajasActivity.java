package org.cajas.expedition.tv;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.hardware.input.InputManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class CajasActivity extends Activity implements InputManager.InputDeviceListener {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + ASSET_HOST + "/experiments/flight/";
    private WebView web;
    private InputManager inputManager;
    private final GameController controller = new GameController(snapshot -> {
        if (web != null) web.evaluateJavascript("window.cajasTvController?.(" + snapshot + ")", null);
    });

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();

        PackageInfo webViewPackage = WebView.getCurrentWebViewPackage();
        if (webViewPackage == null || webViewMajorVersion(webViewPackage.versionName) < 110) {
            showMessage("Update Android System WebView on this device, then reopen Cajas.");
            return;
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        inputManager = getSystemService(InputManager.class);
        inputManager.registerInputDeviceListener(this, null);
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        getSystemService(ActivityManager.class).getMemoryInfo(memory);
        boolean limitedMemory = memory.totalMem <= 2L * 1024 * 1024 * 1024;
        boolean webglPreview = getIntent().getBooleanExtra("webglPreview", false);
        showPlayer(getIntent().getBooleanExtra("canvas", limitedMemory && !webglPreview));
    }

    private void showPlayer(boolean canvas) {
        web = new WebView(this);
        web.setBackgroundColor(0xff152b26);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setAllowFileAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isBundledUrl(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return readAsset(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                controller.sendCurrent();
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                web = null;
                controller.reset();
                if (view.getParent() instanceof ViewGroup parent) parent.removeView(view);
                view.destroy();
                if (canvas) showMessage("The TV closed the game screen. Press Back and reopen Cajas.");
                else getWindow().getDecorView().post(() -> {
                    if (!isFinishing() && !isDestroyed()) showPlayer(true);
                });
                return true;
            }
        });
        setContentView(web);
        web.setFocusableInTouchMode(true);
        web.requestFocus();
        String renderer = canvas ? "canvas" : getIntent().getBooleanExtra("webglPreview", false) ? "webgl-preview" : "";
        web.loadUrl(renderer.isEmpty() ? HOME : HOME + "?renderer=" + renderer);
    }

    private void showMessage(String explanation) {
        TextView message = new TextView(this);
        message.setGravity(android.view.Gravity.CENTER);
        message.setPadding(36, 36, 36, 36);
        message.setTextSize(22);
        message.setText("Cajas Expedition\n\n" + explanation);
        setContentView(message);
    }

    private static int webViewMajorVersion(String version) {
        try {
            return Integer.parseInt(version.split("\\.")[0]);
        } catch (NumberFormatException | NullPointerException ignored) {
            return 0;
        }
    }

    private static boolean isBundledUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getEncodedAuthority());
    }

    private WebResourceResponse readAsset(Uri uri) {
        if (!isBundledUrl(uri)) return emptyResponse(403, "Forbidden");
        String path = uri.getPath();
        if (path == null || !path.startsWith("/") || path.indexOf('\\') >= 0) {
            return emptyResponse(404, "Not Found");
        }
        for (String part : path.split("/")) {
            if (part.equals("..") || part.equals(".")) return emptyResponse(404, "Not Found");
        }
        if (path.endsWith("/")) path += "index.html";
        try {
            String mime = mimeType(path);
            String encoding = mime.startsWith("text/") || mime.equals("application/json") ? "UTF-8" : null;
            return new WebResourceResponse(mime, encoding, 200, "OK",
                Collections.singletonMap("X-Content-Type-Options", "nosniff"), getAssets().open(path.substring(1)));
        } catch (IOException ignored) {
            if (path.equals("/experiments/flight/data/scenery.json")) return emptyResponse(204, "No Content");
            return emptyResponse(404, "Not Found");
        }
    }

    private static String mimeType(String path) {
        return switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html" -> "text/html";
            case "js", "mjs" -> "text/javascript";
            case "css" -> "text/css";
            case "json", "gltf" -> "application/json";
            case "mp3" -> "audio/mpeg";
            case "webp" -> "image/webp";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "svg" -> "image/svg+xml";
            case "woff2" -> "font/woff2";
            case "md", "txt" -> "text/plain";
            default -> "application/octet-stream";
        };
    }

    private static WebResourceResponse emptyResponse(int status, String label) {
        return new WebResourceResponse("text/plain", StandardCharsets.UTF_8.name(), status, label,
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (web != null && controller.handleKey(event)) return true;
        String action = switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_DPAD_UP -> "up";
            case KeyEvent.KEYCODE_DPAD_DOWN -> "down";
            case KeyEvent.KEYCODE_DPAD_LEFT -> "left";
            case KeyEvent.KEYCODE_DPAD_RIGHT -> "right";
            case KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> "flap";
            default -> null;
        };
        if (web == null || action == null) return super.dispatchKeyEvent(event);
        boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
        if ((down && event.getRepeatCount() == 0) || event.getAction() == KeyEvent.ACTION_UP) {
            web.evaluateJavascript("window.cajasTvRemote?.('" + action + "'," + down + ")", null);
        }
        return true;
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        return (web != null && controller.handleMotion(event)) || super.dispatchGenericMotionEvent(event);
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("window.cajasTvRemote?.('back')", result -> {
            if (!"true".equals(result)) finish();
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideSystemBars();
        else resetInput();
    }

    private void resetInput() {
        controller.reset();
        if (web != null) web.evaluateJavascript("window.cajasTvRemote?.('reset')", null);
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        resetInput();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (inputManager != null) inputManager.unregisterInputDeviceListener(this);
        if (web != null) web.destroy();
        super.onDestroy();
    }

    @Override public void onInputDeviceAdded(int id) { }
    @Override public void onInputDeviceChanged(int id) { controller.removeDevice(id); }
    @Override public void onInputDeviceRemoved(int id) { controller.removeDevice(id); }
}
