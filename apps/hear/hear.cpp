// The part between Scrublane and whisper.cpp (MIT license, https://github.com/ggml-org/whisper.cpp):
// a speech model and 16 kHz sound go in; words come out, with the moment they are said and how sure the model is.
#include "whisper.h"
#include "aneforge/whisper-aneforge.h"
#include <string>
#include <cstdio>
#include <emscripten.h>

static whisper_context *C = nullptr;
static std::string out;

EM_JS(void, step, (int percent), { if (Module.onStep) Module.onStep(percent); });
EM_JS(size_t, take, (void *to, size_t n), { // the next bytes of the model, straight from the file
  const part = Module.model.subarray(Module.at, Module.at + n); HEAPU8.set(part, to); Module.at += part.length; return part.length; });

static void quiet(ggml_log_level, const char *text, void *) { if (EM_ASM_INT({ return Module.loud ? 1 : 0; })) fputs(text, stderr); }

static bool whole(const std::string &s) { // a letter outside English can be split over two pieces
  for (size_t i = 0; i < s.size();) {
    unsigned char c = s[i];
    size_t n = c < 0x80 ? 1 : c >> 5 == 6 ? 2 : c >> 4 == 14 ? 3 : c >> 3 == 30 ? 4 : 0;
    if (!n) { i++; continue; }
    if (i + n > s.size()) return false;
    i += n;
  }
  return true;
}
static void quote(const std::string &s) {
  for (unsigned char c : s) { if (c == '"' || c == '\\') { out += '\\'; out += c; } else if (c < 32) out += ' '; else out += c; }
}

extern "C" {
EMSCRIPTEN_KEEPALIVE int hear_open() {
  whisper_log_set(quiet, nullptr);
  auto p = whisper_context_default_params();
  p.use_gpu = false;
  whisper_model_loader l{};
  l.read = [](void *, void *to, size_t n) { return take(to, n); };
  l.eof = [](void *) { return (bool) EM_ASM_INT({ return Module.at >= Module.model.length; }); };
  l.close = [](void *) {};
  C = whisper_init_with_params(&l, p);
  return C != nullptr;
}

// [language, [[start, end, text, certainty], ...] for every sentence]
EMSCRIPTEN_KEEPALIVE const char *hear_run(const float *x, int n, int threads, const char *lang) {
  auto p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
  p.n_threads = threads; p.language = lang; p.token_timestamps = true; p.no_context = true; p.suppress_nst = true; p.greedy.best_of = 1;
  p.print_progress = p.print_realtime = p.print_timestamps = p.print_special = false;
  p.progress_callback = [](whisper_context *, whisper_state *, int k, void *) { step(k); };
  if (!C || whisper_full(C, p, x, n)) return "";
  out = "[\""; out += whisper_lang_str(whisper_full_lang_id(C)); out += "\"";
  char b[96];
  for (int i = 0; i < whisper_full_n_segments(C); i++) {
    std::string t; long long from = 0; float sure = 1; bool first = true;
    out += ",[";
    for (int k = 0; k < whisper_full_n_tokens(C, i); k++) {
      auto d = whisper_full_get_token_data(C, i, k);
      if (d.id >= whisper_token_eot(C)) continue;
      if (t.empty()) { from = d.t0; sure = 1; }
      t += whisper_full_get_token_text(C, i, k); if (d.p < sure) sure = d.p;
      if (!whole(t)) continue;
      snprintf(b, sizeof b, "%s[%.2f,%.2f,\"", first ? "" : ",", from / 100., d.t1 / 100.); out += b; quote(t);
      snprintf(b, sizeof b, "\",%.3f]", sure); out += b; t.clear(); first = false;
    }
    out += "]";
  }
  out += "]";
  return out.c_str();
}

// Apple's neural engine: whisper.cpp asks for these, a browser never uses them
whisper_aneforge_context *whisper_aneforge_init(const char *) { return nullptr; }
void whisper_aneforge_encode(whisper_aneforge_context *, int64_t, int64_t, const float *, float *) {}
void whisper_aneforge_free(whisper_aneforge_context *) {}
}
