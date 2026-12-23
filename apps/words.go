package main

import (
	"context"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"time"
)

// Captions that write themselves: the page sends the sound of the edit, and a small helper next to this program
// has the Mac recognize the words. The sound is in a temporary file only while that runs.

const longest = 400 << 20 // about three and a half hours of 16 kHz sound

var language = regexp.MustCompile(`^[a-z]{2,3}-[A-Z]{2}$`)

// helper finds the program that listens. Windows has none, and on a Mac before macOS 26 it doesn't start.
var helper = func() string {
	me, err := os.Executable()
	if err != nil {
		return ""
	}
	p := filepath.Join(filepath.Dir(me), "words")
	if _, err := os.Stat(p); err != nil {
		return ""
	}
	return p
}

func (a *app) words(w http.ResponseWriter, r *http.Request) {
	// only Scrublane's own page may ask, never another website
	if r.Header.Get("Sec-Fetch-Site") != "same-origin" || (r.Method == http.MethodPost && r.Header.Get("Origin") != "http://"+host) {
		http.Error(w, "Not allowed", http.StatusForbidden)
		return
	}
	p := helper()
	if p == "" {
		http.NotFound(w, r)
		return
	}
	limit, args := 15*time.Second, []string{}
	if r.Method == http.MethodPost {
		lang := r.URL.Query().Get("lang")
		if !language.MatchString(lang) {
			http.Error(w, "Which language?", http.StatusBadRequest)
			return
		}
		if !a.hearing.TryLock() {
			http.Error(w, "Already listening", http.StatusTooManyRequests)
			return
		}
		defer a.hearing.Unlock()
		f, err := os.CreateTemp("", "scrublane-*.wav") // only this person can read it
		if err != nil {
			http.Error(w, "No room", http.StatusInternalServerError)
			return
		}
		defer os.Remove(f.Name())
		_, err = io.Copy(f, http.MaxBytesReader(w, r.Body, longest))
		if e := f.Close(); err != nil || e != nil {
			http.Error(w, "Too long", http.StatusRequestEntityTooLarge)
			return
		}
		limit, args = 30*time.Minute, []string{f.Name(), lang}
	}
	ctx, stop := context.WithTimeout(r.Context(), limit) // closing the window or pressing Cancel stops the helper
	defer stop()
	out, err := exec.CommandContext(ctx, p, args...).Output()
	if err != nil {
		http.Error(w, "Could not listen", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(out)
}
