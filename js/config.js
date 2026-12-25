window.CRTPlayer = window.CRTPlayer || {};

CRTPlayer.CONFIG = {
  storageKey: "crt_lyric_player_prefs_v2",
  savedLyricsKey: "crt_lyric_player_saved_lyrics_v1",

  idleDelayOptionsMs: [3000, 5000, 8000, 0],
  idleDelayLabels: {
    3000: "3s",
    5000: "5s",
    8000: "8s",
    0: "OFF"
  },

  themes: ["nokia", "crt-grn", "amber", "mono"],
  themeLabels: {
    nokia: "NOKIA",
    "crt-grn": "CRT-GRN",
    amber: "AMBER",
    mono: "MONO"
  },

  anims: ["karaoke", "type", "glitch", "wave", "bounce", "slide"],
  fxModes: ["high", "low", "off"],

  defaults: {
    theme: "crt-grn",
    anim: "karaoke",
    fx: "high",
    volume: 0.75,
    idleDelayMs: 5000
  },

  apis: {
    lrclibBase: "https://lrclib.net/api",
    invidiousInstances: [
      "https://inv.nadeko.net",
      "https://invidious.nerdvpn.de",
      "https://yewtu.be",
      "https://invidious.privacyredirect.com"
    ],
    pipedInstances: [
      "https://pipedapi.kavin.rocks",
      "https://pipedapi.adminforge.de",
      "https://api.piped.private.coffee"
    ]
  },

  // Demo synth bawaan (bebas hak cipta, siap putar offline)
  demoTrack: {
    id: "demo:winter-signal",
    title: "Winter Signal",
    artist: "CRT Chiptune Engine",
    source: "demo",
    duration: 28,
    lrc: [
      "[00:00.00] > INITIALIZING CRT TUBE...",
      "[00:03.50] Sinyal dingin menyala di layar kaca",
      "[00:07.00] Lonceng piksel bergetar pelan di udara",
      "[00:10.50] Tekan [C] untuk membuka Command List",
      "[00:14.00] Cari lagu langsung dari YouTube",
      "[00:17.50] Lirik otomatis sinkron dan bisa diedit",
      "[00:21.00] Diamkan kursor untuk mode lirik penuh",
      "[00:24.50] > LOOPING SIGNAL..."
    ].join("\n"),
    // Format: [waktuDetik, frekuensiHz, durasiDetik, tipeWave]
    notes: [
      [0.0, 523.25, 0.28, "square"],
      [0.5, 659.25, 0.28, "square"],
      [1.0, 783.99, 0.42, "triangle"],
      [1.6, 659.25, 0.26, "square"],
      [2.1, 587.33, 0.35, "square"],
      [2.7, 523.25, 0.55, "triangle"],

      [3.5, 659.25, 0.24, "square"],
      [3.9, 659.25, 0.24, "square"],
      [4.3, 659.25, 0.48, "square"],
      [5.0, 659.25, 0.24, "square"],
      [5.4, 659.25, 0.24, "square"],
      [5.8, 659.25, 0.48, "square"],
      [6.5, 659.25, 0.25, "square"],
      [6.85, 783.99, 0.25, "square"],

      [7.2, 523.25, 0.28, "triangle"],
      [7.6, 587.33, 0.22, "square"],
      [8.0, 659.25, 0.72, "triangle"],
      [9.0, 698.46, 0.22, "square"],
      [9.3, 698.46, 0.22, "square"],
      [9.6, 698.46, 0.32, "square"],
      [10.0, 698.46, 0.22, "square"],

      [10.5, 659.25, 0.24, "square"],
      [10.9, 659.25, 0.24, "square"],
      [11.3, 659.25, 0.32, "square"],
      [11.8, 587.33, 0.24, "square"],
      [12.2, 587.33, 0.24, "square"],
      [12.6, 659.25, 0.28, "square"],
      [13.0, 587.33, 0.42, "triangle"],
      [13.5, 783.99, 0.36, "triangle"],

      [14.0, 523.25, 0.28, "square"],
      [14.4, 587.33, 0.24, "square"],
      [14.8, 659.25, 0.28, "square"],
      [15.2, 783.99, 0.45, "triangle"],
      [15.9, 880.0, 0.28, "square"],
      [16.3, 783.99, 0.28, "square"],
      [16.7, 659.25, 0.45, "triangle"],

      [17.5, 698.46, 0.26, "square"],
      [18.0, 659.25, 0.26, "square"],
      [18.5, 587.33, 0.26, "square"],
      [19.0, 523.25, 0.55, "triangle"],
      [19.8, 392.0, 0.45, "triangle"],
      [20.4, 523.25, 0.32, "square"],

      [21.0, 440.0, 0.28, "square"],
      [21.5, 523.25, 0.28, "square"],
      [22.0, 659.25, 0.38, "triangle"],
      [22.6, 587.33, 0.28, "square"],
      [23.1, 493.88, 0.32, "square"],
      [23.6, 523.25, 0.52, "triangle"],

      [24.5, 783.99, 0.28, "triangle"],
      [25.0, 659.25, 0.28, "square"],
      [25.5, 587.33, 0.28, "square"],
      [26.0, 523.25, 0.85, "triangle"]
    ]
  }
};
