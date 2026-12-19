(function () {
  var MAX = 80 * 1024 * 1024, MAX_TOTAL = 600 * 1024 * 1024, MAX_COUNT = 20;
  // RAW list = website/shared/raw_extensions.json (a test checks they agree); plain formats are listed after it.
  var RAW_EXT = ["dng","cr2","cr3","nef","arw","raf","orf","rw2"];
  var EXT = ["jpg","jpeg","png","heic","heif"].concat(RAW_EXT);
  var $ = function (id) { return document.getElementById(id); };
  var files = [];
  var uploading = false;

  // --- example slider: hidden unless both images load
  (function () {
    var holder = $("example-slider"), fig = $("example");
    var failed = false;
    var s = GramifySlider.create("img/example_original.jpg", "img/example_C.jpg", {
      beforeLabel: "Original", afterLabel: "Edited",
      onError: function () { failed = true; fig.hidden = true; }
    });
    holder.appendChild(s.el);
    var ok = 0;
    [s.el.querySelector(".ba-before"), s.el.querySelector(".ba-after")].forEach(function (im) {
      im.addEventListener("load", function () { if (++ok === 2 && !failed) fig.hidden = false; });
    });
  })();

  // --- health: only informs; sending is never blocked because the editor is offline (photos wait in the mailbox)
  function checkHealth() {
    GramifyAPI.health().then(function () { $("offline").hidden = true; },
                             function () { $("offline").hidden = false; });
  }
  checkHealth();
  setInterval(function () { if (!uploading) checkHealth(); }, 15000);

  // --- files
  function fmt(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function ext(name) { var i = name.lastIndexOf("."); return i < 0 ? "" : name.slice(i + 1).toLowerCase(); }
  function addFiles(list) {
    Array.prototype.forEach.call(list, function (f) {
      if (files.some(function (x) { return x.name === f.name && x.size === f.size; })) return;
      var problem = null;
      if (EXT.indexOf(ext(f.name)) < 0) problem = "Unsupported file type";
      else if (f.size > MAX) problem = "Larger than 80 MB";
      files.push({ file: f, name: f.name, size: f.size, problem: problem });
    });
    render();
  }

  // --- thumbnails: made in the browser from the local file, one at a time (a decoded 12 MP photo takes ~50 MB).
  // Each entry owns its tile (it.thumb), so removing or re-rendering rows can't mix them up or decode twice.
  var THUMB_PX = 156;   // 52 px shown, sharp on 3x phone screens
  var thumbBusy = false;
  function thumbTile(it) {
    var t = document.createElement("span"); t.className = "th";
    t.setAttribute("aria-hidden", "true");   // decorative: the file name is right next to it
    it.thumb = t;
    if (it.problem || RAW_EXT.indexOf(ext(it.name)) >= 0) thumbLabel(it); else it.needsThumb = true;
    return t;
  }
  function thumbLabel(it) {
    var e = ext(it.name);
    it.thumb.textContent = e && e.length <= 4 ? e.toUpperCase() : "FILE";
  }
  function drawThumb(src, w, h) {   // centre square, like object-fit: cover
    if (!w || !h) throw new Error("empty image");
    var c = document.createElement("canvas"), side = Math.min(w, h);
    c.width = c.height = THUMB_PX;
    var g = c.getContext("2d"); g.imageSmoothingQuality = "high";
    g.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, THUMB_PX, THUMB_PX);
    return c;
  }
  function thumbFromBitmap(file) {
    if (!window.createImageBitmap) return Promise.reject();
    // only the width is given, so the proportions stay; from-image = turn the photo as its EXIF data says
    return createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: THUMB_PX * 2, resizeQuality: "medium" }).then(function (bmp) {
      try { return drawThumb(bmp, bmp.width, bmp.height); } finally { bmp.close(); }
    });
  }
  function thumbFromImg(file) {   // browsers without createImageBitmap or its options
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      function end() { im.onload = im.onerror = null; URL.revokeObjectURL(url); im.removeAttribute("src"); }
      im.onload = function () {
        try { resolve(drawThumb(im, im.naturalWidth, im.naturalHeight)); } catch (e) { reject(e); }
        end();
      };
      im.onerror = function () { end(); reject(); };
      im.src = url;
    });
  }
  function nextThumb() {
    if (thumbBusy) return;
    var it = files.filter(function (x) { return x.needsThumb; })[0];   // removed photos are no longer in the list
    if (!it) return;
    thumbBusy = true; it.needsThumb = false;
    thumbFromBitmap(it.file).catch(function () { return thumbFromImg(it.file); })
      .then(function (c) { it.thumb.appendChild(c); }, function () { thumbLabel(it); })   // e.g. HEIC outside Safari
      .then(function () { thumbBusy = false; setTimeout(nextThumb, 0); });
  }

  function render() {
    var ul = $("files"); ul.innerHTML = "";
    files.forEach(function (it, i) {
      var li = document.createElement("li");
      var nm = document.createElement("span"); nm.className = "nm"; nm.textContent = it.name;
      var sz = document.createElement("span"); sz.className = it.problem ? "bad" : "sz"; sz.textContent = it.problem || fmt(it.size);
      var b = document.createElement("button"); b.type = "button"; b.textContent = "\u00d7";
      b.setAttribute("aria-label", "Remove " + it.name);
      b.onclick = function () { files.splice(i, 1); render(); };
      li.appendChild(it.thumb || thumbTile(it)); li.appendChild(nm); li.appendChild(sz); li.appendChild(b); ul.appendChild(li);
    });
    update();
    nextThumb();
  }
  $("choose").onclick = function () { $("file").click(); };
  $("file").onchange = function () { addFiles(this.files); this.value = ""; };
  var drop = $("drop");
  ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { if (e.dataTransfer) addFiles(e.dataTransfer.files); });

  // --- wish counter
  $("wish").addEventListener("input", function () { $("count").textContent = this.value.length + " / 300"; });

  // --- code
  var codeEl = $("code"), credEl = $("credits");
  var creditsOk = null; // null unknown, number = credits
  function normCode() { var v = codeEl.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""); codeEl.value = v; return v; }
  var CODE_RE = /^GRM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
  var timer = null, seq = 0;
  function checkCode() {
    var v = normCode();
    creditsOk = null; credEl.textContent = ""; credEl.className = "credits";
    update();
    if (!CODE_RE.test(v)) return;
    var my = ++seq;
    GramifyAPI.credits(v).then(function (r) {
      if (my !== seq) return;
      creditsOk = r.credits;
      credEl.textContent = r.credits + (r.credits === 1 ? " credit left" : " credits left");
      credEl.className = "credits ok"; update();
    }, function (e) {
      if (my !== seq) return;
      credEl.textContent = e.message; credEl.className = "credits bad";
    });
  }
  codeEl.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(checkCode, 300); update(); });

  // --- public code (first come, first served): show how many credits are left, hide when used up
  (function () {
    var box = $("trycode"); if (!box) return;
    var pub = box.getAttribute("data-code");
    GramifyAPI.credits(pub).then(function (r) {
      if (!r.credits) { box.hidden = true; return; }
      var s = $("publeft"); s.className = "left";
      s.textContent = r.credits + (r.credits === 1 ? " photo left." : " photos left.");
    }, function () { box.hidden = true; });
    $("usepub").onclick = function () { codeEl.value = pub; $("remember").checked = false; checkCode(); update(); };
  })();
  try {
    var saved = localStorage.getItem("gramify_code");
    if (saved) { codeEl.value = saved; $("remember").checked = true; checkCode(); }
  } catch (e) {}

  // --- submit
  function validFiles() { return files.length > 0 && files.every(function (f) { return !f.problem; }); }
  function totalSize() { return files.reduce(function (n, f) { return n + f.size; }, 0); }
  function limitProblem() {
    if (files.length > MAX_COUNT) return "You can send up to " + MAX_COUNT + " photos at a time. Please remove " + (files.length - MAX_COUNT) + ".";
    if (totalSize() > MAX_TOTAL) return "That's " + fmt(totalSize()) + " in total; the limit is 600 MB per order. Please remove a few photos.";
    if (typeof creditsOk === "number" && creditsOk < files.length)
      return "You have " + creditsOk + (creditsOk === 1 ? " credit" : " credits") + " but selected " + files.length + " photos. Remove photos or ask for more credits.";
    return "";
  }
  function update() {
    $("submit").disabled = uploading || !validFiles();
    var why = "";
    if (uploading) why = "";
    else if (!files.length) why = "Add at least one photo to send.";
    else if (!validFiles()) why = "Remove the photos marked in red first.";
    else why = limitProblem();
    $("why").textContent = why; $("why").hidden = !why;
  }
  function showMsg(t) { var m = $("msg"); m.textContent = t; m.hidden = !t; }

  // PUT one file with per-file progress; retried up to 3 times (network errors and 5xx)
  function putFile(order, token, slot, it, onProgress, tries) {
    tries = tries || 1;
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.upload.onprogress = function (ev) { if (ev.lengthComputable) onProgress(ev.loaded); };
      function failed(err) {
        if (tries < 3 && (!err || err.status === 0 || err.status >= 500)) {
          setTimeout(function () { putFile(order, token, slot, it, onProgress, tries + 1).then(resolve, reject); }, 400 * tries);
        } else reject(err || GramifyAPI.toError(0, null));
      }
      xhr.onerror = xhr.onabort = xhr.ontimeout = function () { failed({ status: 0, error: "offline", message: "The upload didn't go through. Check your connection and try again." }); };
      xhr.onload = function () {
        var body = null; try { body = JSON.parse(xhr.responseText); } catch (x) {}
        if (xhr.status >= 200 && xhr.status < 300 && body && body.ok) { onProgress(it.size); return resolve(body); }
        var err = GramifyAPI.toError(xhr.status, body);
        err.message = it.name + ": " + err.message;
        failed(err);
      };
      xhr.open("PUT", GramifyAPI.url("/api/orders/" + encodeURIComponent(order) + "/photos/" + slot));
      xhr.setRequestHeader("X-Upload-Token", token);
      xhr.send(it.file);
    });
  }

  function showDone(body, email) {
    $("form").hidden = true;
    var n = body.photos;
    var p = $("done-text"); p.textContent = "";
    p.appendChild(document.createTextNode("Got it \u2014 " + n + (n === 1 ? " photo" : " photos") + ". " + (body.eta_text || "Usually ready within a day") .replace(/\.?$/, ".") + " We've emailed a confirmation to "));
    var b = document.createElement("b"); b.textContent = email; p.appendChild(b);
    p.appendChild(document.createTextNode("."));
    if (body.results_url) {
      var url = body.results_url;
      $("done-url").value = url; $("done-open").href = url; $("done-link").hidden = false;
      $("done-copy").onclick = function () {
        var done = function () { $("done-copy").textContent = "Copied"; };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { $("done-url").select(); });
        else { $("done-url").select(); document.execCommand("copy"); done(); }
      };
    }
    $("done-credits").textContent = body.credits_left + (body.credits_left === 1 ? " credit left." : " credits left.");
    $("done").hidden = false; $("done").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    showMsg("");
    var email = $("email").value.trim(), code = normCode();
    if (!files.length) return showMsg("Please choose at least one photo.");
    if (!validFiles()) return showMsg("Please remove the photos marked in red.");
    var lp = limitProblem(); if (lp) return showMsg(lp);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return showMsg("Please enter a valid email address.");
    if (!CODE_RE.test(code)) return showMsg("Please enter your code (GRM-XXXX-XXXX-XXXX).");
    try {
      if ($("remember").checked) localStorage.setItem("gramify_code", code); else localStorage.removeItem("gramify_code");
    } catch (x) {}

    var bar = $("progress"), fill = bar.firstElementChild, sent = $("sent");
    uploading = true; update(); bar.hidden = false; fill.style.width = "0";
    $("submit").textContent = "Uploading\u2026";
    function fail(err) {
      uploading = false; bar.hidden = true; sent.hidden = true; $("submit").textContent = "Send photos"; update();
      showMsg(err && err.message || "Something went wrong. Please try again.");
    }

    var batch = files.slice(), total = batch.reduce(function (n, f) { return n + f.size; }, 0) || 1;
    GramifyAPI.createOrder(code, { email: email, wish: $("wish").value.trim(), photos: batch.map(function (f) { return { name: f.name, size: f.size }; }) })
      .then(function (o) {
        var done = 0, doneBytes = 0;
        function show(cur) {
          fill.style.width = ((doneBytes + cur) / total * 100) + "%";
          sent.textContent = done + " of " + batch.length + " sent"; sent.hidden = false;
        }
        show(0);
        var chain = Promise.resolve();
        batch.forEach(function (it, i) {
          chain = chain.then(function () {
            return putFile(o.order, o.upload_token, o.slots ? o.slots[i] : i, it, show).then(function () { done++; doneBytes += it.size; show(0); });
          });
        });
        return chain.then(function () { return GramifyAPI.commit(o.order, o.upload_token); });
      })
      .then(function (body) { uploading = false; showDone(body, email); }, fail);
  });

  update();
})();
