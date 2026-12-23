package app.scrublane.editor;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** What the pages may ask of the phone: keep a finished file, share it, keep the screen on, and pack sound as AAC. They see it as window.ScrublanePhone. */
public class Bridge {
  private static final String TAG = "Scrublane";
  private final MainActivity app;

  Bridge(MainActivity app) { this.app = app; }

  /* Files arrive in pieces, because a page can't hand over a whole one at once */
  private static class Piece { OutputStream out; Uri uri; File file; String where, type; }
  private final Map<String, Piece> open = new HashMap<>();

  @JavascriptInterface public synchronized String start(String name, String type, String how) {
    Piece p = new Piece();
    name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "-");
    if (name.isEmpty() || name.startsWith(".")) name = "scrublane" + name;
    p.type = type == null ? "" : type.split(";")[0];
    if (!p.type.startsWith("video/") && !p.type.startsWith("image/")) p.type = Shared.typeOf(name); // so Android keeps the ending the file has
    try {
      if ("share".equals(how)) {
        File dir = new File(Shared.folder(app), UUID.randomUUID().toString());
        if (!dir.mkdirs()) return "";
        p.file = new File(dir, name);
        p.out = new FileOutputStream(p.file);
      } else {
        boolean video = p.type.startsWith("video/"), picture = p.type.startsWith("image/");
        Uri shelf = video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : picture ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        String folder = video ? Environment.DIRECTORY_MOVIES : picture ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS;
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, p.type);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/Scrublane");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1); // hidden from other apps until it is whole
        p.uri = app.getContentResolver().insert(shelf, v);
        if (p.uri == null) return "";
        p.where = video || picture ? "Saved to your gallery, in the Scrublane album." : "Saved in Downloads, in the Scrublane folder.";
        p.out = app.getContentResolver().openOutputStream(p.uri);
      }
      if (p.out == null) { drop(p); return ""; }
    } catch (IOException | RuntimeException e) { Log.w(TAG, "start", e); drop(p); return ""; }
    String id = UUID.randomUUID().toString();
    open.put(id, p);
    return id;
  }

  @JavascriptInterface public synchronized boolean add(String id, String base64) {
    Piece p = open.get(id);
    if (p == null) return false;
    try { p.out.write(Base64.decode(base64, Base64.DEFAULT)); return true; }
    catch (IOException | RuntimeException e) { Log.w(TAG, "add", e); return false; }
  }

  @JavascriptInterface public synchronized boolean done(String id, String how) {
    Piece p = open.remove(id);
    if (p == null) return false;
    try {
      p.out.close(); p.out = null;
      if ("drop".equals(how)) { drop(p); return true; }
      if (p.uri != null) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        app.getContentResolver().update(p.uri, v, null, null);
        app.runOnUiThread(() -> app.say(p.where));
        return true;
      }
      Uri u = new Uri.Builder().scheme(ContentResolver.SCHEME_CONTENT).authority(Shared.HOST).appendPath(p.file.getParentFile().getName()).appendPath(p.file.getName()).build();
      Intent send = new Intent(Intent.ACTION_SEND).setType(p.type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      send.setClipData(ClipData.newRawUri(null, u));
      app.runOnUiThread(() -> { try { app.startActivity(Intent.createChooser(send, null)); } catch (RuntimeException e) { Log.w(TAG, "share", e); } });
      return true;
    } catch (IOException | RuntimeException e) { Log.w(TAG, "done", e); drop(p); return false; }
  }

  private void drop(Piece p) {
    try { if (p.out != null) p.out.close(); } catch (IOException e) { Log.w(TAG, "drop", e); }
    if (p.uri != null) try { app.getContentResolver().delete(p.uri, null, null); } catch (RuntimeException e) { Log.w(TAG, "drop", e); }
    if (p.file != null) MainActivity.clear(p.file.getParentFile());
  }

  synchronized void close() { for (Piece p : open.values()) drop(p); open.clear(); stopSound(); }

  @JavascriptInterface public void look(boolean dark) { app.runOnUiThread(() -> app.bars(dark)); }

  @JavascriptInterface public void awake(boolean on) {
    app.busy = on;
    app.runOnUiThread(() -> { if (on) app.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else app.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
  }

  /* Sound as AAC, for phones whose WebView can't make it. In goes 16-bit stereo at 48000 a second, as base64. Out comes "settings|sizes|blocks",
     where the settings only come once. */
  private static final int RATE = 48000;
  private MediaCodec aac;
  private long fed;
  private String settings = "";
  private StringBuilder sizes;
  private java.io.ByteArrayOutputStream blocks;

  private void stopSound() { if (aac != null) { try { aac.release(); } catch (RuntimeException e) { Log.w(TAG, "sound", e); } aac = null; } }

  @JavascriptInterface public synchronized boolean soundStart(int bitrate) {
    stopSound();
    try {
      MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2);
      f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
      f.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
      f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
      aac = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
      aac.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
      aac.start();
      fed = 0; settings = "";
      return true;
    } catch (IOException | RuntimeException e) { Log.w(TAG, "sound", e); stopSound(); return false; }
  }

  @JavascriptInterface public synchronized String soundAdd(String base64) { return pump(Base64.decode(base64, Base64.DEFAULT), false); }
  @JavascriptInterface public synchronized String soundEnd() { String s = pump(new byte[0], true); stopSound(); return s; }

  private String pump(byte[] in, boolean end) {
    if (aac == null) return "";
    sizes = new StringBuilder(); blocks = new java.io.ByteArrayOutputStream();
    boolean first = settings.isEmpty(), sentEnd = false, over = false;
    int at = 0;
    long quiet = System.nanoTime();
    try {
      MediaCodec.BufferInfo b = new MediaCodec.BufferInfo();
      while (end ? !over : at < in.length) {
        boolean moved = false;
        if (at < in.length || end && !sentEnd) {
          int i = aac.dequeueInputBuffer(2000);
          if (i >= 0) {
            ByteBuffer to = aac.getInputBuffer(i);
            to.clear();
            int n = Math.min(in.length - at, to.remaining() & ~3); // whole samples only
            to.put(in, at, n);
            long when = fed / 4 * 1000000L / RATE;
            at += n; fed += n;
            boolean last = end && at >= in.length;
            aac.queueInputBuffer(i, 0, n, when, last ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
            if (last) sentEnd = true;
            moved = true;
          }
        }
        for (int o; (o = aac.dequeueOutputBuffer(b, end ? 2000 : 0)) != MediaCodec.INFO_TRY_AGAIN_LATER; ) {
          moved = true;
          if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            ByteBuffer k = aac.getOutputFormat().getByteBuffer("csd-0");
            if (k != null) { byte[] x = new byte[k.remaining()]; k.duplicate().get(x); settings = Base64.encodeToString(x, Base64.NO_WRAP); }
          } else if (o >= 0) {
            byte[] x = new byte[b.size];
            ByteBuffer from = aac.getOutputBuffer(o);
            from.position(b.offset); from.get(x);
            aac.releaseOutputBuffer(o, false);
            if ((b.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) { if (settings.isEmpty()) settings = Base64.encodeToString(x, Base64.NO_WRAP); }
            else if (x.length > 0) { if (sizes.length() > 0) sizes.append(','); sizes.append(x.length); blocks.write(x, 0, x.length); }
            if ((b.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) { over = true; break; }
          }
        }
        if (moved) quiet = System.nanoTime(); else if (System.nanoTime() - quiet > 5_000_000_000L) throw new IllegalStateException("the encoder stopped answering");
      }
    } catch (RuntimeException e) { Log.w(TAG, "sound", e); stopSound(); return ""; }
    return (first ? settings : "") + "|" + sizes + "|" + Base64.encodeToString(blocks.toByteArray(), Base64.NO_WRAP);
  }
}
