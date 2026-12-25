window.CRTPlayer = window.CRTPlayer || {};

CRTPlayer.AudioEngine = function AudioEngine(canvasEl, callbacks) {
  const cb = callbacks || {};
  this.cb = cb;
  this.canvas = canvasEl;
  this.ctx2d = canvasEl ? canvasEl.getContext("2d") : null;

  // Web Audio untuk Demo Synth, File Lokal, & FFT asli
  this.audioCtx = null;
  this.masterGain = null;
  this.analyser = null;
  this.freqData = null;

  // HTML5 Audio untuk file lokal
  this.localAudio = new Audio();
  this.localAudio.preload = "auto";
  this.localSourceNode = null;
  this.localObjectUrl = null;
  this._bindLocalEvents();

  // YouTube IFrame Player
  this.ytPlayer = null;
  this.ytReady = false;
  this.ytApiPromise = null;
  this.ytPendingVideoId = null;
  this.ytPendingAutoPlay = false;
  this.ytPlaying = false;
  this.ytDuration = 0;

  this.mode = "demo"; // 'demo' | 'local' | 'youtube'
  this.volume = CRTPlayer.CONFIG.defaults.volume;
  this.demoTrack = CRTPlayer.CONFIG.demoTrack;

  this.demoPlaying = false;
  this.demoOffsetSec = 0;
  this.demoStartMs = 0;
  this.playedNotes = new Set();

  this.rafId = null;
  this._startLoop();
};

CRTPlayer.AudioEngine.prototype._bindLocalEvents = function () {
  this.localAudio.addEventListener("ended", () => {
    if (this.mode === "local" && typeof this.cb.onEnded === "function") {
      this.cb.onEnded();
    }
  });
  this.localAudio.addEventListener("error", () => {
    if (this.mode === "local" && typeof this.cb.onError === "function") {
      this.cb.onError("File audio lokal tidak dapat diputar atau format tidak didukung browser.");
    }
  });
};

CRTPlayer.AudioEngine.prototype._ensureAudioContext = function () {
  if (!this.audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = this.volume;

    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.78;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);
  }
  if (this.audioCtx.state === "suspended") {
    this.audioCtx.resume().catch(() => {});
  }
};

CRTPlayer.AudioEngine.prototype._ensureYouTubeAPI = function () {
  if (this.ytReady && this.ytPlayer) {
    return Promise.resolve(this.ytPlayer);
  }
  if (this.ytApiPromise) {
    return this.ytApiPromise;
  }

  this.ytApiPromise = new Promise((resolve, reject) => {
    const mountPlayer = () => {
      try {
        const playerVars = {
          autoplay: 0,
          controls: 1,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0
        };
        if (window.location.protocol === "http:" || window.location.protocol === "https:") {
          playerVars.origin = window.location.origin;
        }

        this.ytPlayer = new window.YT.Player("yt-player-frame", {
          width: "220",
          height: "140",
          playerVars,
          events: {
            onReady: () => {
              this.ytReady = true;
              try {
                this.ytPlayer.setVolume(Math.round(this.volume * 100));
              } catch (_) {}
              if (this.ytPendingVideoId) {
                const vid = this.ytPendingVideoId;
                const auto = this.ytPendingAutoPlay;
                this.ytPendingVideoId = null;
                this.ytPendingAutoPlay = false;
                try {
                  if (auto) {
                    this.ytPlayer.loadVideoById(vid);
                  } else {
                    this.ytPlayer.cueVideoById(vid);
                  }
                } catch (_) {}
              }
              resolve(this.ytPlayer);
            },
            onStateChange: (ev) => {
              const YTState = window.YT && window.YT.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                this.ytPlaying = true;
                try {
                  const d = Number(this.ytPlayer.getDuration()) || 0;
                  if (d > 0) this.ytDuration = d;
                } catch (_) {}
              } else if (ev.data === YTState.PAUSED || ev.data === YTState.CUED) {
                this.ytPlaying = false;
              } else if (ev.data === YTState.ENDED) {
                this.ytPlaying = false;
                if (typeof this.cb.onEnded === "function") {
                  this.cb.onEnded();
                }
              }
            },
            onError: (ev) => {
              this.ytPlaying = false;
              const code = ev && ev.data;
              let msg = "Video YouTube gagal diputar (kode " + code + ").";
              if (code === 101 || code === 150) {
                msg = "Video ini diblokir pemiliknya untuk diputar di luar YouTube. Pilih hasil lain.";
              } else if (code === 153) {
                msg = "YouTube menolak embed tanpa HTTP server (Error 153). Jalankan via localhost atau pakai Mode Lokal [L].";
              } else if (code === 100) {
                msg = "Video YouTube tidak ditemukan atau sudah dihapus.";
              } else if (code === 2) {
                msg = "ID video YouTube tidak valid.";
              } else if (code === 5) {
                msg = "Error HTML5 player YouTube. Coba pilih video lain.";
              }
              if (typeof this.cb.onError === "function") {
                this.cb.onError(msg);
              }
            }
          }
        });
      } catch (err) {
        this.ytApiPromise = null;
        reject(err);
      }
    };

    if (window.YT && window.YT.Player) {
      mountPlayer();
      return;
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      mountPlayer();
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.onerror = () => {
        this.ytApiPromise = null;
        reject(new Error("Gagal memuat YouTube IFrame API (cek koneksi internet)."));
      };
      document.head.appendChild(tag);
    }
  });

  return this.ytApiPromise;
};

