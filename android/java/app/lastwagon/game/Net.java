package app.lastwagon.game;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

/**
 * Мост между страницей игры и сервером комнаты. Виден только нашей странице из assets: другие адреса оболочка не открывает.
 * Всё, что может ждать сеть, выполняется в своём потоке и отвечает через window.__room(событие, данные).
 */
public class Net {
    private final Activity app;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Room room;
    private volatile WebView web;
    private volatile boolean finding;

    Net(Activity a) { app = a; }

    void attach(WebView w) { web = w; }

    private void tell(final String event, final String json) {
        main.post(new Runnable() { @Override public void run() {
            WebView w = web;
            if (w != null) w.evaluateJavascript("window.__room&&window.__room(" + quote(event) + "," + json + ")", (ValueCallback<String>) null);
        } });
    }

    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32 || c == 0x2028 || c == 0x2029 || c == '<') b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private String state() {
        StringBuilder b = new StringBuilder("{\"open\":").append(room != null && room.isOpen());
        if (room != null && room.isOpen()) b.append(",\"port\":").append(room.port()).append(",\"key\":").append(quote(room.key()));
        b.append(",\"addrs\":[");
        List<String> a = Room.addresses();
        for (int i = 0; i < a.size(); i++) b.append(i > 0 ? "," : "").append(quote(a.get(i)));
        return b.append("]}").toString();
    }

    /** Окно Android «Поделиться»: игрок сам выбирает, кому и через что отправить приглашение. */
    @JavascriptInterface public void share(final String text) {
        main.post(new Runnable() { @Override public void run() {
            try { app.startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Пригласить в игру")); } catch (Exception ignored) { }
        } });
    }

    @JavascriptInterface public boolean copy(String text) {
        try { ((ClipboardManager) app.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Последний вагон", text)); return true; } catch (Exception e) { return false; }
    }

    // Приглашение, по которому открыли приложение. Страница забирает его, когда загрузится; если уже загружена — узнаёт сразу
    private String invite = "";
    synchronized void invited(String code) { invite = code; tell("invite", quote(code)); }
    @JavascriptInterface public synchronized String invite() { String c = invite; invite = ""; return c; }

    /** Открыть комнату на max гостей. Возвращает состояние или {"error":"…"}. */
    @JavascriptInterface public synchronized String start(int max) {
        try {
            if (room == null || !room.isOpen()) {
                room = new Room(new Room.Page() { @Override public InputStream open() throws IOException { return app.getAssets().open("index.html"); } }, Math.max(1, Math.min(8, max)));
                room.start();
            }
            return state();
        } catch (Exception e) {
            room = null;
            return "{\"error\":" + quote(String.valueOf(e.getMessage())) + "}";
        }
    }

    @JavascriptInterface public synchronized String info() { return state(); }

    /**
     * Адреса в локальной сети и признак valid: Android сам проверил, что через одну из сетей доступен интернет.
     * Мобильный интернет локальной сетью не считается, его адресов в списке нет.
     */
    @JavascriptInterface public String net() {
        boolean valid = false;
        try {
            ConnectivityManager c = (ConnectivityManager) app.getSystemService(Context.CONNECTIVITY_SERVICE);
            for (Network n : c.getAllNetworks()) {
                NetworkCapabilities q = c.getNetworkCapabilities(n);
                if (q != null && q.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && q.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) valid = true;
            }
        } catch (Exception ignored) { }
        StringBuilder b = new StringBuilder("{\"valid\":").append(valid).append(",\"addrs\":[");
        List<String> a = Room.addresses();
        for (int i = 0; i < a.size(); i++) b.append(i > 0 ? "," : "").append(quote(a.get(i)));
        return b.append("]}").toString();
    }

    @JavascriptInterface public synchronized void stop() { if (room != null) room.stop(); room = null; }

    /** Поиск комнат в своей сети. Ответ: __room('found', [{at, room}]) */
    @JavascriptInterface public void find() {
        if (finding) return;
        finding = true;
        Thread t = new Thread("room-search") { @Override public void run() {
            String r = "[]";
            try { r = Room.find(Room.addresses()); } catch (Exception ignored) { } finally { finding = false; }
            tell("found", r);
        } };
        t.setDaemon(true);
        t.start();
    }

    /**
     * Wi-Fi без интернета Android считает «плохой» сетью и при включённых мобильных данных ведёт соединения мимо неё.
     * Пока игрок в чужой комнате, приложение ходит только через Wi-Fi. Возвращает, нашлась ли такая сеть.
     */
    @JavascriptInterface public boolean wifi(boolean on) {
        try {
            ConnectivityManager c = (ConnectivityManager) app.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (!on) { c.bindProcessToNetwork(null); return true; }
            for (Network n : c.getAllNetworks()) {
                NetworkCapabilities q = c.getNetworkCapabilities(n);
                if (q != null && q.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return c.bindProcessToNetwork(n);
            }
        } catch (Exception ignored) { }
        return false;
    }

    void close() { web = null; stop(); wifi(false); }
}
