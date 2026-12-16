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

  function request(method, path, json, headers) {
    var opts = { method: method, headers: headers || {} };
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
      throw { status: 0, error: "offline", message: "Can't reach gramify right now. Please check your connection and try again." };
    });
  }

  window.GramifyAPI = {
    url: url,
    health: function () { return request("GET", "/api/health"); },
    credits: function (code) { return request("POST", "/api/credits", { code: code }); },
    createOrder: function (code, body) { return request("POST", "/api/orders", body, { "X-Gramify-Code": code }); },
    commit: function (order, token) { return request("POST", "/api/orders/" + encodeURIComponent(order) + "/commit", undefined, { "X-Upload-Token": token }); },
    results: function (token) { return request("GET", "/api/results/" + encodeURIComponent(token)); },
    toError: toError
  };
})();
