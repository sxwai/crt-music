window.CRTPlayer = window.CRTPlayer || {};

CRTPlayer.API = (function () {
  const cfg = CRTPlayer.CONFIG.apis;

  function fetchJsonWithTimeout(url, timeoutMs = 7000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .finally(() => clearTimeout(timer));
  }

  function extractYoutubeId(input) {
    const raw = String(input || "").trim();
    if (!raw) return null;

    if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
      return raw;
    }

    try {
      const url = new URL(raw);
      const host = url.hostname.replace(/^www\./, "");
      if (host === "youtu.be") {
        const id = url.pathname.replace("/", "").slice(0, 11);
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (host.includes("youtube.com") || host.includes("youtube-nocookie.com")) {
        const v = url.searchParams.get("v");
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
        const m = url.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
        if (m) return m[1];
      }
    } catch (_) {}

    return null;
  }

  async function fetchYoutubeOembed(videoId) {
    try {
      const url =
        "https://www.youtube.com/oembed?url=" +
        encodeURIComponent("https://www.youtube.com/watch?v=" + videoId) +
        "&format=json";
      const data = await fetchJsonWithTimeout(url, 5000);
      return {
        videoId,
        id: "yt:" + videoId,
        title: data.title || "YouTube Video " + videoId,
        artist: data.author_name || "YouTube",
        duration: 0,
        source: "youtube"
      };
    } catch (_) {
      return {
        videoId,
        id: "yt:" + videoId,
        title: "YouTube Video (" + videoId + ")",
        artist: "YouTube",
        duration: 0,
        source: "youtube"
      };
    }
  }

  async function searchYoutube(query) {
    const q = String(query || "").trim();
    if (!q) return [];

    // 1. Jika user menempel link YouTube / Video ID langsung
    const directId = extractYoutubeId(q);
    if (directId) {
      const item = await fetchYoutubeOembed(directId);
      return [item];
    }

    // 2. Coba beberapa instance Invidious publik (CORS-enabled)
    const invidiousList = cfg.invidiousInstances || [];
    for (const host of invidiousList) {
      try {
        const url =
          host +
          "/api/v1/search?q=" +
          encodeURIComponent(q) +
          "&type=video&sort_by=relevance";
        const data = await fetchJsonWithTimeout(url, 6000);
        if (Array.isArray(data) && data.length > 0) {
          return data
            .filter((item) => item.type === "video" && item.videoId)
            .slice(0, 12)
            .map((item) => ({
              videoId: item.videoId,
              id: "yt:" + item.videoId,
              title: item.title || "Tanpa Judul",
              artist: item.author || "YouTube",
              duration: Number(item.lengthSeconds) || 0,
              source: "youtube"
            }));
        }
      } catch (_) {}
    }

    // 3. Fallback ke beberapa instance Piped publik
    const pipedList = cfg.pipedInstances || [];
    for (const host of pipedList) {
      try {
        const url =
          host +
          "/search?q=" +
          encodeURIComponent(q) +
          "&filter=music_songs";
        const data = await fetchJsonWithTimeout(url, 6500);
        const items = (data && data.items) || [];
        if (items.length > 0) {
          return items
            .map((item) => {
              const id = extractYoutubeId("https://youtube.com" + (item.url || ""));
              if (!id) return null;
              return {
                videoId: id,
                id: "yt:" + id,
                title: item.title || "Tanpa Judul",
                artist: item.uploaderName || "YouTube",
                duration: Number(item.duration) || 0,
                source: "youtube"
              };
            })
            .filter(Boolean)
            .slice(0, 12);
        }
      } catch (_) {}
    }

    throw new Error(
      "Server pencarian YouTube publik sedang sibuk. Coba tempel link URL / Video ID YouTube langsung."
    );
  }

  async function fetchLyrics(title, artist, durationSec) {
    // 1. Coba exact match /get jika title & artist tersedia
    if (title && artist) {
      try {
        const params = new URLSearchParams({
          track_name: title,
          artist_name: artist
        });
        if (durationSec && durationSec > 35) {
          params.set("duration", String(Math.round(durationSec)));
        }
        const exact = await fetchJsonWithTimeout(
          cfg.lrclibBase + "/get?" + params.toString(),
          6000
        );
        if (exact && (exact.syncedLyrics || exact.plainLyrics)) {
          return {
            synced: exact.syncedLyrics || null,
            plain: exact.plainLyrics || null
          };
        }
      } catch (_) {}
    }

    // 2. Fallback /search dengan query gabungan
    try {
      const q = [title, artist].filter(Boolean).join(" ").trim();
      if (!q) return { synced: null, plain: null };
      const list = await fetchJsonWithTimeout(
        cfg.lrclibBase + "/search?q=" + encodeURIComponent(q),
        7000
      );
      if (Array.isArray(list) && list.length > 0) {
        const bestSynced = list.find((item) => item.syncedLyrics);
        const chosen = bestSynced || list[0];
        return {
          synced: chosen.syncedLyrics || null,
          plain: chosen.plainLyrics || null
        };
      }
    } catch (_) {}

    return { synced: null, plain: null };
  }

  return {
    extractYoutubeId,
    fetchYoutubeOembed,
    searchYoutube,
    fetchLyrics
  };
})();
