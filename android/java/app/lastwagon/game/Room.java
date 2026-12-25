package app.lastwagon.game;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Комната локальной игры: маленький HTTP- и WebSocket-сервер. Работает внутри приложения хозяина, интернет не нужен.
 * Сервер ничего не знает об игре: он раздаёт страницу с игрой и передаёт сообщения между хозяином и гостями.
 * Класс не зависит от Android, поэтому проверяется и на обычной Java.
 *
 * Сообщения хозяина начинаются с адресата: «0» — всем, «1»…«9» — одному гостю, «!» — команда серверу.
 * «~» после адресата помечает снимок мира: если прежний снимок ещё не ушёл, он заменяется новым.
 * «!p» — проверка связи, сервер отвечает тем же.
 * Голос — двоичные сообщения: говорящий шлёт кусочек один раз, сервер приписывает номер игрока и раздаёт остальным.
 * Номер назначает хозяин («!kМЕСТОНОМЕР»). Если у получателя уже очередь, кусочек выбрасывается.
 * К сообщению гостя сервер добавляет спереди его номер. Свои сообщения сервер начинает с «!».
 */
public class Room {
    public interface Page { InputStream open() throws IOException; }
    public static final int PORT = 41041;
    private static final int LAG = 24 << 10, QUIET = 9000, HEAD = 8192, GUEST_MAX = 64 << 10, HOST_MAX = 2 << 20, QUEUE = 4 << 20;

    private final Page page;
    private final int max;
    private final String key;
    private final Peer[] guests;
    private final AtomicInteger threads = new AtomicInteger();
    private volatile Peer host;
    private volatile ServerSocket server;
    private volatile boolean open, locked;
    private volatile String info = "{}";

    public Room(Page page, int max) {
        this.page = page;
        this.max = Math.max(1, Math.min(8, max));
        guests = new Peer[this.max + 1];
        byte[] k = new byte[16];
        new SecureRandom().nextBytes(k);
        StringBuilder s = new StringBuilder();
        for (byte b : k) s.append(String.format("%02x", b & 255));
        key = s.toString();
    }

    public String key() { return key; }
    public int port() { ServerSocket s = server; return s == null ? 0 : s.getLocalPort(); }
    public boolean isOpen() { return open; }

    /** Порт по умолчанию постоянный, чтобы адрес комнаты было легко искать; занят — берётся соседний. */
    public synchronized void start() throws IOException {
        if (open) return;
        IOException last = null;
        for (int i = 0; i < 5 && server == null; i++) {
            ServerSocket s = new ServerSocket();
            try { s.setReuseAddress(true); s.bind(new InetSocketAddress(PORT + i), 16); server = s; }
            catch (IOException e) { last = e; close(s); }
        }
        if (server == null) throw last;
        open = true;
        spawn("room-accept", new Runnable() { @Override public void run() { accept(); } });
        spawn("room-watch", new Runnable() { @Override public void run() { watch(); } });
    }

    public synchronized void stop() {
        open = false;
        close(server);
        server = null;
        for (Peer p : peers()) p.bye(4001);
        Peer h = host;
        if (h != null) h.bye(4001);
    }

    private static void spawn(String name, Runnable r) { Thread t = new Thread(r, name); t.setDaemon(true); t.start(); }
    private static void close(java.io.Closeable c) { if (c != null) try { c.close(); } catch (IOException ignored) { } }

    private void accept() {
        while (open) {
            final Socket s;
            try { s = server.accept(); } catch (Exception e) { if (open) continue; return; }
            if (threads.get() > 24) { close(s); continue; } // защита от наплыва соединений
            threads.incrementAndGet();
            spawn("room-conn", new Runnable() { @Override public void run() { try { serve(s); } catch (Exception ignored) { } finally { threads.decrementAndGet(); close(s); } } });
        }
    }

    /** Гость, который молчит дольше QUIET, потерял связь: его место освобождается. */
    private void watch() {
        while (open) {
            try { Thread.sleep(2000); } catch (InterruptedException e) { return; }
            long now = System.nanoTime() / 1000000;
            for (Peer p : peers()) if (now - p.heard > QUIET) p.bye(4000); else p.send(9, new byte[0], false);
        }
    }

    private List<Peer> peers() { List<Peer> l = new ArrayList<Peer>(); synchronized (guests) { for (Peer p : guests) if (p != null) l.add(p); } return l; }

