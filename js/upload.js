(function () {
  var MAX = 80 * 1024 * 1024;
  var EXT = ["jpg","jpeg","png","heic","heif","dng","cr2","cr3","nef","arw","orf","rw2","raf","pef","srw"];
  var $ = function (id) { return document.getElementById(id); };
  var files = [];
  var offline = false;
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

  // --- health
  // checked on load and again every 15 s, so a page opened while the editor was off recovers by itself
  function checkHealth() {
    GramifyAPI.health().then(function (h) {
      offline = false; $("offline").hidden = true;
      $("paused").hidden = !(h && h.worker === false);   // do not block submit: photos wait in the queue
      update();
    }, function () {
      offline = true; $("offline").hidden = false; update();
    });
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
  function render() {
    var ul = $("files"); ul.innerHTML = "";
    files.forEach(function (it, i) {
      var li = document.createElement("li");
      var nm = document.createElement("span"); nm.className = "nm"; nm.textContent = it.name;
      var sz = document.createElement("span"); sz.className = it.problem ? "bad" : "sz"; sz.textContent = it.problem || fmt(it.size);
      var b = document.createElement("button"); b.type = "button"; b.textContent = "\u00d7";
      b.setAttribute("aria-label", "Remove " + it.name);
      b.onclick = function () { files.splice(i, 1); render(); };
      li.appendChild(nm); li.appendChild(sz); li.appendChild(b); ul.appendChild(li);
    });
    update();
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
  try {
    var saved = localStorage.getItem("gramify_code");
    if (saved) { codeEl.value = saved; $("remember").checked = true; checkCode(); }
  } catch (e) {}

  // --- submit
  function validFiles() { return files.length > 0 && files.every(function (f) { return !f.problem; }); }
  function update() {
    $("submit").disabled = offline || uploading || !validFiles();
    // say why the button is grey
    var why = "";
    if (uploading) why = "";
    else if (offline) why = "Can't send right now: the editor is offline. This page checks again every 15 seconds.";
    else if (!files.length) why = "Add at least one photo to send.";
    else if (!validFiles()) why = "Remove the photos marked in red first.";
    $("why").textContent = why; $("why").hidden = !why;
  }
  function showMsg(t) { var m = $("msg"); m.textContent = t; m.hidden = !t; }

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    showMsg("");
    var email = $("email").value.trim(), code = normCode();
    if (!validFiles()) return showMsg("Please choose at least one photo (remove any marked in red).");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return showMsg("Please enter a valid email address.");
    if (!CODE_RE.test(code)) return showMsg("Please enter your code (GRM-XXXX-XXXX-XXXX).");
    try {
      if ($("remember").checked) localStorage.setItem("gramify_code", code); else localStorage.removeItem("gramify_code");
    } catch (x) {}

    var fd = new FormData();
    fd.append("email", email); fd.append("wish", $("wish").value.trim());
    files.forEach(function (it) { fd.append("photos", it.file, it.name); });

    var xhr = new XMLHttpRequest();
    var bar = $("progress"), fill = bar.firstElementChild;
    uploading = true; update(); bar.hidden = false; fill.style.width = "0";
    $("submit").textContent = "Uploading\u2026";
    xhr.upload.onprogress = function (ev) { if (ev.lengthComputable) fill.style.width = (ev.loaded / ev.total * 100) + "%"; };
    function fail(msg) {
      uploading = false; bar.hidden = true; $("submit").textContent = "Send photos"; update(); showMsg(msg);
    }
    xhr.onerror = function () { fail("The upload didn't go through. Check your connection and try again."); };
    xhr.onabort = xhr.onerror;
    xhr.onload = function () {
      var body = null; try { body = JSON.parse(xhr.responseText); } catch (x) {}
      if (xhr.status >= 200 && xhr.status < 300 && body && body.ok) {
        $("form").hidden = true;
        var n = body.photos, m = body.eta_minutes;
        var t = "Got it \u2014 " + n + (n === 1 ? " photo" : " photos") + ". Ready in about " + m + " minutes. We'll also email the link to ";
        var p = $("done-text"); p.textContent = ""; p.appendChild(document.createTextNode(t));
        var b = document.createElement("b"); b.textContent = email; p.appendChild(b);
        p.appendChild(document.createTextNode(" (while gramify is in testing, that email goes to the developer, who forwards it)."));
        if (body.results_token) {
          var url = new URL("results.html#" + body.results_token, location.href).href;
          $("done-url").value = url; $("done-open").href = url; $("done-link").hidden = false;
          $("done-copy").onclick = function () {
            var done = function () { $("done-copy").textContent = "Copied"; };
            if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { $("done-url").select(); });
            else { $("done-url").select(); document.execCommand("copy"); done(); }
          };
        }
        $("done-credits").textContent = body.credits_left + (body.credits_left === 1 ? " credit left." : " credits left.");
        $("done").hidden = false; $("done").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      var err = GramifyAPI.toError(xhr.status, body);
      var msg = err.message;
      if (err.error === "bad_file" && err.file && msg.indexOf(err.file) < 0) msg = err.file + ": " + msg;
      fail(msg);
    };
    xhr.open("POST", GramifyAPI.url("/api/orders"));
    xhr.setRequestHeader("X-Gramify-Code", code);   // checked before the server unpacks the photos
    xhr.send(fd);
  });

  update();
})();
