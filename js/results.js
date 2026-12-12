(function () {
  var $ = function (id) { return document.getElementById(id); };
  var token = decodeURIComponent((location.hash || "").replace(/^#\/?/, "")).trim();
  window.addEventListener("hashchange", function () { location.reload(); });
  var status = $("status");

  function say(t) { status.textContent = t; status.hidden = false; $("content").hidden = true; }
  function a(href, text, cls, dl) {
    var el = document.createElement("a"); el.href = href; el.textContent = text; el.className = cls || "";
    if (dl) el.setAttribute("download", ""); el.rel = "noopener"; return el;
  }
  function absUrl(p) { return /^https?:/.test(p) ? p : GramifyAPI.url(p); }

  if (!token) return say("This link doesn't exist.");

  GramifyAPI.results(token).then(show, function (e) {
    if (e.status === 404) say("This link doesn't exist.");
    else if (e.status === 410) say("These results were deleted after 7 days.");
    else say(e.message);
  });

  function show(r) {
    status.hidden = true; $("content").hidden = false;
    $("expires").textContent = "Available until " + r.expires + ".";
    var box = $("photos");
    (r.photos || []).forEach(function (p) { box.appendChild(photo(p)); });
  }

  function photo(p) {
    var sec = document.createElement("section"); sec.className = "photo";
    var h = document.createElement("h2"); h.textContent = p.name; sec.appendChild(h);
    if (p.status !== "done" || !p.versions || !p.versions.length) {
      var f = document.createElement("div"); f.className = "failed";
      var busy = p.status === "queued" || p.status === "running" || p.status === "waiting_limit";
      f.textContent = busy ? "Still working on this photo. Check back later, we'll also email you."
                           : "We couldn't edit this photo. Its credit was refunded. Sorry about that.";
      sec.appendChild(f); return sec;
    }
    var orig = p.original || {};
    var slider = GramifySlider.create(absUrl(orig.preview || orig.full), absUrl(p.versions[0].preview), { beforeLabel: "Original", afterLabel: "Version " + p.versions[0].id });
    var tabs = document.createElement("div"); tabs.className = "tabs"; tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", "Choose a version");
    var vname = document.createElement("p"); vname.className = "vname";
    var aim = document.createElement("p"); aim.className = "aim";
    var dl = document.createElement("div"); dl.className = "dl";
    var btns = [];

    function select(key) {
      btns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.key === key ? "true" : "false"); });
      dl.innerHTML = "";
      if (key === "O") {
        slider.setAfter(absUrl(orig.preview || orig.full), "Original");
        vname.textContent = "Original"; aim.textContent = "Your photo as you sent it.";
        if (orig.full) dl.appendChild(a(absUrl(orig.full), "Download original", "btn ghost", true));
        return;
      }
      var v = p.versions.filter(function (x) { return x.id === key; })[0];
      slider.setAfter(absUrl(v.preview), "Version " + v.id);
      vname.textContent = v.name || ("Version " + v.id);
      aim.textContent = v.aim || "";
      dl.appendChild(a(absUrl(v.full), "Download version " + v.id, "btn", true));
      if (orig.full) dl.appendChild(a(absUrl(orig.full), "Download original", "btn ghost", true));
    }

    var keys = [["O", "Original"]].concat(p.versions.map(function (v) { return [v.id, v.id]; }));
    keys.forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.className = "tab"; b.dataset.key = k[0];
      b.appendChild(document.createTextNode(k[0] === "O" ? "Original" : "Version " + k[0]));
      if (k[0] === p.suggested) { var s = document.createElement("span"); s.className = "badge"; s.textContent = "Suggested"; b.appendChild(s); }
      b.onclick = function () { select(k[0]); };
      btns.push(b); tabs.appendChild(b);
    });

    sec.appendChild(slider.el); sec.appendChild(tabs); sec.appendChild(vname); sec.appendChild(aim); sec.appendChild(dl);
    var start = p.versions.some(function (v) { return v.id === p.suggested; }) ? p.suggested : p.versions[0].id;
    select(start);
    return sec;
  }
})();
