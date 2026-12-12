// Before/after slider. GramifySlider.create(beforeSrc, afterSrc, labels) -> {el, setAfter(src), setBefore(src)}
(function () {
  function create(beforeSrc, afterSrc, opts) {
    opts = opts || {};
    var el = document.createElement("div");
    el.className = "ba";
    el.innerHTML =
      '<img class="ba-img ba-after" alt="" draggable="false">' +
      '<img class="ba-img ba-before" alt="" draggable="false">' +
      '<span class="ba-tag ba-tag-l"></span><span class="ba-tag ba-tag-r"></span>' +
      '<div class="ba-handle" role="slider" tabindex="0" aria-label="Before and after" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span></span></div>';
    var after = el.querySelector(".ba-after");
    var before = el.querySelector(".ba-before");
        var handle = el.querySelector(".ba-handle");
    var tagL = el.querySelector(".ba-tag-l");
    var tagR = el.querySelector(".ba-tag-r");
    tagL.textContent = opts.beforeLabel || "Original";
    tagR.textContent = opts.afterLabel || "Edited";
    after.alt = opts.afterAlt || "Edited version";
    before.alt = opts.beforeAlt || "Original";
    before.src = beforeSrc;
    after.src = afterSrc;
    if (opts.onError) { before.addEventListener("error", opts.onError); after.addEventListener("error", opts.onError); }

    after.addEventListener("load", function () {
      if (!after.naturalWidth) return;
      el.style.aspectRatio = after.naturalWidth + " / " + after.naturalHeight;
      // tall (portrait) photos: cap the height at ~72% of the screen so the page below stays reachable
      el.style.maxWidth = "calc(72vh * " + (after.naturalWidth / after.naturalHeight).toFixed(4) + ")";
    });
    var pos = 50;
    function set(p) {
      pos = Math.max(0, Math.min(100, p));
      before.style.clipPath = "inset(0 " + (100 - pos) + "% 0 0)";
      handle.style.left = pos + "%";
      handle.setAttribute("aria-valuenow", Math.round(pos));
    }
    function fromEvent(e) {
      var r = el.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 100);
    }
    var dragging = false;
    el.addEventListener("pointerdown", function (e) {
      dragging = true;
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      fromEvent(e);
      e.preventDefault();
    });
    el.addEventListener("pointermove", function (e) { if (dragging) fromEvent(e); });
    function stop() { dragging = false; }
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    handle.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { set(pos - 5); e.preventDefault(); }
      else if (e.key === "ArrowRight") { set(pos + 5); e.preventDefault(); }
    });
    set(50);

    return {
      el: el,
      setAfter: function (src, label) { after.src = src; if (label) tagR.textContent = label; },
      setBefore: function (src, label) { before.src = src; if (label) tagL.textContent = label; }
    };
  }
  window.GramifySlider = { create: create };
})();
