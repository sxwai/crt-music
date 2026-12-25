(function () {
  const CFG = CRTPlayer.CONFIG;
  const LRC = CRTPlayer.LRC;
  const API = CRTPlayer.API;
  const FX = CRTPlayer.LyricsFX;

  const $ = (id) => document.getElementById(id);

  const els = {
    root: $("crt-root"),
    screen: $("crt-screen"),
    statusSource: $("status-source"),
    statusTrack: $("status-track"),
    btnCommand: $("btn-command"),
    lyricPrev: $("lyric-prev"),
    lyricActive: $("lyric-active"),
    lyricNext: $("lyric-next"),
    toast: $("toast-msg"),
    canvas: $("fft-canvas"),
    timeCurrent: $("time-current"),
    timeTotal: $("time-total"),
    seekBar: $("seek-bar"),
    statusState: $("status-state"),
    badgeAnim: $("status-badge-anim"),
    badgeTheme: $("status-badge-theme"),
    badgeFx: $("status-badge-fx"),
    badgeVol: $("status-badge-vol"),
    badgeOffset: $("status-badge-offset"),

    // Command List
    cmdModal: $("cmd-modal"),
    btnCloseCmd: $("btn-close-cmd"),
    cmdFilter: $("cmd-filter"),
    cmdList: $("cmd-list"),

    // YouTube Search
    ytModal: $("yt-modal"),
    btnCloseYt: $("btn-close-yt"),
    ytQuery: $("yt-query"),
    ytSearchBtn: $("yt-search-btn"),
    ytStatus: $("yt-status"),
    ytResults: $("yt-results"),
    ytHost: $("yt-host"),

    // Mode Lokal
    localModal: $("local-modal"),
    btnCloseLocal: $("btn-close-local"),
    localAudioFile: $("local-audio-file"),
    localLrcFile: $("local-lrc-file"),
    localTitleInput: $("local-title-input"),
    localArtistInput: $("local-artist-input"),
    localStatus: $("local-status"),
    btnLocalLoad: $("btn-local-load"),

    // Lyric Editor
    editModal: $("edit-modal"),
    btnCloseEdit: $("btn-close-edit"),
    tabEditCurrent: $("tab-edit-current"),
    tabEditSaved: $("tab-edit-saved"),
    panelEditCurrent: $("panel-edit-current"),
    panelEditSaved: $("panel-edit-saved"),
    editTrackLabel: $("edit-track-label"),
    editOffsetLabel: $("edit-offset-label"),
    editSearchQuery: $("edit-search-query"),
    btnRefetchLrc: $("btn-refetch-lrc"),
    editTextarea: $("edit-lrc-textarea"),
    btnStampTime: $("btn-stamp-time"),
    btnOffsetMinus: $("btn-offset-minus"),
    btnOffsetPlus: $("btn-offset-plus"),
    btnExportLrc: $("btn-export-lrc"),
    btnDeleteLrc: $("btn-delete-lrc"),
    btnSaveLrc: $("btn-save-lrc"),
    editStatus: $("edit-status"),
    savedLrcStatus: $("saved-lrc-status"),
    savedLrcList: $("saved-lrc-list")
  };

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG.storageKey) || "{}");
      return {
        theme: CFG.themes.includes(saved.theme) ? saved.theme : CFG.defaults.theme,
        anim: CFG.anims.includes(saved.anim) ? saved.anim : CFG.defaults.anim,
        fx: CFG.fxModes.includes(saved.fx) ? saved.fx : CFG.defaults.fx,
        volume: typeof saved.volume === "number" ? Math.max(0, Math.min(1, saved.volume)) : CFG.defaults.volume,
        idleDelayMs: CFG.idleDelayOptionsMs.includes(saved.idleDelayMs)
          ? saved.idleDelayMs
          : CFG.defaults.idleDelayMs
      };
    } catch (_) {
      return { ...CFG.defaults };
    }
  }

  function loadSavedLyricsMap() {
    try {
      const raw = localStorage.getItem(CFG.savedLyricsKey);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  const state = {
    prefs: loadPrefs(),
    savedLyrics: loadSavedLyricsMap(),
    currentTrack: null,
    rawLrcText: "",
    lyrics: [],
    lyricOffsetSec: 0,
    lastLineIndex: -2,
    seeking: false,
    toastTimer: null,
    idleTimer: null,
    cmdSelectedIdx: 0,
    cmdFiltered: [],
    editingTrackId: null
  };

  function savePrefs() {
    try {
      localStorage.setItem(CFG.storageKey, JSON.stringify(state.prefs));
    } catch (_) {}
  }

  function persistSavedLyrics() {
    try {
      localStorage.setItem(CFG.savedLyricsKey, JSON.stringify(state.savedLyrics));
    } catch (_) {}
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 1900);
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function cycleOption(list, current) {
    const idx = list.indexOf(current);
    return list[(idx + 1) % list.length];
  }

  function isAnyModalOpen() {
    return (
      !els.cmdModal.classList.contains("hidden") ||
      !els.ytModal.classList.contains("hidden") ||
      !els.localModal.classList.contains("hidden") ||
      !els.editModal.classList.contains("hidden")
    );
  }

  function closeAllModals() {
    els.cmdModal.classList.add("hidden");
    els.ytModal.classList.add("hidden");
    els.localModal.classList.add("hidden");
    els.editModal.classList.add("hidden");
    bumpIdle();
  }

  function bumpIdle() {
    els.root.setAttribute("data-idle", "false");
    clearTimeout(state.idleTimer);
    if (state.prefs.idleDelayMs > 0 && !isAnyModalOpen()) {
      state.idleTimer = setTimeout(() => {
        els.root.setAttribute("data-idle", "true");
      }, state.prefs.idleDelayMs);
    }
  }

  function updateOffsetBadge() {
    const off = state.lyricOffsetSec || 0;
    const label = (off >= 0 ? "+" : "") + off.toFixed(1) + "s";
    els.badgeOffset.textContent = "OFF " + label;
    els.badgeOffset.classList.toggle("hidden", Math.abs(off) < 0.01);
    els.editOffsetLabel.textContent = "Offset: " + label;
  }

  function applyPrefs() {
    els.root.setAttribute("data-theme", state.prefs.theme);
    els.root.classList.remove("fx-high", "fx-low", "fx-off");
    els.root.classList.add("fx-" + state.prefs.fx);

    els.badgeTheme.textContent = CFG.themeLabels[state.prefs.theme] || state.prefs.theme.toUpperCase();
    els.badgeAnim.textContent = state.prefs.anim.toUpperCase();
    els.badgeFx.textContent = "FX:" + state.prefs.fx.toUpperCase();
    els.badgeVol.textContent = "VOL " + Math.round(state.prefs.volume * 100) + "%";
    updateOffsetBadge();

    if (engine) engine.setVolume(state.prefs.volume);
    state.lastLineIndex = -2;
  }

  function shiftLyricOffset(delta) {
    state.lyricOffsetSec = Math.round(((state.lyricOffsetSec || 0) + delta) * 10) / 10;
    if (state.currentTrack && state.savedLyrics[state.currentTrack.id]) {
      state.savedLyrics[state.currentTrack.id].offsetSec = state.lyricOffsetSec;
      persistSavedLyrics();
    }
    updateOffsetBadge();
    state.lastLineIndex = -2;
    const label = (state.lyricOffsetSec >= 0 ? "+" : "") + state.lyricOffsetSec.toFixed(1) + "s";
    showToast("SYNC OFFSET " + label);
  }

  function parseRawLyrics(text, durationSec) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return [];
    const parsed = LRC.parse(trimmed);
    if (parsed.length) return parsed;
    return LRC.fromPlain(trimmed, durationSec || 180);
  }

  const engine = new CRTPlayer.AudioEngine(els.canvas, {
    onTick(t, dur, playing) {
      els.statusState.textContent = playing ? "PLAY" : "PAUSE";
      els.timeCurrent.textContent = LRC.formatTime(t);
      els.timeTotal.textContent = LRC.formatTime(dur);

      if (!state.seeking && dur > 0) {
        els.seekBar.max = String(dur);
        els.seekBar.value = String(Math.min(dur, t));
      }

      updateLyricsAt(t, dur);
    },
    onEnded() {
      state.lastLineIndex = -2;
      showToast("TRACK SELESAI");
    },
    onError(msg) {
      showToast("ERROR AUDIO");
      els.ytStatus.textContent = msg;
      els.localStatus.textContent = msg;
      if (state.currentTrack && !state.lyrics.length) {
        FX.renderIdle(els.lyricActive, "GAGAL MEMUTAR AUDIO", msg);
      }
      console.warn(msg);
    }
  });

  function updateSideLine(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    el.classList.remove("line-shift");
    // Trigger reflow agar animasi fade ulang
    void el.offsetWidth;
    if (text) el.classList.add("line-shift");
  }

  function updateLyricsAt(t, dur) {
    if (!state.lyrics.length) {
      if (state.lastLineIndex !== -99) {
        state.lastLineIndex = -99;
        els.lyricPrev.textContent = "";
        els.lyricNext.textContent = "";
        const title = state.currentTrack ? state.currentTrack.title : "CRT LYRIC PLAYER";
        FX.renderIdle(els.lyricActive, title, "Lirik belum ada — tekan [C] -> EDIT LYRICS");
      }
      return;
    }

    // Offset positif: lirik muncul lebih cepat; negatif: lebih lambat
    const syncedTime = t + (state.lyricOffsetSec || 0);
    const idx = LRC.findActiveIndex(state.lyrics, syncedTime);
    const isNewLine = idx !== state.lastLineIndex;

    if (isNewLine) {
      state.lastLineIndex = idx;
      updateSideLine(els.lyricPrev, idx > 0 ? state.lyrics[idx - 1].text : "");
      updateSideLine(
        els.lyricNext,
        idx + 1 < state.lyrics.length ? state.lyrics[idx + 1].text : ""
      );
    }

    if (idx < 0) {
      if (isNewLine) {
        FX.renderIdle(
          els.lyricActive,
          state.currentTrack ? state.currentTrack.title : "READY_",
          state.currentTrack ? state.currentTrack.artist : ""
        );
      }
      return;
    }

    const curr = state.lyrics[idx];
    const nextTime =
      idx + 1 < state.lyrics.length
        ? state.lyrics[idx + 1].time
        : (dur || curr.time + 4) + (state.lyricOffsetSec || 0);
    const lineDur = Math.max(0.45, nextTime - curr.time);
    const progress = (syncedTime - curr.time) / lineDur;

    FX.render(els.lyricActive, curr.text, state.prefs.anim, progress, isNewLine);
  }

  function loadDemoTrack(autoPlay) {
    const demo = CFG.demoTrack;
    const saved = state.savedLyrics[demo.id];

    state.currentTrack = demo;
    state.rawLrcText = saved ? saved.lrc : demo.lrc;
    state.lyricOffsetSec = saved ? Number(saved.offsetSec) || 0 : 0;
    state.lyrics = parseRawLyrics(state.rawLrcText, demo.duration);
    state.lastLineIndex = -2;

    els.statusSource.textContent = "[DEMO]";
    els.statusTrack.textContent = demo.title + " — " + demo.artist;
    updateOffsetBadge();

    engine.loadDemo(demo);
    if (autoPlay) {
      engine.play();
      showToast("MEMUTAR DEMO SYNTH");
    } else {
      updateLyricsAt(0, demo.duration);
    }
  }

  async function selectYoutubeTrack(track) {
    closeAllModals();
    state.currentTrack = track;
    state.lastLineIndex = -2;

    const saved = state.savedLyrics[track.id];
    state.lyricOffsetSec = saved ? Number(saved.offsetSec) || 0 : 0;
    updateOffsetBadge();

    els.statusSource.textContent = "[YT]";
    els.statusTrack.textContent = track.title + " — " + track.artist;

    if (saved && saved.lrc) {
      state.rawLrcText = saved.lrc;
      state.lyrics = parseRawLyrics(saved.lrc, track.duration || 180);
      showToast("LIRIK TERSIMPAN DIMUAT");
    } else {
      state.rawLrcText = "";
      state.lyrics = [];
      FX.renderIdle(els.lyricActive, "MEMUAT YOUTUBE...", track.title);
    }

    engine.loadYoutube(track.videoId, true);

    if (saved && saved.lrc) {
      return;
    }

    // Bersihkan judul YouTube lalu cari lirik sinkron di LRCLIB
    const meta = LRC.cleanYoutubeMeta(track.title, track.artist);
    showToast("MENCARI LIRIK...");
    const lrcRes = await API.fetchLyrics(meta.title, meta.artist, track.duration);
    if (state.currentTrack !== track) return;

    if (lrcRes.synced) {
      state.rawLrcText = lrcRes.synced;
      state.lyrics = LRC.parse(lrcRes.synced);
      showToast("LIRIK SYNC DITEMUKAN");
    } else if (lrcRes.plain) {
      state.rawLrcText = lrcRes.plain;
      state.lyrics = LRC.fromPlain(lrcRes.plain, track.duration || 180);
      showToast("LIRIK TEKS BIASA (AUTO)");
    } else {
      showToast("LIRIK TIDAK DITEMUKAN");
    }
    state.lastLineIndex = -2;
  }

  // ===== COMMAND LIST [C] =====
  function getCommands() {
    const idleLabel = CFG.idleDelayLabels[state.prefs.idleDelayMs] || "OFF";
    return [
      {
        name: "SEARCH YOUTUBE",
        desc: "Cari lagu atau tempel link YouTube",
        key: "F",
        run: () => openYoutubeModal()
      },
      {
        name: "LOCAL AUDIO",
        desc: "Putar file MP3/WAV/OGG/M4A dari perangkat",
        key: "L",
        run: () => openLocalModal()
      },
      {
        name: "PLAY / PAUSE",
        desc: engine.isPlaying() ? "Jeda lagu saat ini" : "Putar lagu saat ini",
        key: "SPACE",
        run: () => {
          closeAllModals();
          engine.toggle().catch(() => showToast("GAGAL MEMUTAR"));
        }
      },
      {
        name: "TOGGLE YT VIDEO",
        desc: els.ytHost.classList.contains("is-visible")
          ? "Sembunyikan mini-player YouTube"
          : "Tampilkan mini-player YouTube",
        key: "V",
        run: () => {
          toggleYoutubeHost();
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "EDIT LYRICS",
        desc: "Edit, sinkronisasi, & kelola lirik tersimpan",
        key: "E",
        run: () => openEditModal()
      },
      {
        name: "ANIM MODE",
        desc: "Sekarang: " + state.prefs.anim.toUpperCase(),
        key: "A",
        run: () => {
          state.prefs.anim = cycleOption(CFG.anims, state.prefs.anim);
          applyPrefs();
          savePrefs();
          showToast("ANIM: " + state.prefs.anim.toUpperCase());
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "THEME",
        desc: "Sekarang: " + (CFG.themeLabels[state.prefs.theme] || state.prefs.theme),
        key: "T",
        run: () => {
          state.prefs.theme = cycleOption(CFG.themes, state.prefs.theme);
          applyPrefs();
          savePrefs();
          showToast("THEME: " + (CFG.themeLabels[state.prefs.theme] || state.prefs.theme));
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "CRT FX",
        desc: "Sekarang: " + state.prefs.fx.toUpperCase(),
        key: "X",
        run: () => {
          state.prefs.fx = cycleOption(CFG.fxModes, state.prefs.fx);
          applyPrefs();
          savePrefs();
          showToast("FX: " + state.prefs.fx.toUpperCase());
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "IDLE LYRIC TIMER",
        desc: "Auto full-lyric mode: " + idleLabel,
        key: "I",
        run: () => {
          state.prefs.idleDelayMs = cycleOption(CFG.idleDelayOptionsMs, state.prefs.idleDelayMs);
          savePrefs();
          const label = CFG.idleDelayLabels[state.prefs.idleDelayMs] || "OFF";
          showToast("IDLE TIMER: " + label);
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "SYNC OFFSET -0.5s",
        desc: "Tunda lirik 0.5 detik",
        key: "[",
        run: () => {
          shiftLyricOffset(-0.5);
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "SYNC OFFSET +0.5s",
        desc: "Percepat lirik 0.5 detik",
        key: "]",
        run: () => {
          shiftLyricOffset(0.5);
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "SEEK -5s",
        desc: "Mundur 5 detik",
        key: "←",
        run: () => {
          engine.seek(engine.getCurrentTime() - 5);
          showToast("SEEK -5s");
        }
      },
      {
        name: "SEEK +5s",
        desc: "Maju 5 detik",
        key: "→",
        run: () => {
          engine.seek(engine.getCurrentTime() + 5);
          showToast("SEEK +5s");
        }
      },
      {
        name: "VOLUME -10%",
        desc: "Turunkan volume (" + Math.round(state.prefs.volume * 100) + "%)",
        key: "↓",
        run: () => {
          state.prefs.volume = Math.max(0, state.prefs.volume - 0.1);
          applyPrefs();
          savePrefs();
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "VOLUME +10%",
        desc: "Naikkan volume (" + Math.round(state.prefs.volume * 100) + "%)",
        key: "↑",
        run: () => {
          state.prefs.volume = Math.min(1, state.prefs.volume + 0.1);
          applyPrefs();
          savePrefs();
          renderCommandList(els.cmdFilter.value);
        }
      },
      {
        name: "FULLSCREEN",
        desc: "Toggle layar penuh browser",
        key: "M",
        run: () => {
          toggleFullscreen();
          closeAllModals();
        }
      },
      {
        name: "LOAD DEMO",
        desc: "Putar Winter Signal (Demo Synth)",
        key: "",
        run: () => {
          closeAllModals();
          loadDemoTrack(true);
        }
      }
    ];
  }

  function renderCommandList(filterText) {
    const q = String(filterText || "").trim().toLowerCase();
    const all = getCommands();
    state.cmdFiltered = q
      ? all.filter((c) => c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q))
      : all;

    if (state.cmdSelectedIdx >= state.cmdFiltered.length) {
      state.cmdSelectedIdx = 0;
    }

    els.cmdList.innerHTML = "";
    state.cmdFiltered.forEach((cmd, idx) => {
      const li = document.createElement("li");
      li.className = "cmd-item" + (idx === state.cmdSelectedIdx ? " selected" : "");
      li.setAttribute("role", "option");
      li.innerHTML = `
        <div class="cmd-item-left">
          <span class="cmd-item-name">&gt; ${escapeHtml(cmd.name)}</span>
          <span class="cmd-item-desc">${escapeHtml(cmd.desc)}</span>
        </div>
        <span class="cmd-item-key">${cmd.key ? "[" + escapeHtml(cmd.key) + "]" : ""}</span>
      `;
      li.addEventListener("mouseenter", () => {
        state.cmdSelectedIdx = idx;
        updateCmdSelection();
      });
      li.addEventListener("click", () => cmd.run());
      els.cmdList.appendChild(li);
    });
  }

  function updateCmdSelection() {
    els.cmdList.querySelectorAll(".cmd-item").forEach((el, i) => {
      el.classList.toggle("selected", i === state.cmdSelectedIdx);
    });
  }

  function openCommandModal() {
    closeAllModals();
    els.cmdModal.classList.remove("hidden");
    els.cmdFilter.value = "";
    state.cmdSelectedIdx = 0;
    renderCommandList("");
    bumpIdle();
    setTimeout(() => els.cmdFilter.focus(), 10);
  }

  // ===== YOUTUBE SEARCH =====
  function toggleYoutubeHost() {
    const shown = els.ytHost.classList.toggle("is-visible");
    showToast(shown ? "YT PLAYER DITAMPILKAN" : "YT PLAYER DISEMBUNYIKAN");
  }

  function openYoutubeModal() {
    closeAllModals();
    els.ytModal.classList.remove("hidden");
    if (window.location.protocol === "file:") {
      els.ytStatus.textContent =
        "Info: Kamu membuka via file://. YouTube embed butuh HTTP server (localhost). Gunakan Mode Lokal [L] untuk putar langsung.";
    }
    bumpIdle();
    setTimeout(() => els.ytQuery.focus(), 10);
  }

  // ===== MODE LOKAL =====
  let pendingLocalLrcText = "";

  function openLocalModal() {
    closeAllModals();
    els.localModal.classList.remove("hidden");
    bumpIdle();
  }

  async function loadLocalTrack() {
    const file = els.localAudioFile.files && els.localAudioFile.files[0];
    if (!file) {
      els.localStatus.textContent = "Pilih file audio terlebih dahulu.";
      return;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    const cleanMeta = LRC.cleanYoutubeMeta(baseName, "");
    const title = els.localTitleInput.value.trim() || cleanMeta.title || baseName;
    const artist = els.localArtistInput.value.trim() || cleanMeta.artist || "File Lokal";
    const trackId = "local:" + file.name + ":" + file.size;

    const track = {
      id: trackId,
      title,
      artist,
      duration: 0,
      source: "local"
    };

    const objectUrl = URL.createObjectURL(file);
    state.currentTrack = track;
    state.lastLineIndex = -2;

    const saved = state.savedLyrics[trackId];
    state.lyricOffsetSec = saved ? Number(saved.offsetSec) || 0 : 0;
    updateOffsetBadge();

    els.statusSource.textContent = "[LOCAL]";
    els.statusTrack.textContent = title + " — " + artist;

    if (pendingLocalLrcText.trim()) {
      state.rawLrcText = pendingLocalLrcText.trim();
      state.lyrics = parseRawLyrics(state.rawLrcText, 180);
    } else if (saved && saved.lrc) {
      state.rawLrcText = saved.lrc;
      state.lyrics = parseRawLyrics(saved.lrc, 180);
    } else {
      state.rawLrcText = "";
      state.lyrics = [];
    }

    closeAllModals();
    engine.loadLocal(objectUrl);
    engine
      .play()
      .then(() => showToast("MEMUTAR FILE LOKAL"))
      .catch(() => showToast("TEKAN SPACE UNTUK MULAI"));

    // Jika belum ada lirik dari file .lrc atau tersimpan, coba cari otomatis di LRCLIB
    if (!state.lyrics.length) {
      const lrcRes = await API.fetchLyrics(title, artist === "File Lokal" ? "" : artist, 0);
      if (state.currentTrack !== track) return;
      if (lrcRes.synced) {
        state.rawLrcText = lrcRes.synced;
        state.lyrics = LRC.parse(lrcRes.synced);
        showToast("LIRIK SYNC DITEMUKAN");
      } else if (lrcRes.plain) {
        state.rawLrcText = lrcRes.plain;
        state.lyrics = LRC.fromPlain(lrcRes.plain, engine.getDuration() || 180);
        showToast("LIRIK TEKS BIASA (AUTO)");
      }
      state.lastLineIndex = -2;
    }
  }

  async function doYoutubeSearch() {
    const q = els.ytQuery.value.trim();
    if (!q) return;
    els.ytStatus.textContent = "Mencari di YouTube...";
    els.ytResults.innerHTML = "";
    try {
      const items = await API.searchYoutube(q);
      if (!items.length) {
        els.ytStatus.textContent = "Tidak ada hasil ditemukan.";
        return;
      }
      // Jika input berupa URL / Video ID langsung, langsung putar!
      if (API.extractYoutubeId(q) && items.length === 1) {
        selectYoutubeTrack(items[0]);
        return;
      }
      els.ytStatus.textContent =
        "Ditemukan " + items.length + " hasil YouTube. Klik untuk memutar:";
      items.forEach((item) => {
        const li = document.createElement("li");
        li.className = "find-item";
        li.innerHTML = `
          <div class="find-item-meta">
            <div class="find-item-title">${escapeHtml(item.title)}</div>
            <div class="find-item-sub">${escapeHtml(item.artist)}${item.duration ? " · " + LRC.formatTime(item.duration) : ""}</div>
          </div>
          <span class="lcd-badge">${state.savedLyrics[item.id] ? "LRC SAVED" : "YT"}</span>
        `;
        li.addEventListener("click", () => selectYoutubeTrack(item));
        els.ytResults.appendChild(li);
      });
    } catch (err) {
      els.ytStatus.textContent = err.message || "Gagal mencari di YouTube.";
    }
  }

  // ===== LYRIC EDITOR =====
  function switchEditTab(tab) {
    const isCurrent = tab === "current";
    els.tabEditCurrent.classList.toggle("active", isCurrent);
    els.tabEditSaved.classList.toggle("active", !isCurrent);
    els.panelEditCurrent.classList.toggle("hidden", !isCurrent);
    els.panelEditSaved.classList.toggle("hidden", isCurrent);
    if (!isCurrent) renderSavedLyricsList();
  }

  function openEditModal(targetTrackId) {
    closeAllModals();
    els.editModal.classList.remove("hidden");
    switchEditTab("current");

    if (targetTrackId && state.savedLyrics[targetTrackId]) {
      const entry = state.savedLyrics[targetTrackId];
      state.editingTrackId = targetTrackId;
      els.editTrackLabel.textContent = "Track: " + entry.title + " — " + entry.artist;
      els.editSearchQuery.value = LRC.cleanYoutubeMeta(entry.title, entry.artist).title;
      els.editTextarea.value = entry.lrc || "";
      els.editOffsetLabel.textContent =
        "Offset: " + ((entry.offsetSec || 0) >= 0 ? "+" : "") + (Number(entry.offsetSec) || 0).toFixed(1) + "s";
      els.editStatus.textContent = "Mengedit lirik tersimpan.";
    } else if (state.currentTrack) {
      state.editingTrackId = state.currentTrack.id;
      const clean = LRC.cleanYoutubeMeta(state.currentTrack.title, state.currentTrack.artist);
      els.editTrackLabel.textContent =
        "Track: " + state.currentTrack.title + " — " + state.currentTrack.artist;
      els.editSearchQuery.value = [clean.title, clean.artist].filter(Boolean).join(" ");
      els.editTextarea.value = state.rawLrcText || LRC.stringify(state.lyrics) || "";
      updateOffsetBadge();
      els.editStatus.textContent = state.savedLyrics[state.currentTrack.id]
        ? "Memuat versi lirik tersimpan. Klik SIMPAN setelah edit."
        : "Tips: klik +STAMP saat lagu berjalan untuk sinkronisasi per baris.";
    } else {
      state.editingTrackId = null;
      els.editTrackLabel.textContent = "Track: belum ada";
      els.editTextarea.value = "";
    }

    bumpIdle();
  }

  function renderSavedLyricsList() {
    const entries = Object.values(state.savedLyrics).sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );
    els.savedLrcList.innerHTML = "";
    if (!entries.length) {
      els.savedLrcStatus.textContent = "Belum ada lirik yang disimpan.";
      return;
    }
    els.savedLrcStatus.textContent = entries.length + " lirik tersimpan di browser ini:";
    entries.forEach((entry) => {
      const li = document.createElement("li");
      li.className = "find-item";
      li.innerHTML = `
        <div class="find-item-meta">
          <div class="find-item-title">${escapeHtml(entry.title || entry.id)}</div>
          <div class="find-item-sub">${escapeHtml(entry.artist || "")} · Offset ${(Number(entry.offsetSec) || 0).toFixed(1)}s</div>
        </div>
        <div class="find-item-actions">
          ${entry.videoId ? '<button class="lcd-btn" data-act="play" type="button">PLAY</button>' : ""}
          <button class="lcd-btn" data-act="edit" type="button">EDIT</button>
          <button class="lcd-btn" data-act="del" type="button">HAPUS</button>
        </div>
      `;
      li.addEventListener("click", (e) => {
        const act = e.target && e.target.dataset ? e.target.dataset.act : null;
        if (act === "play" && entry.videoId) {
          selectYoutubeTrack({
            id: entry.id,
            videoId: entry.videoId,
            title: entry.title,
            artist: entry.artist,
            duration: entry.duration || 0,
            source: "youtube"
          });
        } else if (act === "del") {
          delete state.savedLyrics[entry.id];
          persistSavedLyrics();
          renderSavedLyricsList();
          showToast("LIRIK DIHAPUS");
        } else {
          openEditModal(entry.id);
        }
      });
      els.savedLrcList.appendChild(li);
    });
  }

  function saveEditedLyrics() {
    const id = state.editingTrackId || (state.currentTrack && state.currentTrack.id);
    if (!id) return;

    const text = els.editTextarea.value.trim();
    const isCurrent = state.currentTrack && state.currentTrack.id === id;
    const baseTrack = isCurrent ? state.currentTrack : state.savedLyrics[id] || {};

    state.savedLyrics[id] = {
      id,
      videoId: baseTrack.videoId || null,
      title: baseTrack.title || "Track",
      artist: baseTrack.artist || "",
      duration: baseTrack.duration || 0,
      lrc: text,
      offsetSec: isCurrent ? state.lyricOffsetSec : Number(baseTrack.offsetSec) || 0,
      updatedAt: Date.now()
    };
    persistSavedLyrics();

    if (isCurrent) {
      state.rawLrcText = text;
      state.lyrics = parseRawLyrics(text, engine.getDuration() || baseTrack.duration || 180);
      state.lastLineIndex = -2;
    }

    els.editStatus.textContent = "Lirik disimpan ke browser.";
    showToast("LIRIK TERSIMPAN");
  }

  function deleteEditedLyrics() {
    const id = state.editingTrackId || (state.currentTrack && state.currentTrack.id);
    if (!id) return;
    delete state.savedLyrics[id];
    persistSavedLyrics();
    if (state.currentTrack && state.currentTrack.id === id && state.currentTrack.source === "demo") {
      state.rawLrcText = CFG.demoTrack.lrc;
      state.lyrics = LRC.parse(CFG.demoTrack.lrc);
      state.lyricOffsetSec = 0;
      els.editTextarea.value = state.rawLrcText;
      updateOffsetBadge();
      state.lastLineIndex = -2;
    }
    els.editStatus.textContent = "Override lirik tersimpan dihapus.";
    showToast("RESET LIRIK");
  }

  function stampCurrentTimestamp() {
    const ta = els.editTextarea;
    const pos = ta.selectionStart || 0;
    const val = ta.value;
    const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
    const lineEndIdx = val.indexOf("\n", pos);
    const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
    const currentLine = val.slice(lineStart, lineEnd);

    const stamp = "[" + LRC.formatLrcTime(engine.getCurrentTime()) + "] ";
    const cleanedLine = currentLine.replace(/^\s*(?:\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/, "");
    const nextLine = stamp + cleanedLine;

    ta.value = val.slice(0, lineStart) + nextLine + val.slice(lineEnd);

    // Pindahkan kursor ke baris berikutnya agar mudah sync cepat
    const nextLineStart = lineStart + nextLine.length + 1;
    ta.focus();
    ta.setSelectionRange(
      Math.min(nextLineStart, ta.value.length),
      Math.min(nextLineStart, ta.value.length)
    );
    els.editStatus.textContent = "Timestamp " + stamp.trim() + " ditambahkan.";
  }

  async function refetchLyricsInEditor() {
    const q = els.editSearchQuery.value.trim();
    if (!q) return;
    els.editStatus.textContent = "Mencari ulang di LRCLIB...";
    const res = await API.fetchLyrics(q, "", engine.getDuration());
    if (res.synced) {
      els.editTextarea.value = res.synced;
      els.editStatus.textContent = "Lirik sync ditemukan! Klik SIMPAN untuk menerapkan.";
    } else if (res.plain) {
      els.editTextarea.value = res.plain;
      els.editStatus.textContent = "Lirik teks biasa ditemukan. Klik SIMPAN atau tambah +STAMP.";
    } else {
      els.editStatus.textContent = "Tidak ditemukan di LRCLIB untuk query tersebut.";
    }
  }

  function exportLrcFile() {
    const text = els.editTextarea.value.trim();
    if (!text) return;
    const title = (state.currentTrack && state.currentTrack.title) || "lyrics";
    const safeName = title.replace(/[^a-z0-9-_ ]/gi, "").trim() || "lyrics";
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeName + ".lrc";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("EXPORT .LRC");
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // ===== EVENT LISTENERS =====
  els.btnCommand.addEventListener("click", openCommandModal);
  els.btnCloseCmd.addEventListener("click", closeAllModals);

  els.cmdFilter.addEventListener("input", () => {
    state.cmdSelectedIdx = 0;
    renderCommandList(els.cmdFilter.value);
  });
  els.cmdFilter.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (state.cmdFiltered.length) {
        state.cmdSelectedIdx = (state.cmdSelectedIdx + 1) % state.cmdFiltered.length;
        updateCmdSelection();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (state.cmdFiltered.length) {
        state.cmdSelectedIdx =
          (state.cmdSelectedIdx - 1 + state.cmdFiltered.length) % state.cmdFiltered.length;
        updateCmdSelection();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = state.cmdFiltered[state.cmdSelectedIdx];
      if (cmd) cmd.run();
    }
  });

  els.btnCloseYt.addEventListener("click", closeAllModals);
  els.ytSearchBtn.addEventListener("click", doYoutubeSearch);
  els.ytQuery.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doYoutubeSearch();
  });

  // Mode Lokal events
  els.btnCloseLocal.addEventListener("click", closeAllModals);
  els.btnLocalLoad.addEventListener("click", loadLocalTrack);
  els.localAudioFile.addEventListener("change", () => {
    const f = els.localAudioFile.files && els.localAudioFile.files[0];
    if (!f) return;
    const baseName = f.name.replace(/\.[^.]+$/, "");
    const clean = LRC.cleanYoutubeMeta(baseName, "");
    if (!els.localTitleInput.value.trim()) els.localTitleInput.value = clean.title || baseName;
    if (!els.localArtistInput.value.trim() && clean.artist) els.localArtistInput.value = clean.artist;
    els.localStatus.textContent = "Siap memutar: " + f.name;
  });
  els.localLrcFile.addEventListener("change", () => {
    const f = els.localLrcFile.files && els.localLrcFile.files[0];
    if (!f) {
      pendingLocalLrcText = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pendingLocalLrcText = String(reader.result || "");
      els.localStatus.textContent = "Lirik dimuat: " + f.name;
    };
    reader.readAsText(f, "utf-8");
  });

  els.btnCloseEdit.addEventListener("click", closeAllModals);
  els.tabEditCurrent.addEventListener("click", () => switchEditTab("current"));
  els.tabEditSaved.addEventListener("click", () => switchEditTab("saved"));
  els.btnRefetchLrc.addEventListener("click", refetchLyricsInEditor);
  els.btnStampTime.addEventListener("click", stampCurrentTimestamp);
  els.btnOffsetMinus.addEventListener("click", () => shiftLyricOffset(-0.5));
  els.btnOffsetPlus.addEventListener("click", () => shiftLyricOffset(0.5));
  els.btnExportLrc.addEventListener("click", exportLrcFile);
  els.btnDeleteLrc.addEventListener("click", deleteEditedLyrics);
  els.btnSaveLrc.addEventListener("click", saveEditedLyrics);

  // Seek bar
  els.seekBar.addEventListener("input", () => {
    state.seeking = true;
    els.timeCurrent.textContent = LRC.formatTime(Number(els.seekBar.value));
  });
  els.seekBar.addEventListener("change", () => {
    engine.seek(Number(els.seekBar.value));
    state.seeking = false;
  });

  // Klik di luar box modal untuk menutup
  [els.cmdModal, els.ytModal, els.localModal, els.editModal].forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeAllModals();
    });
  });

  // Deteksi pergerakan kursor untuk keluar dari Full-Lyric Idle Mode
  ["pointermove", "pointerdown", "touchstart", "wheel"].forEach((ev) => {
    document.addEventListener(ev, bumpIdle, { passive: true });
  });

  // Shortcut keyboard global
  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    const inInput = tag === "INPUT" || tag === "TEXTAREA";

    if (e.key === "Escape" && isAnyModalOpen()) {
      closeAllModals();
      return;
    }

    if (inInput) return;

    bumpIdle();
    const k = e.key.toLowerCase();

    if (k === "c") {
      e.preventDefault();
      if (!els.cmdModal.classList.contains("hidden")) {
        closeAllModals();
      } else {
        openCommandModal();
      }
    } else if (e.code === "Space") {
      e.preventDefault();
      engine.toggle().catch(() => {});
    } else if (k === "f" || e.key === "/") {
      e.preventDefault();
      openYoutubeModal();
    } else if (k === "l") {
      e.preventDefault();
      openLocalModal();
    } else if (k === "v") {
      e.preventDefault();
      toggleYoutubeHost();
    } else if (k === "e") {
      e.preventDefault();
      openEditModal();
    } else if (k === "t") {
      state.prefs.theme = cycleOption(CFG.themes, state.prefs.theme);
      applyPrefs();
      savePrefs();
      showToast("THEME: " + (CFG.themeLabels[state.prefs.theme] || state.prefs.theme));
    } else if (k === "a") {
      state.prefs.anim = cycleOption(CFG.anims, state.prefs.anim);
      applyPrefs();
      savePrefs();
      showToast("ANIM: " + state.prefs.anim.toUpperCase());
    } else if (k === "x") {
      state.prefs.fx = cycleOption(CFG.fxModes, state.prefs.fx);
      applyPrefs();
      savePrefs();
      showToast("FX: " + state.prefs.fx.toUpperCase());
    } else if (k === "i") {
      state.prefs.idleDelayMs = cycleOption(CFG.idleDelayOptionsMs, state.prefs.idleDelayMs);
      savePrefs();
      showToast("IDLE TIMER: " + (CFG.idleDelayLabels[state.prefs.idleDelayMs] || "OFF"));
    } else if (k === "m") {
      toggleFullscreen();
    } else if (e.key === "[") {
      shiftLyricOffset(-0.5);
    } else if (e.key === "]") {
      shiftLyricOffset(0.5);
    } else if (e.key === "ArrowRight") {
      engine.seek(engine.getCurrentTime() + 5);
    } else if (e.key === "ArrowLeft") {
      engine.seek(engine.getCurrentTime() - 5);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.prefs.volume = Math.min(1, state.prefs.volume + 0.1);
      applyPrefs();
      savePrefs();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      state.prefs.volume = Math.max(0, state.prefs.volume - 0.1);
      applyPrefs();
      savePrefs();
    }
  });

  // Inisialisasi awal
  applyPrefs();
  loadDemoTrack(false);
  bumpIdle();
})();
