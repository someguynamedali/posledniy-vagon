package app.lastwagon.game;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

/** Полноэкранная оболочка: игра целиком лежит в assets. Сеть нужна только совместной игре (см. Net и Room), микрофон — только голосовому чату. */
public class MainActivity extends Activity {
    private static final String PAGE = "file:///android_asset/index.html";
    private FrameLayout root;
    private WebView web;          // null — страницу забрала система, пока игра была свёрнута
    private boolean shown = true; // игра на экране
    private long goneAt;
    private int gone;
    private Net net;
    private PermissionRequest asked; // игра ждёт ответа о микрофоне

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) try { // картинка заходит под вырез камеры
            WindowManager.LayoutParams p = getWindow().getAttributes();
            WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1);
            getWindow().setAttributes(p);
        } catch (Exception ignored) { }
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(10, 16, 19));
        setContentView(root);
        net = new Net(this);
        createWeb();
        if (state == null) invited(getIntent()); // после поворота или возвращения системой старая ссылка второй раз не срабатывает
        immersive();
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); invited(i); }

    /** Ссылка-приглашение вида https://…/r/КОДМЕТКА. Из неё берётся только код комнаты: сам адрес приложение не открывает. */
    private void invited(Intent i) {
        Uri u = i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 ? null : i.getData();
        String p = u == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : u.getPath();
        if (p != null && p.matches("/r/\\d{6}([0-9a-f]{4})?")) net.invited(p.substring(3));
    }

    private void createWeb() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(10, 16, 19));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // сохранения
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        net.stop(); // страница новая — прежняя комната без хозяина никому не нужна
        net.attach(web);
        web.addJavascriptInterface(net, "LastWagonNet");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !url.startsWith(PAGE); }
            // Android 8+: система забрала память у страницы. Перезапускаем её, сохранение остаётся.
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                root.removeView(v);
                v.destroy();
                if (v != web) return true;
                web = null;
                net.attach(null);
                net.stop();
                if (shown) again(); // свёрнутая игра памяти не занимает: страница появится, когда в неё вернутся
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Микрофон просит сама игра, когда игрок включает голосовой чат. Камера и всё остальное не разрешаются никогда
            @Override public void onPermissionRequest(PermissionRequest r) {
                boolean mic = false;
                for (String s : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(s)) mic = true;
                if (!mic || !"file".equals(r.getOrigin().getScheme())) { r.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); return; }
                if (asked != null) asked.deny();
                asked = r;
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 1);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (asked == r) asked = null; }
        });
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(PAGE);
        web.requestFocus();
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] got) {
        PermissionRequest r = asked;
        asked = null;
        if (r != null) if (got.length > 0 && got[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); else r.deny();
        immersive();
    }

    /** Третий раз за минуту — памяти не хватает совсем: честно закрываемся, а не перезапускаемся по кругу. */
    private void again() {
        long now = SystemClock.elapsedRealtime();
        gone = now - goneAt < 60000 ? gone + 1 : 1;
        goneAt = now;
        if (gone < 3) { createWeb(); return; }
        Toast.makeText(this, "Телефону не хватает памяти. Закройте другие приложения и откройте игру снова: сохранение цело.", Toast.LENGTH_LONG).show();
        finish();
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }

    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.__back?window.__back():false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) finish(); }
        });
    }

    @Override protected void onPause() {
        shown = false;
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        shown = true;
        if (web == null) createWeb(); else web.onResume();
        immersive();
    }

    @Override protected void onDestroy() {
        root.removeAllViews();
        net.close();
        if (web != null) web.destroy();
        web = null;
        super.onDestroy();
    }
}
