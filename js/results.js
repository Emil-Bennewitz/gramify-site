(function () {
  var $ = function (id) { return document.getElementById(id); };
  var token = decodeURIComponent((location.hash || "").replace(/^#\/?/, "")).trim();
  window.addEventListener("hashchange", function () { location.reload(); });
  var status = $("status");

  function say(t) { status.textContent = t; status.hidden = false; $("content").hidden = true; }
  function a(href, text, cls, dl) {
    // downloads are plain links: the API answers ?download=1 with Content-Disposition: attachment
    var el = document.createElement("a"); el.href = dl ? href + (href.indexOf("?") < 0 ? "?" : "&") + "download=1" : href;
    el.textContent = text; el.className = cls || ""; el.rel = "noopener"; return el;
  }
  function absUrl(p) { return /^https?:/.test(p) ? p : GramifyAPI.url(p); }

  if (!token) return say("This link doesn't exist.");

  var timer = null;
  var unfinished = true;   // until the first answer we assume photos are still being edited
  function load() {
    GramifyAPI.results(token).then(show, function (e) {
      if (e.status === 404) { say(e.message && e.error !== "error" ? e.message : "This link doesn't exist."); schedule(false); }
      else if (e.status === 410) { say(e.message && e.error !== "error" ? e.message : "These results were deleted after 7 days."); schedule(false); }
      else {
        // network trouble / server error: keep what is on screen and try again later (while photos are still unfinished)
        if (!box.children.length) say(e.message);
        schedule(unfinished);
      }
    });
  }
  var box = $("photos");
  function schedule(unfinished) {
    clearTimeout(timer);
    if (unfinished) timer = setTimeout(load, 45000);
  }

  function show(r) {
    status.hidden = true; $("content").hidden = false;
    $("expires").textContent = "Available until " + r.expires + ".";
    var photos = r.photos || [];
    // rebuild only when something changed, so a slider the person is using is not reset every 45 s
    var sig = JSON.stringify(photos.map(function (p) { return [p.id, p.status]; }));
    if (sig !== box.getAttribute("data-sig")) {
      box.setAttribute("data-sig", sig); box.innerHTML = "";
      photos.forEach(function (p) { box.appendChild(photo(p)); });
    }
    unfinished = photos.some(function (p) { return p.status === "queued" || p.status === "running" || p.status === "waiting_limit"; });
    schedule(unfinished);
  }
  load();

  function photo(p) {
    var sec = document.createElement("section"); sec.className = "photo";
    var h = document.createElement("h2"); h.textContent = p.name; sec.appendChild(h);
    if (p.status !== "done" || !p.versions || !p.versions.length) {
      var f = document.createElement("div"); f.className = "failed";
      var busy = p.status === "queued" || p.status === "running" || p.status === "waiting_limit";
      f.textContent = busy ? "Still working on this photo. Check back on this page later."
                           : "This photo couldn't be edited; its credit was returned.";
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
