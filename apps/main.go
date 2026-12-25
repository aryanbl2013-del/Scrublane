// Scrublane as an app: hands the bundled pages to a window of their own on this computer. Nothing leaves it.
package main

import (
	"bytes"
	"embed"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed web/*.html web/hear.js web/js/*.js
var web embed.FS

// The browser files projects under this address, so it must never change.
const host = "127.0.0.1:47615"

// One page at a time keeps a line open to /here. When no page does, every window is closed.
const hold = `<script>navigator.locks.request('chop-window',()=>new Promise(()=>{window.chopLine=new EventSource('/here')}))</script>`

// The browser itself refuses to load anything from, or send anything to, any other address.
const policy = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' data: blob:; style-src 'self' 'unsafe-inline'; " +
	"object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

type app struct {
	mu   sync.Mutex
	open int
	quit time.Time // when to stop if no window is open

	hearing sync.Mutex // one recognition at a time
}

func (a *app) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-cache")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Content-Security-Policy", policy)
	h.Set("Cross-Origin-Opener-Policy", "same-origin") // these two let the speech engine use several cores
	h.Set("Cross-Origin-Embedder-Policy", "require-corp")
	if r.Host != host || (r.Method != http.MethodGet && r.Method != http.MethodHead && !(r.Method == http.MethodPost && r.URL.Path == "/words")) {
		http.Error(w, "Not allowed", http.StatusForbidden)
		return
	}
	switch r.URL.Path {
	case "/":
		http.Redirect(w, r, "/home.html", http.StatusFound)
	case "/chop": // a second start asks whether Scrublane is already running
		a.wait(20 * time.Second)
		io.WriteString(w, "chop")
	case "/words":
		a.words(w, r)
	case "/here":
		if s := r.Header.Get("Sec-Fetch-Site"); s != "" && s != "same-origin" {
			http.Error(w, "Not allowed", http.StatusForbidden)
			return
		}
		a.count(1)
		defer func() { a.wait(8 * time.Second); a.count(-1) }()
		h.Set("Content-Type", "text/event-stream")
		io.WriteString(w, ": open\n\n")
		http.NewResponseController(w).Flush()
		<-r.Context().Done()
	default:
		b, err := web.ReadFile("web" + r.URL.Path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		if strings.HasSuffix(r.URL.Path, ".js") {
			h.Set("Content-Type", "text/javascript; charset=utf-8")
			w.Write(b)
			return
		}
		h.Set("Content-Type", "text/html; charset=utf-8")
		w.Write(bytes.Replace(b, []byte("</body>"), []byte(hold+"</body>"), 1))
	}
}

func (a *app) count(n int) {
	a.mu.Lock()
	a.open += n
	if n > 0 {
		a.quit = time.Time{} // the window is here, so stop waiting for it
	}
	a.mu.Unlock()
}

func (a *app) wait(d time.Duration) {
	a.mu.Lock()
	if t := time.Now().Add(d); t.After(a.quit) {
		a.quit = t
	}
	a.mu.Unlock()
}

func (a *app) finished() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.open == 0 && time.Now().After(a.quit)
}

func running() bool {
	c := http.Client{Timeout: 2 * time.Second}
	r, err := c.Get("http://" + host + "/chop")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 8))
	return string(b) == "chop"
}

func dataDir() (string, error) {
	if d := os.Getenv("CHOP_DATA"); d != "" { // tests keep away from real projects
		return d, nil
	}
	return appData()
}

// openWindow shows Scrublane in Chrome or Edge, apart from the person's normal browser.
func openWindow(dir string) error {
	for _, path := range browsers() {
		if _, err := os.Stat(path); err != nil {
			continue
		}
		args := []string{"--app=http://" + host + "/", "--user-data-dir=" + filepath.Join(dir, "window"), "--window-size=1440,900",
			"--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-sync"}
		if t := os.Getenv("CHOP_TEST_PORT"); t != "" {
			args = append(args, "--remote-debugging-port="+t)
			if os.Getenv("CHOP_TEST_SHOW") == "" {
				args = append(args, "--headless=new")
			}
		}
		if launch(path, args) == nil {
			return nil
		}
	}
	return errors.New("Scrublane needs Google Chrome or Microsoft Edge, and neither was found on this computer.")
}

func run() error {
	dir, err := dataDir()
	if err == nil {
		err = os.MkdirAll(dir, 0o700)
	}
	if err != nil {
		return errors.New("Scrublane couldn't open its folder.")
	}
	if running() {
		return openWindow(dir)
	}
	if left, err := detach(); left || err != nil {
		return err
	}
	l, err := net.Listen("tcp", host)
	if err != nil {
		if running() { // two starts at the same moment
			return openWindow(dir)
		}
		return errors.New("Another program is using the address Scrublane needs (" + host + "). Close it and open Scrublane again.")
	}
	a := &app{}
	a.wait(time.Minute)
	go http.Serve(l, a)
	if err := openWindow(dir); err != nil {
		return err
	}
	for !a.finished() {
		time.Sleep(500 * time.Millisecond)
	}
	closeBrowser(filepath.Join(dir, "window"))
	return nil
}

func main() {
	if err := run(); err != nil {
		complain(err.Error())
		os.Exit(1)
	}
}
