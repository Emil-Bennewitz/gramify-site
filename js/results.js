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
      else if (e.status === 410) { say(e.message && e.error !== "error" ? e.message : "These results have expired and were deleted."); schedule(false); }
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
    zipPhotos = photos;
    zipUi();
    unfinished = photos.some(function (p) { return p.status === "queued" || p.status === "running" || p.status === "waiting_limit"; });
    schedule(unfinished);
  }
  load();

  // ---- "Download everything (.zip)" ----
  var zipPhotos = [], zipBusy = false, zipMsg = "";
  function isDone(p) { return p.status === "done" && p.versions && p.versions.length; }
  function isBusy(p) { return p.status === "queued" || p.status === "running" || p.status === "waiting_limit"; }
  // same rule as the server's download names (cloudflare/src/helpers/results_view.ts)
  function stemOf(name) {
    var base = String(name || "photo").split(/[\\/]/).pop() || "photo";
    var dot = base.lastIndexOf(".");
    var raw = dot > 0 ? base.slice(0, dot) : base;
    return raw.replace(/[^\p{L}\p{N}_.\- ]/gu, "_").replace(/^[ .]+|[ .]+$/g, "") || "photo";
  }
  function zipEntries(photos) {
    var used = {}, out = [];
    photos.filter(isDone).forEach(function (p) {
      var stem = stemOf(p.name), n = 1, folder = stem;
      while (used[folder.toLowerCase()]) { n++; folder = stem + "_" + n; }
      used[folder.toLowerCase()] = true;
      var o = p.original || {};
      if (o.full) out.push({ photo: p.name, url: absUrl(o.full), path: folder + "/" + folder + "_original.jpg" });
      p.versions.forEach(function (v) {
        if (v.full) out.push({ photo: p.name, url: absUrl(v.full), path: folder + "/" + folder + "_gramify_" + v.id + ".jpg" });
      });
    });
    return out;
  }
  function zipUi() {
    var ready = zipPhotos.filter(isDone).length;
    $("zipbox").hidden = ready === 0;
    $("zipbtn").disabled = zipBusy;
    if (zipBusy) return;
    var waiting = zipPhotos.filter(isBusy).length;
    var note = waiting ? waiting + (waiting === 1 ? " photo is" : " photos are") + " still being edited and " + (waiting === 1 ? "is" : "are") + " not included." : "";
    $("zipnote").textContent = zipMsg || note;
  }
  function fetchFile(e) {
    function once() {
      return fetch(e.url).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      });
    }
    return once().catch(function () { return once(); });
  }
  function makeZip() {
    var entries = zipEntries(zipPhotos);
    if (!entries.length || zipBusy) return;
    var skipped = zipPhotos.filter(function (p) { return !isDone(p); }).length;
    zipBusy = true; zipMsg = ""; zipUi();
    var note = $("zipnote"), chunks = [], failed = null;
    note.textContent = "Packing 0 of " + entries.length + " files\u2026";
    var zip = new fflate.Zip(function (err, chunk) {
      if (err) { failed = failed || err; return; }
      chunks.push(chunk);
    });
    var i = 0;
    function next() {
      if (i >= entries.length) { zip.end(); return Promise.resolve(); }
      var e = entries[i];
      return fetchFile(e).then(function (buf) {
        var f = new fflate.ZipPassThrough(e.path);   // store only: JPEGs are already compressed
        zip.add(f); f.push(new Uint8Array(buf), true);
        i++; note.textContent = "Packing " + i + " of " + entries.length + " files\u2026";
        return next();
      }, function () {
        var err = new Error("Could not load " + e.path.split("/").pop()); err.photo = e.photo; throw err;
      });
    }
    next().then(function () {
      if (failed) throw failed;
      var url = URL.createObjectURL(new Blob(chunks, { type: "application/zip" }));
      var link = document.createElement("a"); link.href = url; link.download = "gramify_results.zip";
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      zipMsg = "Done: " + entries.length + " files in gramify_results.zip." +
        (skipped ? " " + skipped + (skipped === 1 ? " photo was" : " photos were") + " not included (not finished)." : "");
    }).catch(function (err) {
      try { zip.terminate(); } catch (x) { /* ignore */ }
      zipMsg = "Sorry, the download didn't work" + (err && err.photo ? " (problem with \u201c" + err.photo + "\u201d)" : "") + ". Please try again.";
    }).then(function () { zipBusy = false; zipUi(); });
  }
  $("zipbtn").onclick = makeZip;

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
