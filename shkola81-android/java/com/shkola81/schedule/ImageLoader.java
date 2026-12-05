package com.shkola81.schedule;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.widget.ImageView;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Асинхронная загрузка изображений с кэшем в памяти и на диске.
 *
 * Публичный мост tg.i-c-a.su отдаёт большие файлы нестабильно: соединение
 * «зависает» после ~20–30 КБ. Для него используется докачка Range-запросами
 * по 24 КБ по HTTP; остальные хосты (например, CDN Telegram) качаются обычным
 * запросом за один раз.
 */
public final class ImageLoader {

    public interface Callback {
        void onLoaded(Bitmap bitmap);

        void onError();
    }

    private static final int RANGE_CHUNK = 24 * 1024;
    private static final int MAX_RANGE_CHUNKS = 1000;
    private static final int MAX_RANGE_ATTEMPTS = 8;
    private static final int RANGE_WORKERS = 4;

    private static ImageLoader sInstance;

    private final LruCache<String, Bitmap> memory;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final ExecutorService rangePool = Executors.newFixedThreadPool(RANGE_WORKERS);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final File cacheDir;
    private final int maxDiskFiles = 80;

    private ImageLoader(Context context) {
        Context app = context.getApplicationContext();
        this.cacheDir = new File(app.getFilesDir(), "images");
        if (!cacheDir.exists()) cacheDir.mkdirs();
        int maxKb = (int) (Runtime.getRuntime().maxMemory() / 1024 / 8);
        this.memory = new LruCache<String, Bitmap>(maxKb) {
            @Override
            protected int sizeOf(String key, Bitmap value) {
                return value.getByteCount() / 1024;
            }
        };
    }

    public static synchronized ImageLoader get(Context context) {
        if (sInstance == null) sInstance = new ImageLoader(context);
        return sInstance;
    }

