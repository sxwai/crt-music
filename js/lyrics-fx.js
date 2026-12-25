window.CRTPlayer = window.CRTPlayer || {};

CRTPlayer.LyricsFX = (function () {
  function renderIdle(container, title, subtitle) {
    container.dataset.lastAnim = "idle";
    container.dataset.lastText = title || "";
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.textContent = title || "READY_";
    if (subtitle) {
      const sub = document.createElement("span");
      sub.className = "lyric-idle-sub";
      sub.textContent = subtitle;
      wrap.appendChild(sub);
    }
    container.appendChild(wrap);
  }

  function render(container, text, animMode, progress, isNewLine) {
    if (!text) {
      container.innerHTML = "";
      container.dataset.lastAnim = "";
      container.dataset.lastText = "";
      return;
    }

    const p = Math.max(0, Math.min(1, progress || 0));
    const modeChanged = container.dataset.lastAnim !== animMode;
    const textChanged = container.dataset.lastText !== text;
    const shouldRebuild = isNewLine || modeChanged || textChanged;

    // MODE 1: TYPE (update jumlah karakter per progres)
    if (animMode === "type") {
      const revealRatio = Math.min(1, p * 1.4);
      const count = Math.max(1, Math.ceil(text.length * revealRatio));
      const shown = text.slice(0, count);

      if (shouldRebuild || !container.firstChild || !container.firstChild.classList?.contains("anim-type")) {
        container.dataset.lastAnim = animMode;
        container.dataset.lastText = text;
        const span = document.createElement("span");
        span.className = "anim-type";
        span.appendChild(document.createTextNode(shown));
        const cur = document.createElement("span");
        cur.className = "cursor-block";
        cur.textContent = "█";
        span.appendChild(cur);
        container.innerHTML = "";
        container.appendChild(span);
      } else {
        const textNode = container.firstChild.firstChild;
        if (textNode && textNode.nodeType === Node.TEXT_NODE && textNode.nodeValue !== shown) {
          textNode.nodeValue = shown;
        }
      }
      return;
    }

    // MODE 4: KARAOKE (update CSS variable --karaoke-p secara halus)
    if (animMode === "karaoke") {
      if (!shouldRebuild && container.firstChild && container.firstChild.classList?.contains("anim-karaoke")) {
        container.firstChild.style.setProperty("--karaoke-p", (p * 100).toFixed(1) + "%");
        return;
      }
      container.dataset.lastAnim = animMode;
      container.dataset.lastText = text;
      const span = document.createElement("span");
      span.className = "anim-karaoke";
      span.textContent = text;
      span.style.setProperty("--karaoke-p", (p * 100).toFixed(1) + "%");
      container.innerHTML = "";
      container.appendChild(span);
      return;
    }

    // Untuk animasi berbasis masuk baris, rebuild hanya saat baris atau mode berubah
    if (!shouldRebuild) {
      return;
    }

    container.dataset.lastAnim = animMode;
    container.dataset.lastText = text;
    container.innerHTML = "";

    if (animMode === "glitch") {
      const span = document.createElement("span");
      span.className = "anim-glitch is-entering";
      span.setAttribute("data-text", text);
      span.textContent = text;
      container.appendChild(span);
      return;
    }

    if (animMode === "wave") {
      const wrap = document.createElement("span");
      wrap.className = "anim-wave";
      Array.from(text).forEach((ch, idx) => {
        const c = document.createElement("span");
        c.className = "wave-char";
        c.style.setProperty("--i", String(idx));
        c.textContent = ch === " " ? "\u00A0" : ch;
        wrap.appendChild(c);
      });
      container.appendChild(wrap);
      return;
    }

    if (animMode === "bounce") {
      const wrap = document.createElement("span");
      wrap.className = "anim-bounce";
      text.split(/\s+/).forEach((word, idx) => {
        const w = document.createElement("span");
        w.className = "bounce-word";
        w.style.setProperty("--i", String(idx));
        w.textContent = word;
        wrap.appendChild(w);
      });
      container.appendChild(wrap);
      return;
    }

    // Default / MODE 6: SLIDE
    const slideSpan = document.createElement("span");
    slideSpan.className = "anim-slide";
    slideSpan.textContent = text;
    container.appendChild(slideSpan);
  }

  return { render, renderIdle };
})();