CRTPlayer.AudioEngine.prototype.stopAll = function () {
  this.demoPlaying = false;
  this.ytPlaying = false;
  this.localAudio.pause();
  if (this.ytReady && this.ytPlayer && typeof this.ytPlayer.pauseVideo === "function") {
    try {
      this.ytPlayer.pauseVideo();
    } catch (_) {}
  }
};

CRTPlayer.AudioEngine.prototype.loadDemo = function (demoTrack) {
  this.stopAll();
  this.mode = "demo";
  this.demoTrack = demoTrack || CRTPlayer.CONFIG.demoTrack;
  this.demoOffsetSec = 0;
  this.playedNotes.clear();
};

CRTPlayer.AudioEngine.prototype.loadLocal = function (objectUrl) {
  this.stopAll();
  this.mode = "local";

  if (this.localObjectUrl && this.localObjectUrl !== objectUrl) {
    try {
      URL.revokeObjectURL(this.localObjectUrl);
    } catch (_) {}
  }
  this.localObjectUrl = objectUrl;

  this._ensureAudioContext();
  if (!this.localSourceNode) {
    this.localSourceNode = this.audioCtx.createMediaElementSource(this.localAudio);
    this.localSourceNode.connect(this.masterGain);
  }
  this.localAudio.volume = 1;
  this.masterGain.gain.value = this.volume;
  this.localAudio.src = objectUrl;
  this.localAudio.load();
};

CRTPlayer.AudioEngine.prototype.loadYoutube = function (videoId, autoPlay = true) {
  this.stopAll();
  this.mode = "youtube";
  this.ytDuration = 0;
  this.ytPlaying = false;

  if (window.location.protocol === "file:") {
    if (typeof this.cb.onError === "function") {
      this.cb.onError(
        "YouTube embed diblokir di mode file://. Jalankan via localhost (misal: python -m http.server) atau pakai Mode Lokal [L]."
      );
    }
    return Promise.resolve();
  }

  if (this.ytReady && this.ytPlayer) {
    try {
      if (autoPlay) {
        this.ytPlayer.loadVideoById(videoId);
      } else {
        this.ytPlayer.cueVideoById(videoId);
      }
    } catch (_) {}
    return Promise.resolve();
  }

  this.ytPendingVideoId = videoId;
  this.ytPendingAutoPlay = autoPlay;
  return this._ensureYouTubeAPI().catch((err) => {
    if (typeof this.cb.onError === "function") {
      this.cb.onError(err.message || "Gagal menyiapkan pemutar YouTube.");
    }
  });
};

CRTPlayer.AudioEngine.prototype.play = function () {
  if (this.mode === "demo") {
    this._ensureAudioContext();
    this.masterGain.gain.value = this.volume;
    this.demoPlaying = true;
    this.demoStartMs = performance.now();
    return Promise.resolve();
  }
  if (this.mode === "local") {
    this._ensureAudioContext();
    this.masterGain.gain.value = this.volume;
    return this.localAudio.play();
  }
  if (this.mode === "youtube" && this.ytReady && this.ytPlayer) {
    try {
      this.ytPlayer.playVideo();
    } catch (_) {}
    return Promise.resolve();
  }
  return Promise.resolve();
};