    public void load(final String url, ImageView view, final int reqW, final int reqH) {
        if (url == null || url.isEmpty() || view == null) return;
        final String key = cacheKey(url, reqW, reqH);
        final ImageView target = view;
        target.setTag(R.id.tag_url, url);
        Bitmap cached = memory.get(key);
        if (cached != null) {
            target.setImageBitmap(cached);
            return;
        }
        pool.execute(new Runnable() {
            @Override
            public void run() {
                final Bitmap bitmap = loadBitmap(url, reqW, reqH, key);
                if (bitmap == null) return;
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        Object tag = target.getTag(R.id.tag_url);
                        if (url.equals(tag)) {
                            target.setImageBitmap(bitmap);
                        }
                    }
                });
            }
        });
    }

    public void loadFull(final String url, final int reqW, final int reqH,
                         final Callback callback) {
        if (url == null || url.isEmpty()) {
            if (callback != null) main.post(new Runnable() {
                @Override
                public void run() {
                    callback.onError();
                }
            });
            return;
        }
        final String key = cacheKey(url, reqW, reqH);
        pool.execute(new Runnable() {
            @Override
            public void run() {
                final Bitmap bitmap = loadBitmap(url, reqW, reqH, key);
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        if (callback == null) return;
                        if (bitmap != null) callback.onLoaded(bitmap);
                        else callback.onError();
                    }
                });
            }
        });
    }

    private String cacheKey(String url, int w, int h) {
        return url + "@" + w + "x" + h;
    }

    private Bitmap loadBitmap(String url, int reqW, int reqH, String key) {
        Bitmap cached = memory.get(key);
        if (cached != null) return cached;

        File file = diskFile(url);
        if (!file.exists() || file.length() == 0) {
            if (!download(url, file)) return null;
        }
        Bitmap bitmap = decode(file, reqW, reqH);
        if (bitmap != null) memory.put(key, bitmap);
        return bitmap;
    }

    private Bitmap decode(File file, int reqW, int reqH) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;

            int sample = 1;
            if (reqW > 0 && reqH > 0) {
                // Бюджет по пикселям: широкие фото расписания иначе декодируются целиком.
                long budget = (long) reqW * reqH * 2L;
                while (sample < 8) {
                    long w = bounds.outWidth / sample;
                    long h = bounds.outHeight / sample;
                    if (w * h <= budget) break;
                    sample *= 2;
                }
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sample;
            return BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
        } catch (Throwable t) {
            return null;
        }
    }

    // ---------- скачивание ----------

    private boolean download(String url, File target) {
        File temp = new File(target.getAbsolutePath() + ".tmp");
        try {
            boolean ok;
            if (isFlakyHost(url)) {
                // Мост капризен: тянем кусками по HTTP, при неудаче — обычный HTTPS-запрос.
                ok = downloadChunked(toHttp(url), temp);
                if (!ok) ok = downloadSingle(url, temp, -1);
            } else {
                // CDN Telegram и прочие нормальные хосты — один запрос.
                ok = downloadSingle(url, temp, -1);
            }

            if (!ok || !temp.exists() || temp.length() == 0) {
                temp.delete();
                return false;
            }
            if (target.exists() && !target.delete()) {
                temp.delete();
                return false;
            }
            if (!temp.renameTo(target)) {
                temp.delete();
                return false;
            }
            trimCache();
            return true;
        } catch (Exception e) {
            temp.delete();
            return false;
        }
    }

    private boolean isFlakyHost(String url) {
        return url != null && url.contains("tg.i-c-a.su");
    }

    private String toHttp(String url) {
        if (url != null && url.startsWith("https://")) {
            return "http://" + url.substring("https://".length());
        }
        return url;
    }

    private long contentLength(String url) {
        HttpURLConnection conn = null;
        try {
            conn = open(url);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setRequestMethod("HEAD");
            int code = conn.getResponseCode();
            if (code < 200 || code >= 400) return -1;
            return conn.getContentLengthLong();
        } catch (Exception e) {
            return -1;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private boolean downloadSingle(String url, File temp, long expected) {
        HttpURLConnection conn = null;
        try {
            conn = open(url);
            int code = conn.getResponseCode();
            if (code != 200 && code != 206) return false;

            long total = expected > 0 ? expected : conn.getContentLengthLong();
            long written = 0;
            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(temp)) {
                byte[] buffer = new byte[16384];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    written += read;
                    if (total > 0 && written >= total) break;
                }
            }
            return written > 0 && (total <= 0 || written >= total);
        } catch (Exception e) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private boolean downloadChunked(final String url, File temp) {
        long total = contentLength(url);
        if (total <= 0) return false;
        if (total <= RANGE_CHUNK) return downloadSingle(url, temp, total);

        int count = (int) ((total + RANGE_CHUNK - 1) / RANGE_CHUNK);
        if (count > MAX_RANGE_CHUNKS) return false;

        RandomAccessFile raf = null;
        try {
            raf = new RandomAccessFile(temp, "rw");
            raf.setLength(total);
            final RandomAccessFile output = raf;

            List<Future<Boolean>> futures = new ArrayList<>(count);
            for (int i = 0; i < count; i++) {
                final long start = (long) i * RANGE_CHUNK;
                final long end = Math.min(start + RANGE_CHUNK - 1, total - 1);
                futures.add(rangePool.submit(new Callable<Boolean>() {
                    @Override
                    public Boolean call() {
                        byte[] data = fetchRangeWithRetries(url, start, end);
                        if (data == null) return false;
                        try {
                            synchronized (output) {
                                output.seek(start);
                                output.write(data);
                            }
                            return true;
                        } catch (Exception e) {
                            return false;
                        }
                    }
                }));
            }

            boolean ok = true;
            for (Future<Boolean> future : futures) {
                try {
                    if (!future.get()) ok = false;
                } catch (Exception e) {
                    ok = false;
                }
            }
            raf.setLength(total);
            return ok;
        } catch (Exception e) {
            return false;
        } finally {
            if (raf != null) {
                try {
                    raf.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private byte[] fetchRangeWithRetries(String url, long start, long end) {
        for (int attempt = 0; attempt < MAX_RANGE_ATTEMPTS; attempt++) {
            byte[] data = fetchRange(url, start, end);
            if (data != null) return data;
            try {
                Thread.sleep(120);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
        return null;
    }

    private byte[] fetchRange(String url, long start, long end) {
        HttpURLConnection conn = null;
        try {
            conn = open(url);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("Range", "bytes=" + start + "-" + end);
            if (conn.getResponseCode() != 206) return null;

            long expected = end - start + 1;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = conn.getInputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                long got = 0;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    got += read;
                    if (got >= expected) break;
                }
            }
            byte[] data = out.toByteArray();
            return data.length == (int) expected ? data : null;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private HttpURLConnection open(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setRequestMethod("GET");
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent",
                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 "
                        + "(KHTML, like Gecko) Chrome/120 Mobile Safari/537.36");
        conn.setRequestProperty("Accept", "*/*");
        return conn;
    }

    private File diskFile(String url) {
        return new File(cacheDir, sha1(url) + ".img");
    }

    private void trimCache() {
        File[] files = cacheDir.listFiles();
        if (files == null || files.length <= maxDiskFiles) return;
        List<File> list = new ArrayList<>();
        Collections.addAll(list, files);
        Collections.sort(list, new Comparator<File>() {
            @Override
            public int compare(File a, File b) {
                return Long.compare(a.lastModified(), b.lastModified());
            }
        });
        int toDelete = list.size() - maxDiskFiles;
        for (int i = 0; i < toDelete; i++) list.get(i).delete();
    }

    private static String sha1(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(value.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return String.valueOf(value.hashCode());
        }
    }
}
