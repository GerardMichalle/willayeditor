package io.github.jceronch1.pliego;

import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * Pinta las barras del sistema con el tema de la interfaz web (claro u oscuro). La última elección se recuerda
 * para que al abrir la aplicación las barras ya tengan el color correcto, antes de que cargue la página.
 */
final class SystemBars {
    private static final int LIGHT = 0xFFFFFFFF;
    private static final int DARK = 0xFF1A1B1E; // --color-paper en tema oscuro (src/theme.css)
    private final Activity activity;
    private final WebView page;

    SystemBars(Activity activity, WebView page) {
        this.activity = activity;
        this.page = page;
    }

    /** Aplica el último tema recordado. Se llama desde el hilo principal, antes de mostrar la pantalla. */
    void restore() {
        apply(activity.getSharedPreferences("barras", Context.MODE_PRIVATE).getBoolean("oscuro", false));
    }

    @JavascriptInterface
    public void paint(boolean dark) {
        activity.getSharedPreferences("barras", Context.MODE_PRIVATE).edit().putBoolean("oscuro", dark).apply();
        activity.runOnUiThread(() -> apply(dark));
    }

    @SuppressWarnings("deprecation")
    private void apply(boolean dark) {
        int color = dark ? DARK : LIGHT;
        Window window = activity.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(color));
        // Sin esto, al reabrir en oscuro la página se ve blanca hasta que termina de cargar.
        page.setBackgroundColor(color);
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
        View decor = window.getDecorView();
        int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int flags = decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(dark ? flags & ~light : flags | light);
    }
}
