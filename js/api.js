(function () {
  var base = (window.GRAMIFY && window.GRAMIFY.API_BASE || "").replace(/\/+$/, "");

  function url(path) { return base + path; }

  // Turn a failed response into {status, error, message}.
  function toError(status, body) {
    body = body || {};
    return {
      status: status,
      error: body.error || "error",
      message: body.message || "Something went wrong. Please try again.",
      file: body.file || null
    };
  }

  function request(method, path, json) {
    var opts = { method: method, headers: {} };
    if (json !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(json);
    }
    return fetch(url(path), opts).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (body) {
        if (!r.ok) throw toError(r.status, body);
        return body;
      });
    }, function () {
      throw { status: 0, error: "offline", message: "Can't reach the editor right now. Please try again later." };
    });
  }

  window.GramifyAPI = {
    url: url,
    health: function () { return request("GET", "/api/health"); },
    credits: function (code) { return request("POST", "/api/credits", { code: code }); },
    results: function (token) { return request("GET", "/api/results/" + encodeURIComponent(token)); },
    toError: toError
  };
})();
