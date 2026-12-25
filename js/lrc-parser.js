window.CRTPlayer = window.CRTPlayer || {};

CRTPlayer.LRC = {
  parse(lrcText) {
    if (!lrcText || typeof lrcText !== "string") return [];

    const rawLines = lrcText.split(/\r?\n/);
    const result = [];
    let offsetSec = 0;

    const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    const offsetRegex = /\[offset:\s*(-?\d+)\s*\]/i;

    for (const line of rawLines) {
      const offMatch = line.match(offsetRegex);
      if (offMatch) {
        offsetSec = parseInt(offMatch[1], 10) / 1000;
        continue;
      }

      const matches = [...line.matchAll(tagRegex)];
      if (!matches.length) continue;

      const text = line.replace(tagRegex, "").trim();
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        let frac = 0;
        if (m[3]) {
          frac = parseInt(m[3], 10) / Math.pow(10, m[3].length);
        }
        const time = Math.max(0, min * 60 + sec + frac + offsetSec);
        result.push({ time, text });
      }
    }

    return result
      .filter((item) => item.text.length > 0)
      .sort((a, b) => a.time - b.time);
  },

  // Jika hanya ada lirik teks biasa, bagi rata ke durasi lagu
  fromPlain(plainText, durationSec = 180) {
    if (!plainText || typeof plainText !== "string") return [];
    const lines = plainText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (!lines.length) return [];
    const safeDur = Math.max(10, Number(durationSec) || 180);
    const step = safeDur / lines.length;
    return lines.map((text, idx) => ({
      time: +(idx * step).toFixed(2),
      text
    }));
  },

  stringify(lines) {
    if (!Array.isArray(lines) || !lines.length) return "";
    return lines
      .map((item) => `[${this.formatLrcTime(item.time)}] ${item.text}`)
      .join("\n");
  },

  findActiveIndex(lines, currentTime) {
    if (!lines || !lines.length) return -1;
    let active = -1;
    for (let i = 0; i < lines.length; i++) {
      if (currentTime >= lines[i].time) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  },

  formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return "00:00";
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  },

  formatLrcTime(sec) {
    const safe = Math.max(0, Number(sec) || 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    const cs = Math.floor((safe - Math.floor(safe)) * 100);
    return (
      String(m).padStart(2, "0") +
      ":" +
      String(s).padStart(2, "0") +
      "." +
      String(cs).padStart(2, "0")
    );
  },

  // Bersihkan judul YouTube agar pencarian lirik di LRCLIB lebih akurat
  cleanYoutubeMeta(rawTitle, channelName) {
    let clean = String(rawTitle || "")
      .replace(/\(official[^)]*\)/gi, "")
      .replace(/\[official[^\]]*\]/gi, "")
      .replace(/\(lyric[^)]*\)/gi, "")
      .replace(/\[lyric[^\]]*\]/gi, "")
      .replace(/\(audio[^)]*\)/gi, "")
      .replace(/\[audio[^\]]*\]/gi, "")
      .replace(/\(music\s*video\)/gi, "")
      .replace(/\[mv\]|\(mv\)|\[hd\]|\(hd\)|\[4k\]|\(4k\)/gi, "")
      .replace(/\|.*$/, "")
      .replace(/\s+/g, " ")
      .trim();

    let artist = String(channelName || "")
      .replace(/\s*-\s*Topic$/i, "")
      .replace(/VEVO$/i, "")
      .trim();
    let title = clean;

    const dashParts = clean.split(/\s+[-–—]\s+/);
    if (dashParts.length >= 2) {
      artist = dashParts[0].trim();
      title = dashParts.slice(1).join(" - ").trim();
    }

    return { title, artist };
  }
};