CRTPlayer.AudioEngine.prototype.pause = function () {
  if (this.mode === "demo") {
    if (this.demoPlaying) {
      this.demoOffsetSec = this.getCurrentTime();
      this.demoPlaying = false;
    }
    return;
  }
  if (this.mode === "local") {
    this.localAudio.pause();
    return;
  }
  if (this.mode === "youtube" && this.ytReady && this.ytPlayer) {
    try {
      this.ytPlayer.pauseVideo();
    } catch (_) {}
    this.ytPlaying = false;
  }
};

CRTPlayer.AudioEngine.prototype.toggle = function () {
  if (this.isPlaying()) {
    this.pause();
    return Promise.resolve(false);
  }
  return this.play().then(() => true);
};

CRTPlayer.AudioEngine.prototype.seek = function (seconds) {
  const dur = this.getDuration();
  const clamped = Math.max(0, Math.min(dur || seconds || 0, Number(seconds) || 0));

  if (this.mode === "demo") {
    this.demoOffsetSec = clamped;
    this.demoStartMs = performance.now();
    this.playedNotes.clear();
    this.demoTrack.notes.forEach((n, idx) => {
      if (n[0] < clamped) this.playedNotes.add(idx);
    });
    return;
  }
  if (this.mode === "local") {
    if (isFinite(this.localAudio.duration)) {
      this.localAudio.currentTime = clamped;
    }
    return;
  }
  if (this.mode === "youtube" && this.ytReady && this.ytPlayer) {
    try {
      this.ytPlayer.seekTo(clamped, true);
    } catch (_) {}
  }
};

CRTPlayer.AudioEngine.prototype.setVolume = function (val) {
  this.volume = Math.max(0, Math.min(1, Number(val)));
  if (this.masterGain) {
    this.masterGain.gain.value = this.volume;
  }
  if (this.ytReady && this.ytPlayer && typeof this.ytPlayer.setVolume === "function") {
    try {
      this.ytPlayer.setVolume(Math.round(this.volume * 100));
    } catch (_) {}
  }
};

CRTPlayer.AudioEngine.prototype.getCurrentTime = function () {
  if (this.mode === "demo") {
    if (!this.demoPlaying) return this.demoOffsetSec;
    return this.demoOffsetSec + (performance.now() - this.demoStartMs) / 1000;
  }
  if (this.mode === "local") {
    return this.localAudio.currentTime || 0;
  }
  if (this.mode === "youtube" && this.ytReady && this.ytPlayer && typeof this.ytPlayer.getCurrentTime === "function") {
    try {
      return Number(this.ytPlayer.getCurrentTime()) || 0;
    } catch (_) {
      return 0;
    }
  }
  return 0;
};

CRTPlayer.AudioEngine.prototype.getDuration = function () {
  if (this.mode === "demo") return this.demoTrack.duration;
  if (this.mode === "local") {
    const d = this.localAudio.duration;
    return isFinite(d) && d > 0 ? d : 0;
  }
  if (this.mode === "youtube" && this.ytReady && this.ytPlayer && typeof this.ytPlayer.getDuration === "function") {
    try {
      const d = Number(this.ytPlayer.getDuration()) || 0;
      if (d > 0) this.ytDuration = d;
    } catch (_) {}
    return this.ytDuration;
  }
  return 0;
};

CRTPlayer.AudioEngine.prototype.isPlaying = function () {
  if (this.mode === "demo") return this.demoPlaying;
  if (this.mode === "local") {
    return Boolean(this.localAudio && !this.localAudio.paused && !this.localAudio.ended);
  }
  if (this.mode === "youtube") {
    if (this.ytReady && this.ytPlayer && typeof this.ytPlayer.getPlayerState === "function" && window.YT) {
      try {
        return this.ytPlayer.getPlayerState() === window.YT.PlayerState.PLAYING;
      } catch (_) {}
    }
    return this.ytPlaying;
  }
  return false;
};

CRTPlayer.AudioEngine.prototype._scheduleDemoNotes = function (t) {
  if (!this.demoPlaying || !this.audioCtx) return;
  const notes = this.demoTrack.notes || [];

  for (let i = 0; i < notes.length; i++) {
    if (this.playedNotes.has(i)) continue;
    const [nt, freq, dur, wave] = notes[i];
    if (nt <= t) {
      this.playedNotes.add(i);
      if (t - nt < 0.25) {
        this._playTone(freq, dur, wave);
      }
    }
  }

  // Loop otomatis saat lagu demo habis
  if (t >= this.demoTrack.duration) {
    this.demoOffsetSec = 0;
    this.demoStartMs = performance.now();
    this.playedNotes.clear();
  }
};

