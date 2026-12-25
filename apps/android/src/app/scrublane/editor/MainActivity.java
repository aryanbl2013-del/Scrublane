package app.scrublane.editor;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

/** Shows the four Scrublane pages, which are inside the app. The app has no internet permission, so it can't load or send anything. */
public class MainActivity extends Activity {
  private static final String TAG = "Scrublane", HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/"; // an address Google keeps free for pages inside apps
  private static final String POLICY = "@POLICY@"; // the same rules as on the computer, filled in by build.sh
  private static final Map<String, String> RULES = new HashMap<>();
  static { RULES.put("Content-Security-Policy", POLICY); RULES.put("X-Content-Type-Options", "nosniff"); RULES.put("Referrer-Policy", "no-referrer"); RULES.put("Cache-Control", "no-cache");
    RULES.put("Cross-Origin-Opener-Policy", "same-origin"); RULES.put("Cross-Origin-Embedder-Policy", "require-corp"); }
  private static final String MODEL = "https://huggingface.co/ggerganov/whisper.cpp/"; // where the optional speech model is, for the phone's own browser
  private static final String FEEDBACK = "https://github.com/aryanbl2013-del/Scrublane/issues/new", NEWEST = "https://github.com/aryanbl2013-del/Scrublane/releases/latest";
  private static final int PICK = 1, MIC = 2;
  private static final int CREAM = Color.rgb(0xF4, 0xED, 0xE0), NAVY = Color.rgb(0x14, 0x21, 0x3D);
  private FrameLayout root;
  private WebView web;
  private Bridge bridge;
  private ValueCallback<Uri[]> picking;
  private PermissionRequest asking;
  private View big;
  private WebChromeClient.CustomViewCallback bigDone;
  volatile boolean busy; // a video is being made

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    root = new FrameLayout(this);
    root.setBackgroundColor(NAVY);
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 30) { // the pages stay clear of the bars, the camera hole and the keyboard
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((v, in) -> {
        Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        if (big != null) i = Insets.NONE;
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    clear(Shared.folder(this)); // what was shared last time has long been read
    build();
    web.loadUrl(HOME + "home.html");
  }

  private void build() {
    web = new WebView(this);
    web.setBackgroundColor(NAVY);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); // while exporting, videos are read without a tap
    s.setAllowFileAccess(false);
    s.setGeolocationEnabled(false);
    s.setTextZoom(Math.round(100 * Math.min(1.15f, getResources().getConfiguration().fontScale)));
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    bridge = new Bridge(this);
    web.addJavascriptInterface(bridge, "ScrublanePhone");
    web.setWebViewClient(new Pages());
    web.setWebChromeClient(new Asks());
    root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
  }

  private class Pages extends WebViewClient {
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
      Uri u = q.getUrl();
      if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme())) return null; // pieces that are written inside the page itself, such as the voice recorder's
      String page = u.getPath() == null ? "" : u.getPath().substring(Math.min(1, u.getPath().length()));
      if (HOST.equals(u.getHost()) && page.matches("(index|home|projects|about)\\.html|hear\\.js|js/[a-z]+\\.js")) try {
        return new WebResourceResponse(page.endsWith(".js") ? "text/javascript" : "text/html", "utf-8", 200, "OK", RULES, getAssets().open(page));
      } catch (IOException e) { Log.w(TAG, page, e); }
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", RULES, new ByteArrayInputStream(new byte[0]));
    }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { // the app never leaves its own pages; the few links to elsewhere open in the browser
      if (HOST.equals(q.getUrl().getHost())) return false;
      String to = q.getUrl().toString();
      if (q.hasGesture() && (to.startsWith(MODEL) || to.equals(FEEDBACK) || to.equals(NEWEST))) try { startActivity(new Intent(Intent.ACTION_VIEW, q.getUrl()).addCategory(Intent.CATEGORY_BROWSABLE)); }
      catch (RuntimeException e) { Log.w(TAG, "no browser", e); }
      return true;
    }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // out of memory: start the page again; the project was saved along the way
      String was = v.getUrl();
      if (picking != null) { picking.onReceiveValue(null); picking = null; }
      asking = null; big = null; bigDone = null; busy = false;
      bridge.awake(false); bridge.close();
      root.removeAllViews(); v.destroy();
      build();
      web.loadUrl(was != null && was.startsWith(HOME) ? was : HOME + "projects.html");
      return true;
    }
  }

  /* the page says if it is dark, so the bars of the phone match it */
  void bars(boolean dark) {
    if (root == null || web == null) return;
    root.setBackgroundColor(dark ? NAVY : CREAM);
    web.setBackgroundColor(dark ? NAVY : CREAM);
    if (Build.VERSION.SDK_INT >= 30) {
      int both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
      WindowInsetsController c = getWindow().getInsetsController();
      if (c != null) c.setSystemBarsAppearance(dark ? 0 : both, both);
    } else getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  }

  private class Asks extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> to, FileChooserParams p) {
      if (picking != null) picking.onReceiveValue(null);
      picking = to;
      List<String> types = new ArrayList<>();
      boolean any;
      for (String a : p.getAcceptTypes()) for (String t : a.split(",")) { t = t.trim(); if (t.contains("/")) types.add(t); }
      any = types.isEmpty(); // endings such as .srt mean nothing to Android, so then every file can be picked
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(any ? "*/*" : types.size() == 1 ? types.get(0) : "*/*");
      if (types.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
      i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
      try { startActivityForResult(i, PICK); return true; }
      catch (RuntimeException e) { Log.w(TAG, "pick", e); picking = null; to.onReceiveValue(null); return true; }
    }
    @Override public void onPermissionRequest(PermissionRequest q) {
      boolean mic = false;
      for (String r : q.getResources()) mic |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r);
      if (!mic || !HOST.equals(q.getOrigin().getHost())) { q.deny(); return; }
      if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { q.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE}); return; }
      asking = q;
      requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, MIC);
    }
    @Override public void onPermissionRequestCanceled(PermissionRequest q) { if (asking == q) asking = null; }
    @Override public void onShowCustomView(View v, CustomViewCallback done) { // a video over the whole screen
      if (big != null) { done.onCustomViewHidden(); return; }
      big = v; bigDone = done;
      root.addView(v, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
      root.setBackgroundColor(Color.BLACK);
      if (Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) getWindow().getInsetsController().hide(WindowInsets.Type.systemBars());
      root.requestApplyInsets();
    }
    @Override public void onHideCustomView() {
      if (big == null) return;
      root.removeView(big); big = null;
      if (bigDone != null) bigDone.onCustomViewHidden();
      bigDone = null;
      if (Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) getWindow().getInsetsController().show(WindowInsets.Type.systemBars());
      bars(false);
      root.requestApplyInsets();
    }
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code != PICK || picking == null) return;
    List<Uri> got = new ArrayList<>();
    if (result == RESULT_OK && data != null) {
      ClipData many = data.getClipData();
      if (many != null) for (int i = 0; i < many.getItemCount(); i++) { Uri u = many.getItemAt(i).getUri(); if (u != null) got.add(u); }
      else if (data.getData() != null) got.add(data.getData());
      got.removeIf(u -> !"content".equals(u.getScheme()) || Shared.HOST.equals(u.getAuthority())); // only what another app hands over, never a path into this one
    }
    picking.onReceiveValue(got.isEmpty() ? null : got.toArray(new Uri[0]));
    picking = null;
  }

  @Override public void onRequestPermissionsResult(int code, String[] names, int[] said) {
    super.onRequestPermissionsResult(code, names, said);
    if (code != MIC || asking == null) return;
    if (said.length > 0 && said[0] == PackageManager.PERMISSION_GRANTED) asking.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else asking.deny();
    asking = null;
  }

  void say(String text) { web.evaluateJavascript("window.phoneSaid&&phoneSaid(" + JSONObject.quote(text) + ")", null); }

  private void back() {
    if (big != null) { web.getWebChromeClient().onHideCustomView(); return; }
    web.evaluateJavascript("window.phoneBack?phoneBack():null", did -> {
      if ("true".equals(did)) return;
      String at = web.getUrl();
      if (at != null && at.startsWith(HOME + "about.html") && web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    });
  }
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { back(); } // before Android 13

  @Override protected void onPause() { super.onPause(); if (!busy) web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { bridge.close(); root.removeAllViews(); web.destroy(); super.onDestroy(); }

  static void clear(File f) {
    File[] in = f.listFiles();
    if (in != null) for (File x : in) clear(x);
    if (f.exists() && !f.delete()) Log.w(TAG, "could not remove " + f.getName());
  }
}