    // ---------- HTTP ----------
    private void serve(Socket s) throws Exception {
        s.setTcpNoDelay(true);
        s.setSoTimeout(6000);
        InputStream in = new BufferedInputStream(s.getInputStream(), 16384);
        OutputStream out = s.getOutputStream();
        String[] lines = head(in);
        if (lines == null) return;
        String[] rq = lines[0].split(" ");
        if (rq.length < 2 || !rq[0].equals("GET")) { reply(out, "405 Method Not Allowed", "text/plain", new byte[0]); return; }
        String path = rq[1], query = "", wsKey = null;
        int q = path.indexOf('?');
        if (q >= 0) { query = path.substring(q + 1); path = path.substring(0, q); }
        for (String l : lines) if (l.regionMatches(true, 0, "Sec-WebSocket-Key:", 0, 18)) wsKey = l.substring(18).trim();
        if (path.equals("/ws") && wsKey != null) { socket(s, in, out, query, wsKey); return; }
        if (path.equals("/room")) { reply(out, "200 OK", "application/json; charset=utf-8", state().getBytes("UTF-8")); return; }
        if (path.equals("/") || path.equals("/index.html")) { page(out); return; }
        reply(out, "404 Not Found", "text/plain", new byte[0]);
    }

    private static String[] head(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(512);
        int tail = 0, c;
        while ((c = in.read()) >= 0) {
            b.write(c);
            tail = c == '\n' ? tail + 1 : c == '\r' ? tail : 0;
            if (tail == 2) return b.toString("ISO-8859-1").split("\r?\n");
            if (b.size() > HEAD) return null;
        }
        return null;
    }

    private String state() {
        int n = peers().size();
        return "{\"game\":\"last-wagon\",\"guests\":" + n + ",\"max\":" + max + ",\"free\":" + (n < max && !locked && host != null) + ",\"info\":" + info + "}";
    }

    private static void reply(OutputStream out, String status, String type, byte[] body) throws IOException {
        out.write(("HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n").getBytes("ISO-8859-1"));
        out.write(body);
        out.flush();
    }

    private void page(OutputStream out) throws IOException {
        InputStream in = page.open();
        try {
            out.write("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n".getBytes("ISO-8859-1"));
            byte[] b = new byte[32768];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            out.flush();
        } finally { close(in); }
    }

