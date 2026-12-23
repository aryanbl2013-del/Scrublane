package app.scrublane.editor;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/** Lets the app that was picked in the share window read the one file it was given, and nothing else. */
public class Shared extends ContentProvider {
  static final String HOST = "app.scrublane.editor.shared";

  static File folder(android.content.Context c) { return new File(c.getCacheDir(), "shared"); }

  static String typeOf(String name) {
    int dot = name.lastIndexOf('.');
    String t = dot < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase(java.util.Locale.ROOT));
    return t == null ? "application/octet-stream" : t;
  }

  private File file(Uri uri) throws FileNotFoundException {
    File f = new File(folder(getContext()), uri.getPath() == null ? "" : uri.getPath());
    try { // never outside the shared folder
      if (!f.getCanonicalPath().startsWith(folder(getContext()).getCanonicalPath() + File.separator) || !f.isFile()) throw new FileNotFoundException();
    } catch (FileNotFoundException e) { throw e; } catch (IOException e) { throw new FileNotFoundException(); }
    return f;
  }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri uri) { return typeOf(String.valueOf(uri.getLastPathSegment())); }
  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY); }

  @Override public Cursor query(Uri uri, String[] want, String s, String[] a, String o) {
    File f;
    try { f = file(uri); } catch (FileNotFoundException e) { return null; }
    MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
    c.addRow(new Object[] {f.getName(), f.length()});
    return c;
  }

  @Override public Uri insert(Uri uri, ContentValues v) { return null; }
  @Override public int delete(Uri uri, String s, String[] a) { return 0; }
  @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
