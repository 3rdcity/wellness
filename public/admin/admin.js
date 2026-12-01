/* WWL admin panel. Vanilla JS, no build step.
 * Talks to /api/admin/*, /api/upload and /api/auth/* (Netlify Functions). */
(function () {
  "use strict";

  // ---------- tiny DOM helper (text is always set as text, never HTML) ----------

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "style") el.setAttribute("style", v);
        else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "value") el.value = v;
        else if (k === "checked") el.checked = Boolean(v);
        else if (k === "html") el.innerHTML = v; // only ever used with static icon SVG
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) return c.forEach(function (x) { append(el, x); });
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  var ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    posts: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    recipes: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 4c0 2 2 2 2 4M14 4c0 2 2 2 2 4"/>',
    directory: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5.5 5.5 0 0 1 3.5 6"/>',
    messages: '<path d="M3 5h18v12H8l-5 4z"/>',
    nav: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    out: '<path d="M14 4h6v16h-6M10 8l-4 4 4 4M6 12h10"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  };
  function icon(name) {
    return h("span", {
      "aria-hidden": "true",
      style: "display:inline-flex",
      html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">' + ICONS[name] + "</svg>",
    });
  }

  function toast(msg, isError) {
    var t = h("div", { class: "toast" + (isError ? " error" : "") }, msg);
    document.getElementById("toasts").appendChild(t);
    setTimeout(function () { t.remove(); }, isError ? 6000 : 3000);
  }

  function fmtDate(iso, withTime) {
    if (!iso) return "";
    var d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
    if (isNaN(d)) return "";
    var opts = { day: "numeric", month: "short", year: "numeric" };
    if (withTime) { opts.hour = "2-digit"; opts.minute = "2-digit"; }
    return d.toLocaleString("en-GB", opts);
  }
  function relTime(iso) {
    var d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 86400 * 7) return Math.floor(s / 86400) + " d ago";
    return fmtDate(iso);
  }
  function slugify(t) {
    return String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  // ---------- API ----------

  function api(method, path, body) {
    var opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json", "X-WWL-Admin": "1" } };
    if (body instanceof FormData) opts.body = body;
    else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers["Content-Type"] = "application/json"; }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && path.indexOf("/api/auth/") !== 0) { state.admin = false; dirty = false; renderLogin("Your session ended. Please sign in again."); }
        if (!r.ok) { var e = new Error(data.error || "Request failed (" + r.status + ")"); e.status = r.status; throw e; }
        return data;
      });
    });
  }
  function fail(err) { toast(err.message || "Something went wrong.", true); }

  // ---------- state & routing ----------

  var state = { admin: false, unread: 0 };
  var dirty = false;
  var app = document.getElementById("app");
  var lastHash = location.hash;

  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("hashchange", function () {
    if (dirty && !confirm("You have unsaved changes. Leave this page without saving?")) {
      history.replaceState(null, "", lastHash || "#/");
      return;
    }
    dirty = false;
    lastHash = location.hash;
    route();
  });
  function go(hash, replace) {
    dirty = false;
    if (replace) { history.replaceState(null, "", hash); lastHash = hash; route(); }
    else location.hash = hash;
  }
  function markDirty() { runPreviews(); dirty = true; var s = document.querySelector(".savebar .status-text"); if (s) s.textContent = "Unsaved changes"; }

  var SECTIONS = [
    { id: "", label: "Dashboard", icon: "home" },
    { id: "posts", label: "Posts", icon: "posts" },
    { id: "recipes", label: "Recipes", icon: "recipes" },
    { id: "directory", label: "Directory", icon: "directory" },
    { id: "messages", label: "Messages", icon: "messages" },
    { id: "navigation", label: "Navigation", icon: "nav" },
    { id: "seo", label: "SEO", icon: "search" },
  ];

  function shell(active) {
    function links(cls) {
      return SECTIONS.map(function (s) {
        return h("a", { href: "#/" + s.id, "aria-current": s.id === active ? "page" : null, class: cls },
          cls ? null : icon(s.icon), s.label,
          s.id === "messages" && state.unread ? h("span", { class: "badge", "aria-label": state.unread + " unread" }, state.unread) : null);
      });
    }
    var main = h("main", { class: "main", id: "main" });
    var side = h("aside", { class: "side" },
      h("div", { class: "side-brand" }, h("img", { src: "/images/logo.png", alt: "Wellness Without Limits" })),
      h("nav", { "aria-label": "Admin sections" }, links()),
      h("div", { class: "side-foot" },
        h("a", { href: "/", target: "_blank", rel: "noopener" }, icon("ext"), "View website"),
        h("button", { type: "button", onclick: logout }, icon("out"), "Sign out")));
    var mobile = h("div", { class: "mobile-bar" },
      h("div", { class: "top" },
        h("img", { src: "/images/logo.png", alt: "Wellness Without Limits" }),
        h("div", { style: "display:flex;gap:8px" },
          h("a", { href: "/", target: "_blank", rel: "noopener", style: "color:#CFE3DD;font-size:13px;align-self:center;padding:0 6px" }, "Site"),
          h("button", { type: "button", onclick: logout }, "Sign out"))),
      h("nav", { "aria-label": "Admin sections" }, links("m")));
    clear(app).appendChild(h("div", { class: "shell" }, side, h("div", { style: "min-width:0" }, mobile, main)));
    var cur = mobile.querySelector('[aria-current="page"]');
    if (cur) cur.scrollIntoView({ block: "nearest", inline: "center" });
    return main;
  }

  function pageHead(title, eyebrow, actions) {
    return h("div", { class: "page-head" },
      h("div", null, eyebrow ? h("span", { class: "eyebrow" }, eyebrow) : null, h("h1", null, title)),
      actions ? h("div", { class: "actions" }, actions) : null);
  }

  function route() {
    if (!state.admin) return;
    previewUpdaters = [];
    var parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    var section = parts[0] || "";
    var id = parts[1] ? decodeURIComponent(parts[1]) : null;
    var main = shell(section);
    window.scrollTo(0, 0);
    if (section === "") return viewDashboard(main);
    if (TYPES[section]) return id ? viewEditor(main, section, id) : viewList(main, section);
    if (section === "messages") return viewMessages(main, id);
    if (section === "navigation") return viewNav(main);
    if (section === "seo") return viewSeo(main);
    main.appendChild(h("div", { class: "empty" }, h("strong", null, "Page not found"), h("a", { href: "#/" }, "Back to the dashboard")));
  }

  function refreshUnread() {
    return api("GET", "/api/admin/summary").then(function (s) {
      state.unread = s.messages.unread;
      document.querySelectorAll('a[href="#/messages"]').forEach(function (a) {
        var b = a.querySelector(".badge");
        if (state.unread) {
          if (!b) { b = h("span", { class: "badge" }); a.appendChild(b); }
          b.textContent = state.unread;
          b.setAttribute("aria-label", state.unread + " unread");
        } else if (b) b.remove();
      });
      return s;
    });
  }

  // ---------- auth ----------

  function renderLogin(notice, configured) {
    var pw = h("input", { class: "input", id: "pw", type: "password", autocomplete: "current-password", required: true });
    var err = h("p", { role: "alert", style: "color:#9B2C2C;font-size:14px;margin:0", hidden: true });
    var btn = h("button", { class: "btn", type: "submit" }, "Sign in");
    var form = h("form", { class: "login-card", onsubmit: function (e) {
      e.preventDefault();
      btn.disabled = true; err.hidden = true;
      api("POST", "/api/auth/login", { password: pw.value })
        .then(function () { state.admin = true; return refreshUnread().catch(function () {}); })
        .then(function () { route(); })
        .catch(function (e2) { err.textContent = e2.message; err.hidden = false; btn.disabled = false; pw.select(); });
    } },
      h("img", { src: "/images/logo.png", alt: "Wellness Without Limits" }),
      h("h1", null, "Admin sign in"),
      h("p", null, notice || "Manage posts, recipes, the directory, messages and the menu."),
      configured === false ? h("div", { class: "notice warn" }, "No admin password is set yet. In Netlify, add an environment variable called ADMIN_PASSWORD, then redeploy.") : null,
      h("div", { class: "field" }, h("label", { for: "pw" }, "Password"), pw),
      err, btn);
    clear(app).appendChild(h("div", { class: "login" }, form));
    pw.focus();
  }

  function logout() {
    if (dirty && !confirm("You have unsaved changes. Sign out anyway?")) return;
    dirty = false;
    api("POST", "/api/auth/logout").finally(function () { state.admin = false; renderLogin("You're signed out."); });
  }

  // ---------- form field helpers (bound to a model object) ----------

  var uid = 0;
  function fid() { return "f" + (++uid); }

  function field(label, control, hint, id) {
    return h("div", { class: "field" }, h("label", { for: id }, label), control, hint ? h("span", { class: "hint" }, hint) : null);
  }
  function text(model, key, label, opts) {
    opts = opts || {};
    var id = fid();
    var input = h("input", {
      class: "input" + (opts.big ? " big" : ""), id: id, type: opts.type || "text", value: model[key] || "",
      placeholder: opts.placeholder, maxlength: opts.max, required: opts.required, list: opts.list, autocomplete: "off",
      oninput: function () { model[key] = input.value; markDirty(); if (opts.onInput) opts.onInput(input.value); },
    });
    var f = field(label, input, opts.hint, id);
    f.input = input;
    return f;
  }
  function area(model, key, label, opts) {
    opts = opts || {};
    var id = fid();
    var ta = h("textarea", { class: "textarea" + (opts.mono ? " mono" : ""), id: id, rows: opts.rows || 3, maxlength: opts.max, placeholder: opts.placeholder,
      oninput: function () { model[key] = ta.value; markDirty(); } });
    ta.value = model[key] || "";
    return field(label, ta, opts.hint, id);
  }
  function select(model, key, label, options, opts) {
    opts = opts || {};
    var id = fid();
    var sel = h("select", { class: "select", id: id, onchange: function () { model[key] = sel.value; markDirty(); if (opts.onChange) opts.onChange(sel.value); } },
      options.map(function (o) {
        var v = typeof o === "string" ? o : o.value, l = typeof o === "string" ? o : o.label;
        return h("option", { value: v }, l);
      }));
    sel.value = model[key] || (options[0] && (options[0].value !== undefined ? options[0].value : options[0]));
    model[key] = sel.value;
    return field(label, sel, opts.hint, id);
  }
  function check(model, key, label, hint) {
    var input = h("input", { type: "checkbox", checked: model[key], onchange: function () { model[key] = input.checked; markDirty(); } });
    return h("label", { class: "check" }, input, h("span", null, label, hint ? h("small", null, hint) : null));
  }
  function switchEl(checked, label, onChange) {
    var input = h("input", { type: "checkbox", checked: checked, onchange: function () { onChange(input.checked); } });
    return h("label", { class: "switch" }, input, h("span", { class: "track", "aria-hidden": "true" }), label);
  }

  // Image picker: upload (with resize), choose from library, or remove.
  function imageField(model, key, altKey, label, opts) {
    opts = opts || {};
    var preview = h("div", { class: "preview" });
    var fileInput = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true, onchange: function () { if (fileInput.files[0]) doUpload(fileInput.files[0]); fileInput.value = ""; } });
    var removeBtn = h("button", { type: "button", class: "btn small danger", onclick: function () { set(""); } }, "Remove");
    function paint() {
      clear(preview);
      if (model[key]) {
        preview.classList.add("has");
        preview.appendChild(h("img", { src: model[key], alt: "" }));
      } else {
        preview.classList.remove("has");
        preview.appendChild(h("span", { style: "padding:16px" }, opts.emptyText || "No image yet. Upload one or drop it here."));
      }
      removeBtn.hidden = !model[key];
    }
    function set(url) { model[key] = url; markDirty(); paint(); if (opts.onChange) opts.onChange(url); }
    function doUpload(file) {
      clear(preview).appendChild(h("span", null, "Uploading…"));
      uploadImage(file).then(function (url) { set(url); toast("Image uploaded"); }).catch(function (e) { paint(); fail(e); });
    }
    preview.addEventListener("dragover", function (e) { e.preventDefault(); preview.classList.add("drag"); });
    preview.addEventListener("dragleave", function () { preview.classList.remove("drag"); });
    preview.addEventListener("drop", function (e) {
      e.preventDefault(); preview.classList.remove("drag");
      var f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) doUpload(f);
    });
    paint();
    var altId = fid();
    var alt = altKey ? h("div", { class: "field" },
      h("label", { for: altId }, "Alt text"),
      h("input", { class: "input", id: altId, value: model[altKey] || "", maxlength: 300, placeholder: "Describe the photo for screen readers",
        oninput: function (e) { model[altKey] = e.target.value; markDirty(); } }),
      h("span", { class: "hint" }, "Say what's in the picture, in a few words. Leave empty if it's only decoration.")) : null;
    return h("div", { class: "field" },
      h("span", { class: "label" }, label),
      h("div", { class: "imgfield" + (opts.share ? " share" : "") }, preview,
        h("div", { class: "btns" },
          h("button", { type: "button", class: "btn small", onclick: function () { fileInput.click(); } }, "Upload"),
          h("button", { type: "button", class: "btn small secondary", onclick: function () { openLibrary(set); } }, "Choose existing"),
          removeBtn),
        fileInput),
      opts.hint ? h("span", { class: "hint" }, opts.hint) : null,
      alt);
  }

  // Shrinks big photos in the browser before upload (max 2000px, JPEG).
  function uploadImage(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return Promise.reject(new Error("Please choose a JPG, PNG, WebP or GIF image."));
    return resize(file).then(function (blob) {
      if (blob.size > 4.5 * 1024 * 1024) throw new Error("That image is still too big after resizing. Try a smaller one.");
      var fd = new FormData();
      fd.append("file", blob, file.name.replace(/\.[^.]+$/, "") + (blob.type === "image/jpeg" ? ".jpg" : "." + blob.type.split("/")[1]));
      return api("POST", "/api/upload", fd).then(function (r) { return r.url; });
    });
  }
  function resize(file) {
    var MAX = 2000;
    if (file.type === "image/gif") return Promise.resolve(file);
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var scale = Math.min(1, MAX / Math.max(im.naturalWidth, im.naturalHeight));
        if (scale === 1 && file.size < 1.5 * 1024 * 1024) return resolve(file);
        var c = document.createElement("canvas");
        c.width = Math.round(im.naturalWidth * scale);
        c.height = Math.round(im.naturalHeight * scale);
        var ctx = c.getContext("2d");
        var keepAlpha = file.type === "image/png";
        if (!keepAlpha) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(function (b) { resolve(b || file); }, keepAlpha ? "image/png" : "image/jpeg", 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      im.src = url;
    });
  }

  var BUNDLED = ["wwl-337.jpg", "wwl-handwashing.jpg", "wwl-conversation.jpg", "wwl-panel-speaker.jpg", "wwl-listening.jpg", "wwl-table-setting.jpg", "wwl-490.jpg", "wwl-298.jpg", "wwl-163.jpg", "wwl-234.jpg", "wwl-9.jpg", "wwl-164.jpg", "wwl-405.jpg", "wwl-441.jpg", "wwl-490.jpg",
    "article-fitness.jpg", "article-health.jpg", "news-energy.jpg", "news-sleep.jpg", "news-strength.jpg",
    "recipe-beef-salad.jpg", "recipe-chop.jpg", "recipe-oat-cookies.jpg"].map(function (f) { return "/images/" + f; });

  function openLibrary(onPick) {
    var grid = h("div", null, h("p", { style: "color:#5F6B68" }, "Loading images…"));
    function close() { back.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    function tiles(urls) {
      return h("div", { class: "media-grid" }, urls.map(function (u) {
        return h("button", { type: "button", title: u, onclick: function () { onPick(u); close(); } }, h("img", { src: u, alt: "", loading: "lazy" }));
      }));
    }
    var back = h("div", { class: "modal-back", onclick: function (e) { if (e.target === back) close(); } },
      h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Choose an image" },
        h("header", null, h("h2", null, "Choose an image"), h("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: close }, icon("x"))),
        h("div", { class: "content" }, grid)));
    document.body.appendChild(back);
    document.addEventListener("keydown", onKey);
    back.querySelector("button").focus();
    api("GET", "/api/upload").then(function (r) {
      clear(grid);
      if (r.items.length) grid.appendChild(h("div", { style: "margin-bottom:24px" }, h("h3", { class: "media-section" }, "Uploaded"), tiles(r.items.map(function (i) { return i.url; }))));
      grid.appendChild(h("div", null, h("h3", { class: "media-section" }, "Site photos"), tiles(BUNDLED)));
    }).catch(function (e) { clear(grid).appendChild(tiles(BUNDLED)); fail(e); });
  }

  // Editable list of lines (ingredients, method steps).
  function listField(model, key, label, opts) {
    opts = opts || {};
    if (!Array.isArray(model[key])) model[key] = [];
    var wrap = h("div", { class: "listedit" });
    function paint(focusIndex) {
      var focusEl = null;
      clear(wrap);
      model[key].forEach(function (val, i) {
        var input = opts.multiline
          ? h("textarea", { class: "textarea", rows: 2, "aria-label": (opts.itemLabel || "Item") + " " + (i + 1) })
          : h("input", { class: "input", "aria-label": (opts.itemLabel || "Item") + " " + (i + 1) });
        input.value = val;
        input.addEventListener("input", function () { model[key][i] = input.value; markDirty(); });
        input.addEventListener("keydown", function (e) {
          if (e.key === "Enter" && !opts.multiline) { e.preventDefault(); model[key].splice(i + 1, 0, ""); markDirty(); paint(i + 1); }
          if (e.key === "Backspace" && !input.value && model[key].length > 1) { e.preventDefault(); model[key].splice(i, 1); markDirty(); paint(Math.max(0, i - 1)); }
        });
        input.addEventListener("paste", function (e) {
          var t = (e.clipboardData || window.clipboardData).getData("text");
          if (t && /\n/.test(t)) {
            e.preventDefault();
            var lines = t.split(/\r?\n/).map(function (s) { return s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim(); }).filter(Boolean);
            var before = input.value;
            model[key].splice.apply(model[key], [i, 1].concat(before ? [before].concat(lines) : lines));
            markDirty(); paint(i + lines.length - (before ? 0 : 1));
          }
        });
        wrap.appendChild(h("div", { class: "item" },
          opts.numbered ? h("span", { class: "num", "aria-hidden": "true" }, (i < 9 ? "0" : "") + (i + 1)) : null,
          input,
          h("div", { class: "ops" },
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move up", disabled: i === 0, onclick: function () { move(i, -1); } }, icon("up")),
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move down", disabled: i === model[key].length - 1, onclick: function () { move(i, 1); } }, icon("down")),
            h("button", { type: "button", class: "icon-btn danger", "aria-label": "Remove", onclick: function () { model[key].splice(i, 1); markDirty(); paint(); } }, icon("x")))));
        if (i === focusIndex) focusEl = input;
      });
      wrap.appendChild(h("div", null, h("button", { type: "button", class: "btn small secondary", onclick: function () { model[key].push(""); markDirty(); paint(model[key].length - 1); } }, "+ " + (opts.addLabel || "Add"))));
      // Focus right away so the next keystroke isn't lost.
      if (focusEl) focusEl.focus();
    }
    function move(i, d) {
      var arr = model[key], j = i + d;
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      markDirty(); paint(j);
    }
    paint();
    return h("div", { class: "field" }, h("span", { class: "label" }, label), opts.hint ? h("span", { class: "hint" }, opts.hint) : null, wrap);
  }

  // Markdown body with a small toolbar and a live preview.
  function markdownField(model, key, label) {
    var id = fid();
    var ta = h("textarea", { class: "textarea mono", id: id, rows: 18, placeholder: "Write the article here. Use the buttons above for headings, bold text, links and lists." });
    ta.value = model[key] || "";
    ta.addEventListener("input", function () { model[key] = ta.value; markDirty(); });
    var preview = h("div", { class: "md-preview", hidden: true });
    var writeBtn = h("button", { type: "button", "aria-pressed": "true" }, "Write");
    var prevBtn = h("button", { type: "button", "aria-pressed": "false" }, "Preview");
    function mode(p) {
      writeBtn.setAttribute("aria-pressed", String(!p));
      prevBtn.setAttribute("aria-pressed", String(p));
      ta.hidden = p; tools.hidden = p; preview.hidden = !p;
      if (p) {
        var html = window.marked && window.DOMPurify ? window.DOMPurify.sanitize(window.marked.parse(ta.value || "")) : "";
        preview.innerHTML = html || '<p style="color:#5F6B68">Nothing to preview yet.</p>';
      }
    }
    writeBtn.onclick = function () { mode(false); };
    prevBtn.onclick = function () { mode(true); };
    function wrapSel(before, after, placeholder) {
      var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
      var sel = v.slice(s, e) || placeholder;
      ta.value = v.slice(0, s) + before + sel + after + v.slice(e);
      ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length);
      ta.dispatchEvent(new Event("input"));
    }
    function linePrefix(prefix) {
      var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
      var ls = v.lastIndexOf("\n", s - 1) + 1;
      var block = v.slice(ls, e).split("\n").map(function (l, i) { return (prefix === "1. " ? (i + 1) + ". " : prefix) + l; }).join("\n");
      ta.value = v.slice(0, ls) + block + v.slice(e);
      ta.focus(); ta.dispatchEvent(new Event("input"));
    }
    var tools = h("div", { class: "md-tools", role: "toolbar", "aria-label": "Formatting" },
      h("button", { type: "button", title: "Bold", onclick: function () { wrapSel("**", "**", "bold text"); } }, "B"),
      h("button", { type: "button", title: "Italic", style: "font-style:italic", onclick: function () { wrapSel("_", "_", "italic text"); } }, "I"),
      h("button", { type: "button", title: "Heading", onclick: function () { linePrefix("## "); } }, "H2"),
      h("button", { type: "button", title: "Sub-heading", onclick: function () { linePrefix("### "); } }, "H3"),
      h("button", { type: "button", title: "Bulleted list", onclick: function () { linePrefix("- "); } }, "• List"),
      h("button", { type: "button", title: "Numbered list", onclick: function () { linePrefix("1. "); } }, "1. List"),
      h("button", { type: "button", title: "Quote", onclick: function () { linePrefix("> "); } }, "“ Quote"),
      h("button", { type: "button", title: "Link", onclick: function () {
        var url = prompt("Link address (https://…)");
        if (url) wrapSel("[", "](" + url.trim() + ")", "link text");
      } }, "Link"),
      h("button", { type: "button", title: "Image", onclick: function () {
        openLibrary(function (u) { wrapSel("![", "](" + u + ")", "describe the image"); });
      } }, "Image"));
    return h("div", { class: "field" },
      h("label", { for: id }, label),
      h("div", { class: "md-tabs" }, h("div", { class: "seg" }, writeBtn, prevBtn), h("span", { class: "spacer" }), tools),
      ta, preview,
      h("span", { class: "hint" }, "Formatting uses Markdown: ## for a heading, **bold**, - for a list. Preview shows how it will look."));
  }

  // ---------- SEO helpers ----------

  var previewUpdaters = [];
  function runPreviews() { previewUpdaters.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); }

  var SEO_FALLBACK = { site_name: "Wellness Without Limits", title_format: "{site} — {title}", default_description: "", pages: {} };
  function seoSettings() { return state.seo || SEO_FALLBACK; }
  function loadSeo(force) {
    if (state.seo && !force) return Promise.resolve(state.seo);
    return api("GET", "/api/admin/seo").then(function (r) { state.seo = r.settings; return state.seo; });
  }
  function fmtTitle(title) {
    var s = seoSettings();
    if (!title) return s.site_name;
    return String(s.title_format || "{site} — {title}").replace("{site}", s.site_name).replace("{title}", title);
  }
  function plainMd(md) {
    return String(md || "").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, " ").replace(/^[#>\-*+\s]+|[*_`~]/gm, "")
      .replace(/\s+/g, " ").trim();
  }
  function cut(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; }

  // A Google-style result preview that refreshes as the form changes.
  function serpPreview(get) {
    var url = h("span", { class: "serp-url" });
    var title = h("span", { class: "serp-title" });
    var desc = h("span", { class: "serp-desc" });
    var box = h("div", { class: "serp", "aria-label": "Search result preview" }, url, title, desc);
    function update() {
      var v = get();
      url.textContent = v.url;
      title.textContent = cut(v.title, 62);
      desc.textContent = v.desc ? cut(v.desc, 158) : "Add a description so people know what they'll find.";
      desc.classList.toggle("missing", !v.desc);
    }
    previewUpdaters.push(update);
    update();
    return h("div", { class: "field" }, h("span", { class: "label" }, "Preview on Google"), box);
  }

  // Adds a live character counter under a text field.
  function counted(fieldEl, ideal, getFallback) {
    var input = fieldEl.querySelector("input, textarea");
    var counter = h("span", { class: "counter" });
    function update() {
      var n = input.value.length;
      if (!n) {
        counter.textContent = getFallback ? "Empty, so " + getFallback() : "";
        counter.className = "counter";
        return;
      }
      counter.textContent = n + " / " + ideal + " characters" + (n > ideal ? " · Google may cut this off" : "");
      counter.className = "counter" + (n > ideal ? " warn" : n >= ideal * 0.6 ? " good" : "");
    }
    input.addEventListener("input", update);
    previewUpdaters.push(update);
    update();
    fieldEl.appendChild(counter);
    return fieldEl;
  }

  function seoCard(m, type) {
    var base = type === "posts" ? "/posts/" : "/recipes/";
    function fallbackDesc() {
      return (type === "posts" ? m.excerpt || plainMd(m.body) : m.intro) || seoSettings().default_description;
    }
    return card("Search & sharing", [
      h("p", { class: "hint", style: "margin:-8px 0 0;font-size:13px;color:#5F6B68;line-height:1.55" },
        "How this " + (type === "posts" ? "article" : "recipe") + " shows on Google and in link previews (WhatsApp, Facebook, LinkedIn). Leave blank to use the title and " + (type === "posts" ? "excerpt" : "intro") + "."),
      serpPreview(function () {
        return { url: location.host + base + (m.slug || slugify(m.title) || "…"), title: m.seo_title || fmtTitle(m.title || "Untitled"), desc: m.seo_description || fallbackDesc() };
      }),
      counted(text(m, "seo_title", "Search title", { max: 120, hint: "Shown exactly as written. Aim for 50–60 characters." }), 60,
        function () { return "uses “" + cut(fmtTitle(m.title || "Untitled"), 48) + "”"; }),
      counted(area(m, "seo_description", "Search description", { rows: 3, max: 320, hint: "One or two plain sentences. Aim for 120–160 characters." }), 160,
        function () { return "uses the " + (type === "posts" ? "excerpt or article text" : "intro"); }),
      imageField(m, "seo_image", null, "Share image", { share: true, emptyText: "Uses the " + (type === "posts" ? "cover image" : "photo") + ". Pick a different one here if you like.", hint: "Shown when the link is shared. Wide photos (about 1200 × 630) work best." }),
      check(m, "noindex", "Hide from search engines", "It stays on the site, but Google is asked not to list it."),
    ]);
  }

  // ---------- content types ----------

  var TONES = [
    { value: "", label: "Auto", bg: "#E4EFE3", fg: "#1E2B2A" },
    { value: "light", label: "Sand", bg: "#F3DDB8", fg: "#1E2B2A" },
    { value: "teal", label: "Teal", bg: "#0E7C7B", fg: "#fff" },
    { value: "dark", label: "Dark", bg: "#2E3A38", fg: "#fff" },
  ];

  var TYPES = {
    posts: {
      label: "Posts", singular: "post", titleKey: "title", reorder: false,
      empty: { title: "", slug: "", tag: "Health", author: "WWL Team", date: new Date().toISOString().slice(0, 10), image: "", image_alt: "", excerpt: "", body: "", featured: false, seo_title: "", seo_description: "", seo_image: "", noindex: false, status: "draft" },
      view: function (x) { return "/posts/" + x.slug; },
      sort: function (a, b) { return (b.date || "") > (a.date || "") ? 1 : (b.date || "") < (a.date || "") ? -1 : (a.order || 0) - (b.order || 0); },
      meta: function (x) { return [x.tag, x.author, x.date ? fmtDate(x.date) : "No date", x.featured ? pill("Feature card", "star") : null]; },
      search: function (x) { return [x.title, x.tag, x.author].join(" "); },
      form: function (m, slugField) {
        return {
          main: [
            text(m, "title", "Title", { big: true, required: true, max: 200, onInput: slugField.follow }),
            slugField.el,
            area(m, "excerpt", "Excerpt", { rows: 3, max: 600, hint: "One or two sentences. Shown at the top of the article and in search results." }),
            markdownField(m, "body", "Article"),
          ],
          aside: [
            card("Publishing", [
              select(m, "status", "Status", [{ value: "draft", label: "Draft (hidden)" }, { value: "published", label: "Published" }]),
              text(m, "date", "Date", { type: "date" }),
              check(m, "featured", "Homepage feature card", "Shows as one of the two big cards under “Learn from the experts”. Otherwise it goes in “Latest conversations”."),
            ]),
            card("Details", [
              select(m, "tag", "Tag", ["Health", "Movement", "Mind", "Nutrition"]),
              text(m, "author", "Author", { max: 120 }),
            ]),
            card("Cover image", [imageField(m, "image", "image_alt", "Cover", {})]),
            seoCard(m, "posts"),
          ],
        };
      },
    },
    recipes: {
      label: "Recipes", singular: "recipe", titleKey: "title", reorder: true,
      empty: { title: "", slug: "", category: "Mains", image: "", image_alt: "", tone: "", time: "", yield: "", intro: "", ingredients: [""], method: [""], tip: "", featured: false, homepage: false, seo_title: "", seo_description: "", seo_image: "", noindex: false, status: "draft" },
      view: function (x) { return "/recipes/" + x.slug; },
      meta: function (x) {
        return [x.category, [x.time, x.yield].filter(Boolean).join(" · "), x.featured ? pill("Recipe of the week", "star") : null, x.homepage ? pill("Homepage") : null];
      },
      search: function (x) { return [x.title, x.category].join(" "); },
      form: function (m, slugField) {
        var toneWrap = h("div", { class: "field" });
        function paintTones() {
          clear(toneWrap).appendChild(h("span", { class: "label" }, "Tile colour"));
          toneWrap.appendChild(h("div", { class: "tone-pick", role: "group", "aria-label": "Tile colour" }, TONES.map(function (t) {
            var on = (m.tone || "") === t.value;
            return h("button", { type: "button", "aria-pressed": String(on), style: "background:" + t.bg + ";color:" + t.fg,
              onclick: function () { m.tone = t.value; markDirty(); paintTones(); } }, t.label);
          })));
          toneWrap.appendChild(h("span", { class: "hint" }, m.image ? "You've added a photo, so the colour tile won't show." : "Used for the recipe card and page header when there's no photo. Auto picks teal."));
        }
        paintTones();
        return {
          main: [
            text(m, "title", "Title", { big: true, required: true, max: 200, onInput: slugField.follow }),
            slugField.el,
            area(m, "intro", "Intro", { rows: 3, max: 1000, hint: "A short, friendly line about the dish. Shown under the title and on the featured card." }),
            h("div", { class: "grid-2" }, text(m, "time", "Time", { placeholder: "e.g. 25 min", max: 60 }), text(m, "yield", "Yield", { placeholder: "e.g. Serves 4", max: 60 })),
            listField(m, "ingredients", "Ingredients", { addLabel: "Add ingredient", itemLabel: "Ingredient", hint: "One per line. Press Enter for the next one, or paste a whole list." }),
            listField(m, "method", "Method", { multiline: true, numbered: true, addLabel: "Add step", itemLabel: "Step" }),
            area(m, "tip", "Good to know", { rows: 3, max: 1000, hint: "Optional tip, swap or storage note." }),
          ],
          aside: [
            card("Publishing", [
              select(m, "status", "Status", [{ value: "draft", label: "Draft (hidden)" }, { value: "published", label: "Published" }]),
              check(m, "featured", "Recipe of the week", "The big card at the top of the Recipes page. Only one recipe can have this."),
              check(m, "homepage", "Show on homepage", "Adds it to “Recommended recipes” on the homepage."),
            ]),
            card("Details", [select(m, "category", "Category", ["Breakfast", "Mains", "Snacks", "Drinks"])]),
            card("Photo", [imageField(m, "image", "image_alt", "Photo", { onChange: paintTones, emptyText: "No photo. A colour tile will be used instead." }), toneWrap]),
            seoCard(m, "recipes"),
          ],
        };
      },
    },
    directory: {
      label: "Directory", singular: "listing", titleKey: "name", reorder: true,
      empty: { name: "", slug: "", category: "", summary: "", description: "", location: "", website: "", email: "", phone: "", image: "", image_alt: "", featured: false, status: "draft" },
      view: function () { return "/directory.html"; },
      meta: function (x) { return [x.category, x.location, x.featured ? pill("Featured", "star") : null]; },
      search: function (x) { return [x.name, x.category, x.location].join(" "); },
      form: function (m, slugField, all) {
        var cats = [];
        all.forEach(function (x) { if (x.category && cats.indexOf(x.category) === -1) cats.push(x.category); });
        var dl = h("datalist", { id: "dir-cats" }, cats.map(function (c) { return h("option", { value: c }); }));
        return {
          main: [
            text(m, "name", "Name", { big: true, required: true, max: 200, onInput: slugField.follow }),
            h("div", { class: "grid-2" },
              text(m, "category", "Category", { list: "dir-cats", max: 60, placeholder: "e.g. Counselling", hint: "Pick an existing one or type a new one. Categories become the filter buttons." }),
              text(m, "location", "Location", { max: 160, placeholder: "e.g. Online, or a town" })),
            dl,
            area(m, "summary", "Short description", { rows: 3, max: 400, hint: "Shown on the card. Keep it to a sentence or two." }),
            area(m, "description", "More about them", { rows: 6, max: 5000, hint: "Optional. Shown when someone taps “More about…”. Leave a blank line between paragraphs." }),
            h("div", { class: "grid-3" },
              text(m, "website", "Website", { type: "url", placeholder: "https://", max: 500 }),
              text(m, "email", "Email", { type: "email", max: 200 }),
              text(m, "phone", "Phone", { type: "tel", max: 40 })),
          ],
          aside: [
            card("Publishing", [
              select(m, "status", "Status", [{ value: "draft", label: "Draft (hidden)" }, { value: "published", label: "Published" }]),
              check(m, "featured", "Featured", "Adds a “Featured” label on the card."),
            ]),
            card("Image or logo", [imageField(m, "image", "image_alt", "Image", { emptyText: "Optional. Cards look fine without one." })]),
          ],
        };
      },
    },
  };

  function pill(t, kind) { return h("span", { class: "pill" + (kind ? " " + kind : "") }, t); }
  function card(title, children) { return h("section", { class: "card stack" }, h("h2", null, title), children); }
  function statusPill(x) { return x.status === "published" ? pill("Live", "live") : pill("Draft", "draft"); }

  function thumb(type, x) {
    if (x.image) return h("img", { class: "thumb", src: x.image, alt: "", loading: "lazy" });
    return h("span", { class: "thumb" + (type === "recipes" ? " tone-" + (x.tone || "teal") : "") }, h("img", { class: "mark", src: "/images/logo-mark.png", alt: "" }));
  }

  // ---------- views: dashboard ----------

  function viewDashboard(main) {
    main.appendChild(pageHead("Welcome back", "WELLNESS WITHOUT LIMITS", [
      h("a", { class: "btn", href: "#/posts/new" }, "New post"),
      h("a", { class: "btn secondary", href: "#/recipes/new" }, "New recipe"),
    ]));
    var body = h("div", null, h("p", { style: "color:#5F6B68" }, "Loading…"));
    main.appendChild(body);
    Promise.all([refreshUnread(), api("GET", "/api/admin/nav")]).then(function (res) {
      var s = res[0], nav = res[1].items;
      clear(body);
      function stat(href, n, label, sub) {
        return h("a", { class: "stat", href: href }, h("span", { class: "num" }, n), h("span", { class: "lbl" }, label), h("span", { class: "sub" }, sub));
      }
      body.appendChild(h("div", { class: "stats" },
        stat("#/messages", s.messages.unread, s.messages.unread === 1 ? "Unread message" : "Unread messages", s.messages.total + " in total"),
        stat("#/posts", s.posts.published, "Live posts", (s.posts.total - s.posts.published) + " drafts"),
        stat("#/recipes", s.recipes.published, "Live recipes", (s.recipes.total - s.recipes.published) + " drafts"),
        stat("#/directory", s.directory.published, "Directory listings", (s.directory.total - s.directory.published) + " drafts")));

      var dirNav = nav.filter(function (n) { return /directory/.test(n.href); })[0];
      if (!dirNav || !dirNav.visible) {
        body.appendChild(h("div", { class: "notice", style: "margin-bottom:24px" },
          "The Directory page is hidden from the menu. You can still add listings and check it at ",
          h("a", { href: "/directory.html", target: "_blank", rel: "noopener" }, "/directory.html"),
          ". When it's ready, switch it on in ", h("a", { href: "#/navigation" }, "Navigation"), "."));
      }

      var recent = s.messages.recent;
      body.appendChild(h("section", { class: "card" },
        h("div", { style: "display:flex;justify-content:space-between;align-items:baseline;gap:12px" }, h("h2", null, "Latest messages"), h("a", { href: "#/messages", style: "font-weight:600;font-size:14px" }, "Open inbox →")),
        recent.length
          ? h("div", { class: "msg-list" }, recent.map(function (m) { return msgRow(m, false, function () { go("#/messages/" + encodeURIComponent(m.id)); }); }))
          : h("p", { style: "color:#5F6B68;margin:0" }, "No messages yet. They'll land here when someone uses the contact form.")));
    }).catch(fail);
  }

  // ---------- views: list ----------

  function viewList(main, type) {
    var T = TYPES[type];
    var q = "", status = "all";
    main.appendChild(pageHead(T.label, null, [h("a", { class: "btn", href: "#/" + type + "/new" }, "New " + T.singular)]));
    if (type === "directory") {
      main.appendChild(h("div", { class: "notice", style: "margin-bottom:18px" },
        "Listings show on ", h("a", { href: "/directory.html", target: "_blank", rel: "noopener" }, "/directory.html"),
        ". Whether the page appears in the site menu is set in ", h("a", { href: "#/navigation" }, "Navigation"), "."));
    }
    var search = h("input", { class: "input", type: "search", placeholder: "Search " + T.label.toLowerCase(), "aria-label": "Search", oninput: function () { q = search.value.toLowerCase(); paint(); } });
    var seg = h("div", { class: "seg", role: "group", "aria-label": "Filter by status" }, [["all", "All"], ["published", "Live"], ["draft", "Drafts"]].map(function (o) {
      return h("button", { type: "button", "aria-pressed": String(o[0] === status), onclick: function (e) {
        status = o[0]; seg.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); }); e.currentTarget.setAttribute("aria-pressed", "true"); paint();
      } }, o[1]);
    }));
    main.appendChild(h("div", { class: "toolbar" }, search, seg));
    var rows = h("div", { class: "rows" }, h("p", { style: "color:#5F6B68" }, "Loading…"));
    main.appendChild(rows);
    var items = [];

    function paint() {
      clear(rows);
      var shown = items.filter(function (x) {
        return (status === "all" || x.status === status) && (!q || T.search(x).toLowerCase().indexOf(q) !== -1);
      });
      if (!items.length) {
        rows.appendChild(h("div", { class: "empty" }, h("strong", null, "No " + T.label.toLowerCase() + " yet"), h("a", { class: "btn", href: "#/" + type + "/new" }, "Add the first " + T.singular)));
        return;
      }
      if (!shown.length) { rows.appendChild(h("div", { class: "empty" }, "Nothing matches that search.")); return; }
      var canMove = T.reorder && !q && status === "all";
      shown.forEach(function (x, i) {
        rows.appendChild(h("div", { class: "row" },
          thumb(type, x),
          h("div", { class: "body" },
            h("a", { class: "title", href: "#/" + type + "/" + encodeURIComponent(x.id) }, x[T.titleKey] || "(untitled)"),
            h("div", { class: "meta" }, statusPill(x), T.meta(x).filter(Boolean).map(function (m) { return typeof m === "string" ? h("span", null, m) : m; }))),
          h("div", { class: "ops" },
            canMove ? h("button", { type: "button", class: "icon-btn", "aria-label": "Move up", disabled: i === 0, onclick: function () { move(i, -1); } }, icon("up")) : null,
            canMove ? h("button", { type: "button", class: "icon-btn", "aria-label": "Move down", disabled: i === shown.length - 1, onclick: function () { move(i, 1); } }, icon("down")) : null,
            x.status === "published" ? h("a", { class: "icon-btn", href: T.view(x), target: "_blank", rel: "noopener", "aria-label": "View on site", title: "View on site" }, icon("eye")) : null,
            h("a", { class: "icon-btn", href: "#/" + type + "/" + encodeURIComponent(x.id), "aria-label": "Edit", title: "Edit" }, icon("edit")),
            h("button", { type: "button", class: "icon-btn danger", "aria-label": "Delete", title: "Delete", onclick: function () { del(x); } }, icon("trash")))));
      });
    }
    function move(i, d) {
      var j = i + d, t = items[i]; items[i] = items[j]; items[j] = t;
      paint();
      api("POST", "/api/admin/" + type + "/reorder", { ids: items.map(function (x) { return x.id; }) })
        .then(function () { toast("Order saved"); }).catch(fail);
    }
    function del(x) {
      if (!confirm("Delete “" + (x[T.titleKey] || "this " + T.singular) + "”? This can't be undone.")) return;
      api("DELETE", "/api/admin/" + type + "/" + encodeURIComponent(x.id)).then(function () {
        items = items.filter(function (y) { return y.id !== x.id; }); paint(); toast("Deleted");
      }).catch(fail);
    }
    api("GET", "/api/admin/" + type).then(function (r) {
      items = r.items.slice();
      if (T.sort) items.sort(T.sort); else items.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      paint();
    }).catch(fail);
  }

  // ---------- views: editor ----------

  function viewEditor(main, type, id) {
    var T = TYPES[type];
    var isNew = id === "new";
    main.appendChild(h("p", { style: "color:#5F6B68" }, "Loading…"));
    Promise.all([api("GET", "/api/admin/" + type), loadSeo().catch(function () { return null; })]).then(function (res) {
      var r = res[0];
      var all = r.items;
      var found = isNew ? null : all.filter(function (x) { return x.id === id; })[0];
      if (!isNew && !found) {
        clear(main).appendChild(h("div", { class: "empty" }, h("strong", null, "That " + T.singular + " doesn't exist any more."), h("a", { href: "#/" + type }, "Back to " + T.label)));
        return;
      }
      var m = JSON.parse(JSON.stringify(found || T.empty));
      if (type === "recipes") {
        if (!m.ingredients || !m.ingredients.length) m.ingredients = [""];
        if (!m.method || !m.method.length) m.method = [""];
      }
      clear(main);

      // Slug follows the title until someone edits it by hand.
      var slugTouched = !isNew && Boolean(m.slug);
      var slugF = text(m, "slug", "Web address", { max: 80, hint: "", onInput: function () { slugTouched = true; updateSlugHint(); } });
      function updateSlugHint() {
        var hint = slugF.querySelector(".hint") || slugF.appendChild(h("span", { class: "hint" }));
        var base = type === "directory" ? "Used to keep listings tidy. " : location.origin + (type === "posts" ? "/posts/" : "/recipes/");
        hint.textContent = type === "directory" ? base + "Fills in automatically." : base + (slugify(m.slug) || "…");
      }
      var slugField = { el: slugF, follow: function (title) {
        if (!slugTouched) { m.slug = slugify(title); slugF.input.value = m.slug; updateSlugHint(); }
      } };
      updateSlugHint();

      var form = T.form(m, slugField, all);
      var titleText = isNew ? "New " + T.singular : (found[T.titleKey] || "Untitled");
      main.appendChild(pageHead(titleText, T.label.toUpperCase(), [
        h("a", { class: "btn secondary", href: "#/" + type }, "← All " + T.label.toLowerCase()),
      ]));
      var statusText = h("span", { class: "status-text" }, isNew ? "Not saved yet" : "Last saved " + fmtDate(found.updated_at || found.created_at, true));
      var saveBtn = h("button", { type: "submit", class: "btn" }, isNew ? "Create " + T.singular : "Save changes");
      var viewLink = !isNew && found.status === "published" ? h("a", { class: "btn secondary", href: T.view(found), target: "_blank", rel: "noopener" }, "View on site") : null;
      var delBtn = !isNew ? h("button", { type: "button", class: "btn danger", onclick: function () {
        if (!confirm("Delete “" + (found[T.titleKey] || "this " + T.singular) + "”? This can't be undone.")) return;
        api("DELETE", "/api/admin/" + type + "/" + encodeURIComponent(found.id)).then(function () { toast("Deleted"); go("#/" + type); }).catch(fail);
      } }, "Delete") : null;

      var el = h("form", { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        if (!String(m[T.titleKey] || "").trim()) { toast((T.titleKey === "name" ? "Name" : "Title") + " is required.", true); main.querySelector(".input.big").focus(); return; }
        var payload = JSON.parse(JSON.stringify(m));
        if (payload.ingredients) payload.ingredients = payload.ingredients.filter(function (s) { return String(s).trim(); });
        if (payload.method) payload.method = payload.method.filter(function (s) { return String(s).trim(); });
        saveBtn.disabled = true; statusText.textContent = "Saving…";
        var req = isNew ? api("POST", "/api/admin/" + type, payload) : api("PUT", "/api/admin/" + type + "/" + encodeURIComponent(found.id), payload);
        req.then(function (res) {
          dirty = false;
          toast(isNew ? "Created" : "Saved");
          if (isNew) go("#/" + type + "/" + encodeURIComponent(res.item.id), true);
          else go(location.hash, true);
        }).catch(function (err) { saveBtn.disabled = false; statusText.textContent = "Not saved"; fail(err); });
      } },
        h("div", { class: "editor" },
          h("div", { class: "card stack" }, form.main),
          h("div", { class: "aside" }, form.aside)),
        h("div", { class: "savebar" }, statusText, delBtn, viewLink, saveBtn));
      main.appendChild(el);
      if (isNew) setTimeout(function () { var b = main.querySelector(".input.big"); if (b) b.focus(); }, 0);
    }).catch(fail);
  }

  // ---------- views: messages ----------

  var TOPICS = ["Joining the community", "Partnerships & workplace wellness", "Expert voices", "Sharing my story", "Something else"];

  function msgRow(m, current, onclick) {
    return h("button", { type: "button", class: "msg" + (!m.read ? " unread" : ""), "aria-current": current ? "true" : null, onclick: onclick },
      h("span", { class: "top" }, h("span", { class: "who" }, m.name), h("span", { class: "when" }, relTime(m.created_at))),
      h("span", { class: "meta", style: "font-size:12px;color:#0E7C7B;font-weight:600" }, m.topic, m.archived ? " · Archived" : ""),
      h("span", { class: "snip" }, m.message));
  }

  function viewMessages(main, selectedId) {
    var filter = "inbox", topic = "", q = "";
    var items = [];
    main.appendChild(pageHead("Messages", "CONTACT FORM"));
    var seg = h("div", { class: "seg", role: "group", "aria-label": "Show" }, [["inbox", "Inbox"], ["unread", "Unread"], ["archived", "Archived"], ["all", "All"]].map(function (o) {
      return h("button", { type: "button", "aria-pressed": String(o[0] === filter), onclick: function (e) {
        filter = o[0]; seg.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); }); e.currentTarget.setAttribute("aria-pressed", "true"); paint();
      } }, o[1]);
    }));
    var topicSel = h("select", { class: "select", "aria-label": "Topic", onchange: function () { topic = topicSel.value; paint(); } },
      h("option", { value: "" }, "All topics"), TOPICS.map(function (t) { return h("option", { value: t }, t); }));
    var search = h("input", { class: "input", type: "search", placeholder: "Search name, email or text", "aria-label": "Search messages", oninput: function () { q = search.value.toLowerCase(); paint(); } });
    main.appendChild(h("div", { class: "toolbar" }, search, topicSel, seg));
    var listCol = h("div", { class: "msg-list" }, h("p", { style: "color:#5F6B68" }, "Loading…"));
    var detail = h("div", { class: "msg-detail card" });
    var inbox = h("div", { class: "inbox" }, h("div", { class: "msg-col" }, listCol), detail);
    main.appendChild(inbox);

    function visible() {
      return items.filter(function (m) {
        if (filter === "inbox" && m.archived) return false;
        if (filter === "unread" && (m.read || m.archived)) return false;
        if (filter === "archived" && !m.archived) return false;
        if (topic && m.topic !== topic) return false;
        if (q && [m.name, m.email, m.message, m.phone].join(" ").toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
    }
    function paint() {
      clear(listCol);
      var shown = visible();
      if (!shown.length) listCol.appendChild(h("div", { class: "empty" }, items.length ? "No messages here." : "No messages yet. They'll land here when someone uses the contact form."));
      shown.forEach(function (m) {
        listCol.appendChild(msgRow(m, m.id === selectedId, function () { select(m.id, true); }));
      });
      paintDetail();
    }
    function select(id, push) {
      selectedId = id;
      if (push) history.replaceState(null, "", "#/messages/" + encodeURIComponent(id));
      lastHash = location.hash;
      var m = items.filter(function (x) { return x.id === id; })[0];
      if (m && !m.read) update(m, { read: true }, true);
      paint();
      if (window.matchMedia("(max-width: 1100px)").matches) detail.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function update(m, patch, quiet) {
      Object.assign(m, patch);
      paint();
      return api("PATCH", "/api/admin/messages/" + encodeURIComponent(m.id), patch)
        .then(function () { refreshUnread().catch(function () {}); if (!quiet) toast("Updated"); })
        .catch(fail);
    }
    function paintDetail() {
      clear(detail);
      var m = items.filter(function (x) { return x.id === selectedId; })[0];
      inbox.classList.toggle("no-sel", !m);
      if (!m) {
        detail.appendChild(h("p", { style: "color:#5F6B68;margin:0" }, items.length ? "Pick a message to read it." : "Nothing to show yet."));
        return;
      }
      var subject = "Re: " + m.topic + " – Wellness Without Limits";
      detail.appendChild(h("div", { class: "head" },
        h("span", { style: "font-size:12px;font-weight:700;letter-spacing:.08em;color:#0E7C7B;text-transform:uppercase" }, m.topic),
        h("h2", null, m.name),
        h("span", { style: "font-size:13px;color:#5F6B68" }, fmtDate(m.created_at, true), m.archived ? " · Archived" : "")));
      detail.appendChild(h("dl", { style: "margin-bottom:20px" },
        h("dt", null, "Email"), h("dd", null, h("a", { href: "mailto:" + m.email }, m.email)),
        m.phone ? [h("dt", null, "Phone"), h("dd", null, h("a", { href: "tel:" + m.phone.replace(/[^0-9+]/g, "") }, m.phone))] : null));
      detail.appendChild(h("div", { class: "text" }, m.message));
      detail.appendChild(h("div", { class: "ops" },
        h("a", { class: "btn", href: "mailto:" + encodeURIComponent(m.email) + "?subject=" + encodeURIComponent(subject) }, "Reply by email"),
        h("button", { type: "button", class: "btn secondary", onclick: function () { update(m, { read: !m.read }); } }, m.read ? "Mark unread" : "Mark read"),
        h("button", { type: "button", class: "btn secondary", onclick: function () { update(m, { archived: !m.archived }); } }, m.archived ? "Move to inbox" : "Archive"),
        h("button", { type: "button", class: "btn danger", onclick: function () {
          if (!confirm("Delete the message from " + m.name + "? This can't be undone.")) return;
          api("DELETE", "/api/admin/messages/" + encodeURIComponent(m.id)).then(function () {
            items = items.filter(function (x) { return x.id !== m.id; });
            selectedId = null; history.replaceState(null, "", "#/messages"); lastHash = location.hash;
            paint(); refreshUnread().catch(function () {}); toast("Deleted");
          }).catch(fail);
        } }, "Delete")));
    }
    api("GET", "/api/admin/messages").then(function (r) {
      items = r.items;
      if (selectedId) select(selectedId, false); else paint();
    }).catch(fail);
  }

  // ---------- views: navigation ----------

  var KNOWN_PAGES = [
    { href: "/", label: "Home" }, { href: "/about.html", label: "About" }, { href: "/recipes.html", label: "Recipes" },
    { href: "/directory.html", label: "Directory" }, { href: "/contact.html", label: "Contact" },
  ];

  function viewNav(main) {
    var items = [];
    var saveBtn = h("button", { type: "button", class: "btn", onclick: save }, "Save menu");
    main.appendChild(pageHead("Navigation", "SITE MENU"));
    main.appendChild(h("p", { style: "margin:-12px 0 20px;color:#5F6B68;max-width:640px" },
      "These links make up the menu at the top of every page and the “Quick link” column in the footer. Turn a link off to hide it without deleting it."));
    var preview = h("div", { class: "nav-preview", "aria-label": "Menu preview" });
    main.appendChild(h("div", { class: "nav-preview-wrap", style: "margin-bottom:24px" }, preview));
    var list = h("div", { class: "rows" }, h("p", { style: "color:#5F6B68" }, "Loading…"));
    main.appendChild(list);
    main.appendChild(h("datalist", { id: "known-pages" }, KNOWN_PAGES.map(function (p) { return h("option", { value: p.href }, p.label); })));
    var statusText = h("span", { class: "status-text" }, "");
    main.appendChild(h("div", { class: "savebar" }, statusText,
      h("button", { type: "button", class: "btn secondary", onclick: function () { items.push({ id: "nav-" + Date.now().toString(36), label: "", href: "/", visible: true, new_tab: false }); markDirty(); paint(items.length - 1); } }, "+ Add link"),
      saveBtn));

    function paintPreview() {
      clear(preview);
      var on = items.filter(function (x) { return x.visible && x.label; });
      if (!on.length) preview.appendChild(h("span", { style: "color:#9B2C2C" }, "No visible links. The site will fall back to its built-in menu."));
      on.forEach(function (x) { preview.appendChild(h("a", { href: x.href, onclick: function (e) { e.preventDefault(); } }, x.label)); });
    }
    function paint(focusIndex) {
      clear(list);
      items.forEach(function (x, i) {
        var label = h("input", { class: "input", value: x.label, maxlength: 40, "aria-label": "Label", placeholder: "Label", oninput: function () { x.label = label.value; markDirty(); paintPreview(); } });
        var href = h("input", { class: "input", value: x.href, maxlength: 500, "aria-label": "Link", placeholder: "/page.html or https://…", list: "known-pages", oninput: function () { x.href = href.value.trim(); markDirty(); } });
        list.appendChild(h("div", { class: "navrow" + (x.visible ? "" : " off") },
          h("span", { class: "handle", "aria-hidden": "true" }, i + 1),
          h("div", { class: "field" }, h("span", { class: "label sr-only" }, "Label"), label),
          h("div", { class: "field" }, h("span", { class: "label sr-only" }, "Link"), href),
          h("div", { class: "toggles" },
            switchEl(x.visible, "Show in menu", function (v) { x.visible = v; markDirty(); paint(); }),
            switchEl(x.new_tab, "Open in new tab", function (v) { x.new_tab = v; markDirty(); })),
          h("div", { class: "ops" },
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move up", disabled: i === 0, onclick: function () { swap(i, i - 1); } }, icon("up")),
            h("button", { type: "button", class: "icon-btn", "aria-label": "Move down", disabled: i === items.length - 1, onclick: function () { swap(i, i + 1); } }, icon("down")),
            h("button", { type: "button", class: "icon-btn danger", "aria-label": "Remove link", onclick: function () {
              if (!confirm("Remove “" + (x.label || "this link") + "” from the menu? You can turn it off instead to keep it for later.")) return;
              items.splice(i, 1); markDirty(); paint();
            } }, icon("trash")))));
        if (i === focusIndex) setTimeout(function () { label.focus(); }, 0);
      });
      paintPreview();
    }
    function swap(i, j) { var t = items[i]; items[i] = items[j]; items[j] = t; markDirty(); paint(); }
    function save() {
      var bad = items.filter(function (x) { return !x.label.trim() || !x.href.trim(); });
      if (bad.length) { toast("Every link needs a label and an address.", true); return; }
      saveBtn.disabled = true; statusText.textContent = "Saving…";
      api("PUT", "/api/admin/nav", { items: items }).then(function (r) {
        items = r.items; dirty = false; statusText.textContent = "Saved"; saveBtn.disabled = false; paint(); toast("Menu saved");
      }).catch(function (e) { saveBtn.disabled = false; statusText.textContent = "Not saved"; fail(e); });
    }
    api("GET", "/api/admin/nav").then(function (r) { items = r.items; paint(); }).catch(fail);
  }

  // ---------- views: SEO ----------

  var SEO_PAGES = [
    { key: "home", label: "Home", path: "/" },
    { key: "about", label: "About", path: "/about.html" },
    { key: "recipes", label: "Recipes", path: "/recipes.html" },
    { key: "contact", label: "Contact", path: "/contact.html" },
    { key: "directory", label: "Directory", path: "/directory.html" },
  ];

  function seoIssues(settings, posts, recipes) {
    var issues = [], checked = 0;
    function add(where, href, problem) { issues.push({ where: where, href: href, problem: problem }); }
    function check(x, type) {
      if (x.status !== "published" || x.noindex) return;
      checked++;
      var label = (type === "posts" ? "Post: " : "Recipe: ") + x.title;
      var href = "#/" + type + "/" + encodeURIComponent(x.id);
      var title = x.seo_title || fmtTitle(x.title);
      var desc = x.seo_description || (type === "posts" ? x.excerpt || plainMd(x.body) : x.intro);
      if (!desc) add(label, href, "No description. Google will guess one from the page.");
      if (title.length > 60) add(label, href, "Search title is " + title.length + " characters. Google usually shows about 60.");
      if (x.seo_description && x.seo_description.length > 160) add(label, href, "Search description is " + x.seo_description.length + " characters. Aim for 160 or fewer.");
      if (!x.image && !x.seo_image) add(label, href, "No share image. Link previews will use the site's default photo.");
      if (x.image && !x.image_alt) add(label, href, "Photo has no alt text, which helps image search and screen readers.");
    }
    posts.forEach(function (x) { check(x, "posts"); });
    recipes.forEach(function (x) { check(x, "recipes"); });
    SEO_PAGES.forEach(function (pg) {
      var conf = settings.pages[pg.key] || {};
      if (conf.noindex) return;
      checked++;
      if (!conf.description && !settings.default_description) add("Page: " + pg.label, "#seo-page-" + pg.key, "No description.");
    });
    return { issues: issues, checked: checked };
  }

  function viewSeo(main) {
    main.appendChild(pageHead("SEO", "SEARCH & SHARING"));
    main.appendChild(h("p", { style: "margin:-12px 0 24px;color:#5F6B68;max-width:680px" },
      "Control how the site shows up on Google and how links look when they're shared. Posts and recipes also have their own “Search & sharing” box when you edit them."));
    var body = h("div", { class: "stack" }, h("p", { style: "color:#5F6B68" }, "Loading…"));
    main.appendChild(body);

    Promise.all([loadSeo(true), api("GET", "/api/admin/posts"), api("GET", "/api/admin/recipes")]).then(function (res) {
      var m = JSON.parse(JSON.stringify(res[0]));
      var posts = res[1].items, recipes = res[2].items;
      clear(body);

      // Health check
      var health = seoIssues(res[0], posts, recipes);
      // One row per page, listing everything to fix there.
      var grouped = [];
      health.issues.forEach(function (i) {
        var g = grouped.filter(function (x) { return x.where === i.where; })[0];
        if (!g) { g = { where: i.where, href: i.href, problems: [] }; grouped.push(g); }
        g.problems.push(i.problem);
      });
      var okCount = health.checked - grouped.length;
      body.appendChild(h("section", { class: "card stack" },
        h("div", { style: "display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap" },
          h("h2", { style: "margin:0" }, "Health check"),
          h("span", { class: "pill " + (health.issues.length ? "draft" : "live") }, okCount + " of " + health.checked + " pages look good")),
        m.discourage_indexing ? h("div", { class: "notice warn" }, h("strong", null, "Search engines are switched off. "), "The whole site is hidden from Google. Turn this off below when you're ready to be found.") : null,
        grouped.length
          ? h("div", { class: "issues" }, grouped.map(function (i) {
            return h("div", { class: "issue" },
              h("div", { class: "body" }, h("strong", null, i.where), i.problems.map(function (pr) { return h("span", null, "• " + pr); })),
              h("a", { class: "btn small secondary", href: i.href, onclick: i.href.charAt(1) === "s" ? function (e) {
                e.preventDefault(); var t = document.getElementById(i.href.slice(1)); if (t) { t.open = true; t.scrollIntoView({ behavior: "smooth", block: "start" }); }
              } : null }, "Fix"));
          }))
          : h("p", { style: "margin:0;color:#5F6B68" }, "Nothing to fix. Every published page has a title, description and share image.")));

      // Site-wide settings
      var formatOpts = [
        { value: "{site} — {title}", label: "Wellness Without Limits — Page name" },
        { value: "{title} — {site}", label: "Page name — Wellness Without Limits" },
        { value: "{title} | {site}", label: "Page name | Wellness Without Limits" },
      ];
      body.appendChild(card("Site settings", [
        h("div", { class: "grid-2" },
          text(m, "site_name", "Site name", { max: 80, required: true }),
          select(m, "title_format", "Page title style", formatOpts, { hint: "How titles appear in Google and browser tabs." })),
        counted(area(m, "default_description", "Default description", { rows: 2, max: 320, hint: "Used for any page that doesn't have its own." }), 160),
        imageField(m, "default_image", null, "Default share image", { share: true, hint: "Shown when a link without its own image is shared. Wide photos (about 1200 × 630) work best." }),
        h("details", { class: "more" }, h("summary", null, "Advanced: site address, X/Twitter, search console codes"),
          h("div", { class: "stack", style: "margin-top:16px" },
            text(m, "site_url", "Main site address", { type: "url", placeholder: "https://www.yourdomain.org", hint: "Optional. If the site has its own domain, put it here so Google always links to that one, not the netlify.app address." }),
            text(m, "twitter_handle", "X / Twitter account", { placeholder: "yourhandle", max: 40 }),
            h("div", { class: "grid-2" },
              text(m, "google_verification", "Google Search Console code", { placeholder: "Paste the code or the whole meta tag", hint: "From Search Console → Add property → HTML tag." }),
              text(m, "bing_verification", "Bing Webmaster code", { placeholder: "Paste the code or the whole meta tag" })))),
        h("div", { class: "notice warn" }, check(m, "discourage_indexing", "Hide the whole site from search engines", "Use while the site is being built. Remember to turn it off at launch.")),
      ]));

      // Per-page settings
      var pagesWrap = h("div", { class: "stack" });
      SEO_PAGES.forEach(function (pg) {
        var pm = m.pages[pg.key];
        var isHome = pg.key === "home";
        pagesWrap.appendChild(h("details", { class: "page-seo", id: "seo-page-" + pg.key },
          h("summary", null, h("span", { class: "nm" }, pg.label), pm.noindex ? pill("Hidden from search", "draft") : null, h("span", { class: "path" }, pg.path)),
          h("div", { class: "stack", style: "margin-top:16px" },
            serpPreview(function () {
              return { url: location.host + pg.path, title: isHome ? fmtTitle(pm.title) : fmtTitle(pm.title || pg.label), desc: pm.description || m.default_description };
            }),
            counted(text(pm, "title", "Page title", { max: 120, placeholder: isHome ? "e.g. Because healing belongs to everyone" : pg.label,
              hint: "The site name is added automatically using your title style." }), 45),
            counted(area(pm, "description", "Description", { rows: 2, max: 320 }), 160, function () { return "uses the default description"; }),
            imageField(pm, "image", null, "Share image", { share: true, emptyText: "Uses the default share image." }),
            check(pm, "noindex", "Hide this page from search engines", pg.key === "directory" ? "On by default while the Directory is hidden from the menu. Turn it off when you launch the Directory." : null))));
      });
      body.appendChild(card("Pages", [pagesWrap]));

      // Sitemap & robots
      body.appendChild(card("Sitemap", [
        h("p", { style: "margin:0;font-size:14px;line-height:1.7" },
          "These update by themselves whenever you publish or hide something. To get listed faster, add the sitemap in ",
          h("a", { href: "https://search.google.com/search-console", target: "_blank", rel: "noopener" }, "Google Search Console"),
          " under Sitemaps."),
        h("div", { style: "display:flex;gap:10px;flex-wrap:wrap" },
          h("a", { class: "btn small secondary", href: "/sitemap.xml", target: "_blank", rel: "noopener" }, "View sitemap.xml"),
          h("a", { class: "btn small secondary", href: "/robots.txt", target: "_blank", rel: "noopener" }, "View robots.txt")),
      ]));

      var statusText = h("span", { class: "status-text" }, "");
      var saveBtn = h("button", { type: "button", class: "btn", onclick: function () {
        if (!String(m.site_name || "").trim()) { toast("Site name is required.", true); return; }
        saveBtn.disabled = true; statusText.textContent = "Saving…";
        api("PUT", "/api/admin/seo", m).then(function (r) {
          state.seo = r.settings; dirty = false; toast("SEO settings saved");
          go("#/seo", true);
        }).catch(function (e) { saveBtn.disabled = false; statusText.textContent = "Not saved"; fail(e); });
      } }, "Save SEO settings");
      body.appendChild(h("div", { class: "savebar" }, statusText, saveBtn));
    }).catch(fail);
  }

  // ---------- boot ----------

  if (location.protocol === "file:") {
    clear(app).appendChild(h("div", { class: "boot" }, "The admin needs the Netlify Functions. Run “netlify dev” in the project folder and open http://localhost:8888/admin/."));
    return;
  }
  fetch("/api/auth/session", { credentials: "same-origin" })
    .then(function (r) { if (!r.ok) throw new Error(r.status === 404 ? "no-api" : "API " + r.status); return r.json(); })
    .then(function (s) {
      state.admin = s.admin;
      if (!s.admin) return renderLogin(null, s.configured);
      return refreshUnread().catch(function () {}).then(route);
    })
    .catch(function (e) {
      clear(app).appendChild(h("div", { class: "boot" },
        e.message === "no-api" ? "The admin API isn't running here. Deploy to Netlify, or run “netlify dev” locally." : "Couldn't reach the admin API. Check your connection and refresh."));
    });
})();