    // ---------- WebSocket ----------
    private void socket(Socket s, InputStream in, OutputStream out, String query, String wsKey) throws Exception {
        boolean asHost = query.equals("host=" + key) && s.getInetAddress().isLoopbackAddress();
        if (query.startsWith("host=") && !asHost) { reply(out, "403 Forbidden", "text/plain", new byte[0]); return; }
        byte[] d = MessageDigest.getInstance("SHA-1").digest((wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes("ISO-8859-1"));
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + base64(d) + "\r\n\r\n").getBytes("ISO-8859-1"));
        out.flush();
        s.setSoTimeout(0);
        final Peer p = new Peer(s, in, out);
        if (asHost) {
            Peer old = host;
            host = p;
            if (old != null) old.bye(4002);
            p.text("!you 0");
            for (Peer g : peers()) { p.text("!+" + g.id); g.text("!h+"); }
        } else synchronized (guests) {
            if (host == null || locked) p.no = host == null ? 4003 : 4004;
            else { for (int i = 1; i <= max && p.id == 0; i++) if (guests[i] == null) { guests[i] = p; p.id = i; } if (p.id == 0) p.no = 4005; }
        }
        spawn("room-write", new Runnable() { @Override public void run() { p.write(); } });
        if (p.no != 0) { p.bye(p.no); Thread.sleep(300); return; }
        if (!asHost) { p.text("!you " + p.id); Peer h = host; if (h != null) h.text("!+" + p.id); }
        try { p.read(asHost); } catch (Exception ignored) { } finally { gone(p, asHost); }
    }

    private void gone(Peer p, boolean wasHost) {
        p.bye(0);
        if (wasHost) { if (host == p) { host = null; for (Peer g : peers()) g.text("!h-"); } return; }
        synchronized (guests) { if (guests[p.id] == p) guests[p.id] = null; }
        Peer h = host;
        if (h != null) h.text("!-" + p.id);
    }

    private void fromHost(byte[] m) throws IOException {
        if (m.length < 2) return;
        if (m[0] == '!') { command(new String(m, 1, m.length - 1, "UTF-8")); return; }
        boolean vol = m[1] == '~';
        byte[] body = new byte[m.length - 1];
        System.arraycopy(m, 1, body, 0, body.length);
        int to = m[0] - '0';
        if (to == 0) { for (Peer g : peers()) g.send(1, body, vol); return; }
        Peer g = null;
        synchronized (guests) { if (to > 0 && to <= max) g = guests[to]; }
        if (g != null) g.send(1, body, vol);
    }

    private void talk(Peer from, int k, byte[] d) {
        if (k < 0 || d.length < 8 || d.length > 1200) return;
        byte[] m = new byte[d.length + 1];
        m[0] = (byte) k;
        System.arraycopy(d, 0, m, 1, d.length);
        Peer h = host;
        if (h != null && h != from && !h.late()) h.send(2, m, false);
        for (Peer g : peers()) if (g != from && g.k >= 0 && !g.late()) g.send(2, m, false);
    }

    private void command(String c) {
        if (c.startsWith("x") && c.length() == 2) { int i = c.charAt(1) - '0'; Peer g = null; synchronized (guests) { if (i > 0 && i <= max) g = guests[i]; } if (g != null) g.bye(4006); }
        else if (c.startsWith("k") && c.length() == 3) { int i = c.charAt(1) - '0'; synchronized (guests) { if (i > 0 && i <= max && guests[i] != null) guests[i].k = c.charAt(2) - '0'; } }
        else if (c.startsWith("i")) info = c.substring(1); // что показать тем, кто ищет комнату
        else if (c.equals("l1")) locked = true;
        else if (c.equals("l0")) locked = false;
    }

    private static final class Frame { final int op; final byte[] d; final boolean vol; Frame(int op, byte[] d, boolean vol) { this.op = op; this.d = d; this.vol = vol; } }

    private final class Peer {
        final Socket s; final InputStream in; final OutputStream out;
        final ArrayDeque<Frame> q = new ArrayDeque<Frame>();
        int id, no, size;
        volatile int k = -1; // номер игрока: назначает хозяин
        boolean closing;
        volatile long heard = System.nanoTime() / 1000000;
        Peer(Socket s, InputStream in, OutputStream out) { this.s = s; this.in = in; this.out = out; }

        void text(String t) { try { send(1, t.getBytes("UTF-8"), false); } catch (IOException ignored) { } }

        void send(int op, byte[] d, boolean vol) {
            synchronized (q) {
                if (closing) return;
                if (vol) for (Iterator<Frame> i = q.iterator(); i.hasNext(); ) { Frame f = i.next(); if (f.vol) { i.remove(); size -= f.d.length; } }
                q.add(new Frame(op, d, vol));
                size += d.length;
                if (size > QUEUE) { closing = true; close(s); } // связь есть, но данные не проходят
                q.notifyAll();
            }
        }

        boolean late() { synchronized (q) { return size > LAG; } }

        void bye(int code) {
            synchronized (q) { if (!closing) { if (code > 0) q.add(new Frame(8, new byte[]{(byte) (code >> 8), (byte) code}, false)); closing = true; q.notifyAll(); } }
        }

        void write() {
            try {
                while (true) {
                    Frame f;
                    synchronized (q) { while (q.isEmpty() && !closing) q.wait(); f = q.poll(); if (f == null) break; size -= f.d.length; }
                    int n = f.d.length;
                    byte[] h = n < 126 ? new byte[]{(byte) (128 | f.op), (byte) n} : n < 65536 ? new byte[]{(byte) (128 | f.op), 126, (byte) (n >> 8), (byte) n} : new byte[]{(byte) (128 | f.op), 127, 0, 0, 0, 0, (byte) (n >> 24), (byte) (n >> 16), (byte) (n >> 8), (byte) n};
                    byte[] all = new byte[h.length + n];
                    System.arraycopy(h, 0, all, 0, h.length);
                    System.arraycopy(f.d, 0, all, h.length, n);
                    out.write(all);
                    out.flush();
                }
            } catch (Exception ignored) { }
            close(s);
        }

        private int u8() throws IOException { int c = in.read(); if (c < 0) throw new IOException("конец"); return c; }

        void read(boolean asHost) throws IOException {
            ByteArrayOutputStream part = null;
            int kind = 1, limit = asHost ? HOST_MAX : GUEST_MAX;
            while (true) {
                int a = u8(), b = u8(), op = a & 15;
                long n = b & 127;
                if (n == 126) n = u8() << 8 | u8(); else if (n == 127) { n = 0; for (int i = 0; i < 8; i++) n = n << 8 | u8(); }
                if ((b & 128) == 0 || n < 0 || n > limit) return; // клиент обязан маскировать данные
                byte[] k = {(byte) u8(), (byte) u8(), (byte) u8(), (byte) u8()}, d = new byte[(int) n];
                for (int at = 0; at < d.length; ) { int r = in.read(d, at, d.length - at); if (r < 0) return; at += r; }
                for (int i = 0; i < d.length; i++) d[i] ^= k[i & 3];
                heard = System.nanoTime() / 1000000;
                if (op == 8) return;
                if (op == 9) { send(10, d, false); continue; }
                if (op == 10) continue;
                if (op == 0 && part == null || op > 2) return;
                boolean fin = (a & 128) != 0;
                if (op != 0) kind = op;
                if (!fin || part != null) { if (part == null) part = new ByteArrayOutputStream(); part.write(d); if (part.size() > limit) return; if (!fin) continue; d = part.toByteArray(); part = null; }
                if (kind == 2) { if (asHost ? host == this : guests[id] == this) talk(this, asHost ? 0 : this.k, d); }
                else if (asHost) fromHost(d);
                else if (d.length == 2 && d[0] == '!' && d[1] == 'p') text("!p");
                else { Peer h = host; if (h != null) { byte[] m = new byte[d.length + 1]; m[0] = (byte) ('0' + id); System.arraycopy(d, 0, m, 1, d.length); h.send(1, m, false); } }
            }
        }
    }

    private static String base64(byte[] d) { // java.util.Base64 появился только в Android 8
        String A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? d[i + 1] & 255 : 0) << 8 | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(A.charAt(v >> 18)).append(A.charAt(v >> 12 & 63)).append(i + 1 < d.length ? A.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? A.charAt(v & 63) : '=');
        }
        return s.toString();
    }

    // ---------- Адреса и поиск ----------
    /** Адреса этого устройства в локальной сети. Мобильная сеть и VPN не подходят: к ним никто рядом не подключится. */
    public static List<String> addresses() {
        List<String> best = new ArrayList<String>(), rest = new ArrayList<String>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                String w = n.getName();
                if (!n.isUp() || n.isLoopback() || w.matches("(?i).*(rmnet|ccmni|pdp|tun|ppp|clat|dummy|ipsec|wwan|seth|usb_net).*")) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && !a.isLinkLocalAddress()) (w.matches("(?i).*(wlan|ap|wifi|eth).*") ? best : rest).add(a.getHostAddress());
            }
        } catch (Exception ignored) { }
        best.addAll(rest);
        return best;
    }

    /** Обходит все 254 адреса сети и возвращает найденные комнаты строкой JSON. Занимает две-три секунды. */
    public static String find(List<String> mine) {
        final List<String> all = Collections.synchronizedList(new ArrayList<String>()), found = Collections.synchronizedList(new ArrayList<String>());
        for (String a : mine) { String net = a.substring(0, a.lastIndexOf('.') + 1); for (int i = 1; i < 255; i++) if (!(net + i).equals(a) && !all.contains(net + i)) all.add(net + i); }
        final AtomicInteger at = new AtomicInteger();
        List<Thread> pool = new ArrayList<Thread>();
        for (int k = 0; k < 40; k++) {
            Thread t = new Thread("room-find") { @Override public void run() { for (int i; (i = at.getAndIncrement()) < all.size(); ) { String r = ask(all.get(i), PORT, 450); if (r != null) found.add("{\"at\":\"" + all.get(i) + ":" + PORT + "\",\"room\":" + r + "}"); } } };
            t.setDaemon(true); t.start(); pool.add(t);
        }
        for (Thread t : pool) try { t.join(12000); } catch (InterruptedException ignored) { }
        return found.toString();
    }

    /** Комната по адресу или null. Ответ проверяется: на этом порту может оказаться чужая программа. */
    static String ask(String ip, int port, int wait) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(ip, port), wait);
            s.setSoTimeout(1500);
            s.getOutputStream().write(("GET /room HTTP/1.1\r\nHost: " + ip + "\r\nConnection: close\r\n\r\n").getBytes("ISO-8859-1"));
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] d = new byte[2048];
            for (int n; b.size() < 8192 && (n = s.getInputStream().read(d)) > 0; ) b.write(d, 0, n);
            String t = b.toString("UTF-8");
            int i = t.indexOf("\r\n\r\n");
            return i > 0 && t.startsWith("{\"game\":\"last-wagon\"", i + 4) ? t.substring(i + 4) : null;
        } catch (IOException e) { return null; } finally { close(s); }
    }
}
