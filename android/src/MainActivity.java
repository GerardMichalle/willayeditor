package io.github.jceronch1.pliego;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/?ejemplo=estructura";
    private static final String POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
            + "worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob: data:; "
            + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private static final int OPEN = 1001;
    static final int SAVE = 1002;
    private WebView editor;
    private FrameLayout screen;
    private ValueCallback<Uri[]> picker;
    private DocumentExport exporter;
    private AiTransport ai;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(BuildFlags.INSPECT);
        screen = new FrameLayout(this);
        editor = new WebView(this);
        screen.addView(editor, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= 35) {
            screen.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets area = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(area.left, area.top, area.right, area.bottom);
                return WindowInsets.CONSUMED;
            });
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
        setContentView(screen);
        screen.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }

        WebSettings settings = editor.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        // SAF uploads require permission for the user-selected content URI.
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        editor.setWebViewClient(new LocalContent());
        editor.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                chooseDocument(callback, params.getAcceptTypes());
                return true;
            }
        });
        exporter = new DocumentExport(this, editor, state);
        ai = new AiTransport(editor);
        editor.addJavascriptInterface(exporter, "PliegoAndroid");
        editor.addJavascriptInterface(ai, "PliegoAi");
        editor.loadUrl(START);
    }

    private static String mime(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".wasm")) return "application/wasm";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".gz")) return "application/gzip";
        return "application/octet-stream";
    }

    private final class LocalContent extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Navigation never needs to leave the bundled editor.
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if ("https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
                    && "GET".equals(request.getMethod()) && path != null
                    && path.matches("/[a-zA-Z0-9_./+@% -]*") && !path.contains("..") && !path.contains("//")) {
                String name = "/".equals(path) ? "index.html" : path.substring(1);
                try {
                    InputStream bytes = getAssets().open(name);
                    String type = mime(name);
                    String charset = type.startsWith("text/") || type.equals("application/javascript")
                            || type.equals("application/json") ? "UTF-8" : null;
                    return new WebResourceResponse(type, charset, 200, "OK",
                            Collections.singletonMap("Content-Security-Policy", POLICY), bytes);
                } catch (IOException unavailable) {
                    // A missing asset stays a local error, without a network fallback.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private void chooseDocument(ValueCallback<Uri[]> callback, String[] accepts) {
        if (picker != null) picker.onReceiveValue(null);
        picker = callback;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        String hints = accepts == null ? "" : String.join(",", accepts).toLowerCase(Locale.ROOT);
        if (hints.contains("image/") || hints.contains(".png")) {
            intent.setType("image/*");
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"image/jpeg", "image/png"});
        } else {
            // .pliego projects have no system-registered MIME type.
            intent.setType("*/*");
        }
        try {
            startActivityForResult(intent, OPEN);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            picker = null;
            callback.onReceiveValue(null);
            Toast.makeText(this, "No se pudo abrir el selector de archivos.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == OPEN && picker != null) {
            picker.onReceiveValue(uri == null ? null : new Uri[] {uri});
            picker = null;
        } else if (request == SAVE) {
            exporter.destination(uri);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        exporter.remember(state);
        super.onSaveInstanceState(state);
    }

    @Override
    public void onConfigurationChanged(Configuration updated) {
        super.onConfigurationChanged(updated);
        screen.requestApplyInsets();
    }

    @Override
    public void onBackPressed() {
        back();
    }

    private void back() {
        editor.evaluateJavascript("window.pliegoBack && window.pliegoBack()", answer -> {
            if (!"true".equals(answer)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        ai.close();
        exporter.close();
        screen.removeView(editor);
        editor.destroy();
        super.onDestroy();
    }
}