CRTPlayer.AudioEngine.prototype._playTone = function (freq, dur, wave) {
  const now = this.audioCtx.currentTime;
  const osc = this.audioCtx.createOscillator();
  const gain = this.audioCtx.createGain();
  osc.type = wave || "square";
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.05, dur));

  osc.connect(gain);
  gain.connect(this.masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.03);
};

CRTPlayer.AudioEngine.prototype._drawVisualizer = function (t) {
  if (!this.canvas || !this.ctx2d) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = this.canvas.clientWidth;
  const h = this.canvas.clientHeight;
  if (w === 0 || h === 0) return;

  if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  const ctx = this.ctx2d;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const rootStyle = getComputedStyle(document.getElementById("crt-root"));
  const fg = rootStyle.getPropertyValue("--fg").trim() || "#4dff6b";
  const accent = rootStyle.getPropertyValue("--accent").trim() || "#dcffe3";
  const fgGlow = rootStyle.getPropertyValue("--fg-glow").trim() || "rgba(77,255,107,0.5)";

  const samples = 96;
  const playing = this.isPlaying();
  const useRealFFT =
    this.analyser && this.freqData && (this.mode === "demo" || this.mode === "local");

  if (useRealFFT) {
    this.analyser.getByteFrequencyData(this.freqData);
  }

  const pts = [];
  const baseLineY = h - 4;
  for (let i = 0; i < samples; i++) {
    const nx = i / (samples - 1);
    const x = nx * w;
    let norm = 0.08 + 0.03 * Math.sin(nx * 42 + t * 2.5);

    if (playing) {
      if (useRealFFT) {
        const bin = Math.floor(nx * (this.freqData.length * 0.78));
        const val = this.freqData[bin] / 255;
        const jitter = (Math.sin(i * 1.9 + t * 18) * 0.04) * (0.4 + val);
        norm = Math.max(0.06, Math.min(0.96, val * 0.92 + 0.08 + jitter));
      } else {
        // Bentuk spectrum analyzer khas (noise floor + puncak tengah tajam yang bergerak)
        const distCenter = Math.abs(nx - 0.5);
        const carrier = Math.exp(-Math.pow(distCenter / 0.032, 2)) * (0.72 + 0.22 * Math.sin(t * 6.5));
        const sidePeak = Math.exp(-Math.pow((nx - 0.78) / 0.02, 2)) * (0.28 + 0.14 * Math.sin(t * 9.2));
        const noise =
          0.16 +
          Math.abs(Math.sin(t * 14.3 + i * 2.7)) * 0.16 +
          Math.abs(Math.cos(t * 8.1 - i * 1.4)) * 0.1;
        norm = Math.max(0.08, Math.min(0.96, (noise + carrier + sidePeak) * (0.45 + this.volume * 0.65)));
      }
    } else {
      // Saat pause: noise floor sangat rendah dengan puncak kecil tenang
      const distCenter = Math.abs(nx - 0.5);
      norm = 0.1 + Math.exp(-Math.pow(distCenter / 0.03, 2)) * 0.36;
    }

    const y = baseLineY - norm * (h - 8);
    pts.push({ x, y });
  }

  // Isi area noise floor phosphor di bawah garis trace
  const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
  fillGrad.addColorStop(0, fgGlow);
  fillGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, baseLineY);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.lineTo(w, baseLineY);
  ctx.closePath();
  ctx.fillStyle = fillGrad;
  ctx.globalAlpha = 0.42;
  ctx.fill();

  // Garis phosphor utama (glow hijau)
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.strokeStyle = fg;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = fg;
  ctx.shadowBlur = 10;
  ctx.stroke();

  // Inti garis putih-hijau tipis agar tajam seperti tabung osiloskop asli
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.9;
  ctx.shadowBlur = 3;
  ctx.stroke();
  ctx.restore();
};

CRTPlayer.AudioEngine.prototype._startLoop = function () {
  const tick = () => {
    const t = this.getCurrentTime();
    if (this.mode === "demo") {
      this._scheduleDemoNotes(t);
    }
    this._drawVisualizer(t);
    if (typeof this.cb.onTick === "function") {
      this.cb.onTick(t, this.getDuration(), this.isPlaying());
    }
    this.rafId = requestAnimationFrame(tick);
  };
  this.rafId = requestAnimationFrame(tick);
};
