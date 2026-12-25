package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"
)

func ask(a *app, method, path string, set func(*http.Request)) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://"+host+path, nil)
	if set != nil {
		set(r)
	}
	w := httptest.NewRecorder()
	a.ServeHTTP(w, r)
	return w
}

func TestPages(t *testing.T) {
	for _, p := range []string{"index.html", "home.html", "projects.html"} {
		want, err := os.ReadFile("web/" + p)
		if err != nil {
			t.Fatal(err)
		}
		w := ask(&app{}, "GET", "/"+p, nil)
		if got := w.Body.String(); w.Code != 200 || strings.Count(got, hold) != 1 || strings.Replace(got, hold, "", 1) != string(want) {
			t.Errorf("%s: %d, not the page plus one line", p, w.Code)
		}
	}
	if w := ask(&app{}, "GET", "/", nil); w.Header().Get("Location") != "/home.html" {
		t.Error("start page", w.Code)
	}
	for _, p := range []string{"/nope", "/../main.go", "/web", "/main.go", "/sub/index.html"} {
		if w := ask(&app{}, "GET", p, nil); w.Code != 404 {
			t.Error(p, w.Code)
		}
	}
}

// every script the editor asks for is inside the app
func TestScripts(t *testing.T) {
	page, err := os.ReadFile("web/index.html")
	if err != nil {
		t.Fatal(err)
	}
	found := regexp.MustCompile(`<script src="(js/[a-z]+\.js)">`).FindAllStringSubmatch(string(page), -1)
	if len(found) == 0 {
		t.Fatal("the editor names no scripts")
	}
	for _, f := range found {
		w := ask(&app{}, "GET", "/"+f[1], nil)
		if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/javascript") {
			t.Error(f[1], w.Code, w.Header().Get("Content-Type"))
		}
	}
}

func TestEngine(t *testing.T) {
	want, err := os.ReadFile("web/hear.js")
	if err != nil {
		t.Fatal(err)
	}
	w := ask(&app{}, "GET", "/hear.js", nil)
	if w.Code != 200 || w.Body.String() != string(want) || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/javascript") {
		t.Error("hear.js", w.Code, w.Header().Get("Content-Type"))
	}
	if w.Header().Get("Cross-Origin-Embedder-Policy") != "require-corp" || !strings.Contains(w.Header().Get("Content-Security-Policy"), "'wasm-unsafe-eval'") {
		t.Error("the engine can't start under these rules")
	}
}

func TestStrangers(t *testing.T) {
	if w := ask(&app{}, "GET", "/index.html", func(r *http.Request) { r.Host = "evil.example" }); w.Code != 403 {
		t.Error("other host", w.Code)
	}
	if w := ask(&app{}, "POST", "/index.html", nil); w.Code != 403 {
		t.Error("post", w.Code)
	}
	if w := ask(&app{}, "GET", "/here", func(r *http.Request) { r.Header.Set("Sec-Fetch-Site", "cross-site") }); w.Code != 403 {
		t.Error("other site", w.Code)
	}
}

func TestStaysWhileOpen(t *testing.T) {
	a := &app{}
	if !a.finished() {
		t.Fatal("nothing open, no wait: should be finished")
	}
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { r.Host = host; a.ServeHTTP(w, r) }))
	defer s.Close()
	a.wait(time.Minute) // as at the start, before the window is there
	r, err := http.Get(s.URL + "/here")
	if err != nil {
		t.Fatal(err)
	}
	io.ReadFull(r.Body, make([]byte, 8))
	if a.finished() {
		t.Error("finished while a window is open")
	}
	r.Body.Close()
	time.Sleep(200 * time.Millisecond)
	a.mu.Lock()
	open, left := a.open, time.Until(a.quit)
	a.mu.Unlock()
	if open != 0 || left < 7*time.Second || left > 8*time.Second {
		t.Errorf("after closing: open %d, stops in %v", open, left)
	}
}

func TestWords(t *testing.T) {
	old := helper
	defer func() { helper = old }()
	ours := func(r *http.Request) {
		r.Header.Set("Sec-Fetch-Site", "same-origin")
		r.Header.Set("Origin", "http://"+host)
	}
	helper = func() string { return "" }
	if w := ask(&app{}, "GET", "/words", ours); w.Code != 404 {
		t.Error("no helper", w.Code)
	}
	dir := t.TempDir()
	t.Setenv("TMPDIR", dir)
	p := filepath.Join(t.TempDir(), "words")
	os.WriteFile(p, []byte("#!/bin/sh\nif [ $# = 0 ]; then printf '{\"langs\":[\"en-US\"]}'; elif [ \"$2\" = xx-XX ]; then exit 1; else printf '%s %s' \"$(cat \"$1\")\" \"$2\"; fi\n"), 0o755)
	helper = func() string { return p }
	if w := ask(&app{}, "GET", "/words", ours); w.Code != 200 || w.Body.String() != `{"langs":["en-US"]}` {
		t.Error("languages", w.Code, w.Body)
	}
	send := func(a *app, path string, set func(*http.Request)) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "http://"+host+path, strings.NewReader("sound"))
		set(r)
		w := httptest.NewRecorder()
		a.ServeHTTP(w, r)
		return w
	}
	if w := send(&app{}, "/words?lang=en-US", ours); w.Code != 200 || w.Body.String() != "sound en-US" {
		t.Error("words", w.Code, w.Body)
	}
	for path, code := range map[string]int{"/words": 400, "/words?lang=../x": 400, "/words?lang=-h": 400, "/words?lang=xx-XX": 404} {
		if w := send(&app{}, path, ours); w.Code != code {
			t.Error(path, w.Code)
		}
	}
	for name, set := range map[string]func(*http.Request){
		"another site": func(r *http.Request) {
			r.Header.Set("Sec-Fetch-Site", "cross-site")
			r.Header.Set("Origin", "https://evil.example")
		},
		"another port": func(r *http.Request) {
			r.Header.Set("Sec-Fetch-Site", "same-site")
			r.Header.Set("Origin", "http://127.0.0.1:1")
		},
		"no headers": func(r *http.Request) {},
		"other host": func(r *http.Request) { ours(r); r.Host = "evil.example" },
	} {
		if w := send(&app{}, "/words?lang=en-US", set); w.Code != 403 {
			t.Error(name, w.Code)
		}
	}
	busy := &app{}
	busy.hearing.Lock()
	if w := send(busy, "/words?lang=en-US", ours); w.Code != 429 {
		t.Error("busy", w.Code)
	}
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Error("sound left behind", left)
	}
}
