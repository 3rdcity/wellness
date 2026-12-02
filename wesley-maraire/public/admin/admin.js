/* Admin panel for wesleymaraire.com. Vanilla JS, no build step.
 * Talks to /api/admin/*, /api/upload and /api/auth/* (Netlify Functions). */
(function () {
  "use strict";

  // ---------- tiny DOM helper (text is always set as text) ----------

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (k === "checked") el.checked = Boolean(v);
      else if (k === "html") el.innerHTML = v; // only ever used with the static icon SVG below
      else el.setAttribute(k, v === true ? "" : v);
    });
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
    pubs: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h6"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    out: '<path d="M14 4h6v16h-6M10 8l-4 4 4 4M6 12h10"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    homeflag: '<path d="M3 11l9-7 9 7"/><path d="M6 10v10h12V10"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1.1"/>',
  };
  function icon(name, size) {
    var s = size || 18;
    return h("span", { "aria-hidden": "true", style: "display:inline-flex",
      html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="' + s + '" height="' + s + '">' + ICONS[name] + "</svg>" });
  }

  function toast(msg, isError) {
    var t = h("div", { class: "toast" + (isError ? " error" : "") }, msg);
    document.getElementById("toasts").appendChild(t);
    setTimeout(function () { t.remove(); }, isError ? 6000 : 3000);
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
    return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function relTime(iso) {
    var s = (Date.now() - new Date(iso)) / 1000;
    if (!(s >= 0)) return "";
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
  function today() { return new Date().toISOString().slice(0, 10); }

  // ---------- API ----------

  function api(method, path, body) {
    var opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json", "X-WM-Admin": "1" } };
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

  // ---------- content types ----------

  var KINDS = [
    { id: "publication", label: "Publication", plural: "Publications" },
    { id: "talk", label: "Talk", plural: "Talks" },
    { id: "teaching", label: "Teaching", plural: "Teaching" },
  ];
  var WORK_TYPES = {
    publication: ["Journal article", "Book", "Book chapter", "Policy brief", "Report", "Working paper", "Op-ed", "Blog post"],
    talk: ["Talk", "Keynote", "Panel", "Workshop", "Podcast", "Interview"],
    teaching: ["Course", "Seminar", "Guest lecture", "Supervision"],
  };
  var CATEGORIES = ["Announcement", "Media", "Event"];
  var BUNDLED = ["hero.jpg", "wesley-portrait.jpg", "legal.jpg", "access-to-justice.jpg", "climate.jpg", "north-sea.jpg", "natural-resources.jpg"]
    .map(function (f) { return "/images/" + f; });

  // ---------- state & routing ----------

  var state = { admin: false, counts: null };
  var dirty = false;
  var app = document.getElementById("app");
  var lastHash = location.hash;

  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("hashchange", function () {
    if (dirty && !confirm("You have unsaved changes. Leave without saving?")) {
      history.replaceState(null, "", lastHash || "#/");
      return;
    }
    dirty = false;
    lastHash = location.hash;
    route();
  });
  function go(hash) {
    dirty = false;
    history.replaceState(null, "", hash);
    lastHash = hash;
    refreshCounts().catch(function () {}).then(route); // keeps the menu counts current
  }
  var onDirty = null;
  function markDirty() {
    dirty = true;
    var s = document.querySelector(".savebar .status-text");
    if (s) s.textContent = "Unsaved changes";
    if (onDirty) onDirty();
  }

  var SECTIONS = [
    { id: "", label: "Dashboard", icon: "home" },
    { id: "publications", label: "Publications & talks", icon: "pubs", count: "work" },
    { id: "articles", label: "News articles", icon: "news", count: "articles" },
  ];

  function shell(active) {
    var side = h("aside", { class: "side" });
    function navLinks() {
      return h("nav", { class: "nav", "aria-label": "Admin" }, SECTIONS.map(function (s) {
        var c = state.counts && s.count ? state.counts[s.count] : null;
        return h("a", { href: "#/" + s.id, "aria-current": s.id === active ? "page" : null, onclick: function () { side.classList.remove("open"); } },
          icon(s.icon), s.label, c !== null && c !== undefined ? h("span", { class: "count" }, c) : null);
      }));
    }
    function brand() {
      return h("a", { class: "brand", href: "#/" }, h("span", { class: "mark disp" }, "WM"),
        h("span", null, h("b", null, "Wesley Maraire"), h("small", null, "Site admin")));
    }
    append(side, [
      h("div", { style: "display:flex;justify-content:space-between;align-items:flex-start" }, brand(),
        h("button", { class: "icon-btn close-nav", type: "button", "aria-label": "Close menu", style: "color:#f5f2ec", onclick: function () { side.classList.remove("open"); } }, icon("x"))),
      navLinks(),
      h("div", { class: "foot nav" },
        h("a", { href: "/", target: "_blank", rel: "noopener" }, icon("ext"), "View the site"),
        h("a", { href: "#", onclick: function (e) { e.preventDefault(); logout(); } }, icon("out"), "Sign out")),
    ]);
    var main = h("main", { class: "main", id: "main" });
    var top = h("div", { class: "topbar" }, brand(),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Open menu", onclick: function () { side.classList.add("open"); } }, icon("menu", 22)));
    clear(app).appendChild(h("div", null, top, h("div", { class: "layout" }, side, main)));
    window.scrollTo(0, 0);
    return main;
  }

  function pageHead(title, eyebrow, actions) {
    return h("div", { class: "page-head" },
      h("div", null, eyebrow ? (typeof eyebrow === "string" ? h("p", { class: "eyebrow" }, eyebrow) : eyebrow) : null, h("h1", { class: "disp" }, title)),
      actions ? h("div", { class: "actions" }, actions) : null);
  }

  function route() {
    if (!state.admin) return renderLogin();
    var parts = (location.hash.replace(/^#\/?/, "") || "").split("/");
    var section = parts[0], id = parts[1];
    onDirty = null;
    if (section === "publications") return id ? editPublication(id, parts[2]) : listPublications(parts[2] || "all");
    if (section === "articles") return id ? editArticle(id) : listArticles();
    return dashboard();
  }

  function refreshCounts() {
    return api("GET", "/api/admin/summary").then(function (s) {
      state.counts = { work: s.publications.total + s.talks.total + s.teaching.total, articles: s.articles.total };
      return s;
    });
  }

  // ---------- auth ----------

  function renderLogin(notice, configured) {
    var pw = h("input", { class: "input", id: "pw", type: "password", autocomplete: "current-password", required: true });
    var err = h("p", { role: "alert", style: "color:var(--danger);font-size:14px", hidden: true });
    var btn = h("button", { class: "btn dark", type: "submit" }, "Sign in");
    var form = h("form", { class: "login-card", onsubmit: function (e) {
      e.preventDefault();
      btn.disabled = true; err.hidden = true;
      api("POST", "/api/auth/login", { password: pw.value })
        .then(function () { state.admin = true; return refreshCounts().catch(function () {}); })
        .then(function () { route(); })
        .catch(function (e2) { err.textContent = e2.message; err.hidden = false; btn.disabled = false; pw.select(); });
    } },
      h("span", { class: "brand" }, h("span", { class: "mark disp" }, "WM"), h("span", null, h("b", null, "Wesley Maraire"), h("small", { style: "color:var(--faint)" }, "Site admin"))),
      h("h1", { class: "disp" }, "Sign in"),
      h("p", null, notice || "Add and edit publications, talks, teaching and news."),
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

  // ---------- form helpers (bound to a model object) ----------

  var uid = 0;
  function fid() { return "f" + (++uid); }
  function field(label, control, hint, id, extra) {
    return h("div", { class: "field" }, h("label", { for: id }, label), control, extra || null, hint ? h("span", { class: "hint" }, hint) : null);
  }
  function text(model, key, label, opts) {
    opts = opts || {};
    var id = fid();
    var counter = opts.count ? h("span", { class: "counter" }) : null;
    function count() { if (counter) { var n = (input.value || "").length; counter.textContent = n + " / " + opts.count; counter.classList.toggle("over", n > opts.count); } }
    var input = h("input", {
      class: "input" + (opts.big ? " big" : ""), id: id, type: opts.type || "text", value: model[key] === null || model[key] === undefined ? "" : model[key],
      placeholder: opts.placeholder, maxlength: opts.max, required: opts.required, list: opts.list, autocomplete: "off", inputmode: opts.inputmode,
      oninput: function () { model[key] = input.value; count(); markDirty(); if (opts.onInput) opts.onInput(input.value); },
    });
    count();
    var f = field(label, input, opts.hint, id, counter);
    f.input = input;
    return f;
  }
  function area(model, key, label, opts) {
    opts = opts || {};
    var id = fid();
    var counter = opts.count ? h("span", { class: "counter" }) : null;
    function count() { if (counter) { var n = (ta.value || "").length; counter.textContent = n + " / " + opts.count; counter.classList.toggle("over", n > opts.count); } }
    var ta = h("textarea", { class: "textarea" + (opts.mono ? " mono" : ""), id: id, rows: opts.rows || 3, maxlength: opts.max, placeholder: opts.placeholder,
      oninput: function () { model[key] = ta.value; count(); markDirty(); } });
    ta.value = model[key] || "";
    count();
    var f = field(label, ta, opts.hint, id, counter);
    f.input = ta;
    return f;
  }
  function select(model, key, label, options, opts) {
    opts = opts || {};
    var id = fid();
    var sel = h("select", { class: "select", id: id, onchange: function () { model[key] = sel.value; markDirty(); } },
      options.map(function (o) { return h("option", { value: o }, o); }));
    sel.value = model[key] || options[0];
    model[key] = sel.value;
    return field(label, sel, opts.hint, id);
  }
  function check(model, key, label, hint) {
    var input = h("input", { type: "checkbox", checked: model[key], onchange: function () { model[key] = input.checked; markDirty(); } });
    return h("label", { class: "check" }, input, h("span", null, label, hint ? h("small", null, hint) : null));
  }

  // Image picker: upload (resized in the browser), choose from library, or remove.
  function imageField(model, key, altKey, label, hint) {
    var preview = h("div", { class: "preview" });
    var fileInput = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true,
      onchange: function () { if (fileInput.files[0]) doUpload(fileInput.files[0]); fileInput.value = ""; } });
    var removeBtn = h("button", { type: "button", class: "btn small danger", onclick: function () { set(""); } }, "Remove");
    function paint() {
      clear(preview);
      preview.classList.toggle("has", Boolean(model[key]));
      append(preview, model[key] ? h("img", { src: model[key], alt: "" }) : h("span", { style: "padding:16px" }, "No image. Upload one or drop it here."));
      removeBtn.hidden = !model[key];
    }
    function set(url) { model[key] = url; markDirty(); paint(); }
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
    return h("div", { class: "field" },
      h("span", { class: "label" }, label),
      h("div", { class: "imgfield" }, preview,
        h("div", { class: "btns" },
          h("button", { type: "button", class: "btn small", onclick: function () { fileInput.click(); } }, "Upload"),
          h("button", { type: "button", class: "btn small secondary", onclick: function () { openLibrary(set); } }, "Choose existing"),
          removeBtn),
        fileInput),
      hint ? h("span", { class: "hint" }, hint) : null,
      h("div", { class: "field", style: "margin-top:8px" },
        h("label", { for: altId }, "Alt text"),
        h("input", { class: "input", id: altId, value: model[altKey] || "", maxlength: 300, placeholder: "Describe the picture in a few words",
          oninput: function (e) { model[altKey] = e.target.value; markDirty(); } }),
        h("span", { class: "hint" }, "Read aloud by screen readers. Leave empty if the image is only decoration.")));
  }

  function uploadImage(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return Promise.reject(new Error("Please choose a JPG, PNG, WebP or GIF image."));
    return resize(file).then(function (blob) {
      if (blob.size > 4.5 * 1024 * 1024) throw new Error("That image is still too big after resizing. Try a smaller one.");
      var fd = new FormData();
      fd.append("file", blob, file.name.replace(/\.[^.]+$/, "") + (blob.type === "image/jpeg" ? ".jpg" : "." + blob.type.split("/")[1]));
      return api("POST", "/api/upload", fd).then(function (r) { return r.url; });
    });
  }
  // Shrinks big photos before upload (max 2000px on the long side).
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

  function openLibrary(onPick) {
    var grid = h("div", null, h("p", { class: "hint" }, "Loading…"));
    function close() { back.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    function tiles(urls) {
      return h("div", { class: "media-grid" }, urls.map(function (u) {
        return h("button", { type: "button", title: u, onclick: function () { onPick(u); close(); } }, h("img", { src: u, alt: "", loading: "lazy" }));
      }));
    }
    var back = h("div", { class: "modal-back", onclick: function (e) { if (e.target === back) close(); } },
      h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Choose an image" },
        h("div", { class: "modal-head" }, h("h2", null, "Choose an image"),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: close }, icon("x"))),
        grid));
    document.body.appendChild(back);
    document.addEventListener("keydown", onKey);
    function show(uploaded) {
      clear(grid);
      if (uploaded.length) grid.appendChild(h("div", { style: "margin-bottom:24px" }, h("h3", { class: "media-section" }, "Uploaded"), tiles(uploaded)));
      grid.appendChild(h("div", null, h("h3", { class: "media-section" }, "Site photos"), tiles(BUNDLED)));
    }
    api("GET", "/api/upload").then(function (r) { show(r.items.map(function (i) { return i.url; })); })
      .catch(function (e) { show([]); fail(e); });
  }

  // Save / publish panel shared by both editors.
  function saveBar(model, opts) {
    var statusPill = h("span", { class: "pill " + model.status }, model.status === "published" ? "Published" : "Draft");
    var statusText = h("span", { class: "status-text" }, opts.isNew ? "Not saved yet" : "Saved " + relTime(model.updated_at || model.created_at));
    var primary = h("button", { class: "btn", type: "button" });
    var secondary = h("button", { class: "btn secondary", type: "button" });
    function paint() {
      statusPill.className = "pill " + model.status;
      statusPill.textContent = model.status === "published" ? "Published" : "Draft";
      if (model.status === "published") {
        primary.textContent = opts.isNew ? "Publish" : "Save changes";
        secondary.textContent = "Unpublish (back to draft)";
        secondary.hidden = opts.isNew;
      } else {
        primary.textContent = "Publish";
        secondary.textContent = "Save as draft";
        secondary.hidden = false;
      }
    }
    function busy(b) { primary.disabled = secondary.disabled = b; }
    primary.addEventListener("click", function () {
      var prev = model.status;
      model.status = "published";
      busy(true);
      opts.save().catch(function (e) { model.status = prev; fail(e); }).finally(function () { busy(false); paint(); });
    });
    secondary.addEventListener("click", function () {
      var prev = model.status;
      model.status = "draft";
      busy(true);
      opts.save().catch(function (e) { model.status = prev; fail(e); }).finally(function () { busy(false); paint(); });
    });
    paint();
    var del = opts.isNew ? null : h("button", { class: "btn danger small", type: "button", onclick: function () {
      if (!confirm("Delete “" + (model.title || "this item") + "”? This can't be undone.")) return;
      opts.remove().catch(fail);
    } }, icon("trash", 16), "Delete");
    return h("div", { class: "savebar" }, h("div", { class: "card" },
      h("div", { class: "state" }, statusPill, statusText),
      primary, secondary,
      h("div", { class: "links" }, opts.links || null, del)));
  }

  function loadError(main, e) {
    clear(main).appendChild(h("div", { class: "panel" }, h("p", null, e.message || "Couldn't load this."), h("a", { href: "#/", class: "btn secondary" }, "Back to dashboard")));
  }

  // ---------- dashboard ----------

  function dashboard() {
    var main = shell("");
    main.appendChild(pageHead("Dashboard", "Welcome back"));
    var body = h("div", null, h("p", { class: "hint" }, "Loading…"));
    main.appendChild(body);
    refreshCounts().then(function (s) {
      shell(""); // repaint the side menu with counts
      var m = document.getElementById("main");
      m.appendChild(pageHead("Dashboard", "Welcome back", [
        h("a", { class: "btn", href: "#/publications/new/publication" }, "Add a publication"),
        h("a", { class: "btn dark", href: "#/articles/new" }, "Write a news article"),
      ]));
      function stat(n, label, sub, href) {
        return h("a", { class: "stat", href: href }, h("span", { class: "n disp" }, n), h("span", { class: "l" }, label), h("span", { class: "s" }, sub));
      }
      function pub(c) { return c.published + " live · " + (c.total - c.published) + " draft"; }
      m.appendChild(h("div", { class: "stats" },
        stat(s.publications.total, "Publications", pub(s.publications), "#/publications//publication"),
        stat(s.talks.total, "Talks & events", pub(s.talks), "#/publications//talk"),
        stat(s.teaching.total, "Teaching", pub(s.teaching), "#/publications//teaching"),
        stat(s.articles.total, "News articles", pub(s.articles), "#/articles")));
      var recent = h("div", { class: "recent" });
      if (!s.recent.length) recent.appendChild(h("p", { class: "hint" }, "Nothing yet."));
      s.recent.forEach(function (r) {
        var href = r.collection === "articles" ? "#/articles/" + r.id : "#/publications/" + r.id;
        var label = r.collection === "articles" ? "News" : (KINDS.filter(function (k) { return k.id === r.kind; })[0] || KINDS[0]).label;
        recent.appendChild(h("a", { href: href },
          h("span", { class: "pill accent" }, label), h("span", { class: "t" }, r.title),
          h("span", { class: "pill " + r.status }, r.status === "published" ? "Live" : "Draft"),
          h("span", { class: "w" }, relTime(r.updated_at))));
      });
      m.appendChild(h("div", { class: "panel" }, h("h2", null, "Recently edited"), recent));
      m.appendChild(h("div", { class: "panel" }, h("h2", null, "Quick add"), h("div", { class: "quick" },
        h("a", { class: "btn secondary", href: "#/publications/new/publication" }, "Publication"),
        h("a", { class: "btn secondary", href: "#/publications/new/talk" }, "Talk or event"),
        h("a", { class: "btn secondary", href: "#/publications/new/teaching" }, "Teaching"),
        h("a", { class: "btn secondary", href: "#/articles/new" }, "News article"))));
    }).catch(function (e) { loadError(main, e); });
  }

  // ---------- shared list bits ----------

  function searchBox(onInput) {
    var id = fid();
    return h("div", { class: "search" }, h("label", { for: id, class: "hint", style: "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)" }, "Search"),
      icon("search", 16), h("input", { id: id, type: "search", placeholder: "Search", oninput: function (e) { onInput(e.target.value.toLowerCase()); } }));
  }

  function togglePublish(collection, item, after) {
    var next = Object.assign({}, item, { status: item.status === "published" ? "draft" : "published" });
    return api("PUT", "/api/admin/" + collection + "/" + item.id, next).then(function (r) {
      toast(r.item.status === "published" ? "Published" : "Moved to drafts");
      after(r.item);
    }).catch(fail);
  }

  function thumb(item, fallback) {
    if (item.image) return h("div", { class: "thumb" }, h("img", { src: item.image, alt: "", loading: "lazy" }));
    return h("div", { class: "thumb year disp" }, fallback || "");
  }

  // ---------- publications, talks & teaching ----------

  function sortWork(items) {
    return items.slice().sort(function (a, b) { return (b.year || 0) - (a.year || 0) || (a.order || 0) - (b.order || 0); });
  }

  function listPublications(filter) {
    var main = shell("publications");
    var newKind = filter === "all" ? "publication" : filter;
    main.appendChild(pageHead("Publications & talks", "Work", [
      h("a", { class: "btn", href: "#/publications/new/" + newKind }, "Add " + (KINDS.filter(function (k) { return k.id === newKind; })[0] || KINDS[0]).label.toLowerCase()),
    ]));
    var items = [], q = "";
    var tabs = h("div", { class: "tabs", role: "group", "aria-label": "Show" });
    var list = h("div", { class: "list" }, h("p", { class: "empty" }, "Loading…"));
    main.appendChild(h("div", { class: "toolbar" }, tabs, searchBox(function (v) { q = v; paint(); })));
    main.appendChild(list);
    main.appendChild(h("p", { class: "hint", style: "margin-top:14px" },
      "The site lists everything newest year first. Use the arrows to change the order of items from the same year. The house icon puts an item in “Latest work” on the homepage (it shows three at a time)."));

    function paintTabs() {
      clear(tabs);
      [{ id: "all", plural: "All" }].concat(KINDS).forEach(function (k) {
        var n = items.filter(function (x) { return k.id === "all" || x.kind === k.id; }).length;
        tabs.appendChild(h("button", { type: "button", class: "tab", "aria-pressed": String(filter === k.id), onclick: function () {
          filter = k.id; history.replaceState(null, "", "#/publications//" + k.id); lastHash = location.hash; paintTabs(); paint();
        } }, k.plural, h("span", { class: "c" }, n)));
      });
    }

    function move(sorted, i, dir) {
      var a = sorted[i], b = sorted[i + dir];
      sorted[i] = b; sorted[i + dir] = a;
      var all = sortWork(items).filter(function (x) { return sorted.indexOf(x) === -1; });
      var ids = sorted.map(function (x) { return x.id; }).concat(all.map(function (x) { return x.id; }));
      api("POST", "/api/admin/publications/reorder", { ids: ids }).then(function (r) { items = r.items; paint(); }).catch(fail);
    }

    function paint() {
      var sorted = sortWork(items).filter(function (x) {
        if (filter !== "all" && x.kind !== filter) return false;
        return !q || [x.title, x.venue, x.authors, x.type, String(x.year)].join(" ").toLowerCase().indexOf(q) !== -1;
      });
      clear(list);
      if (!sorted.length) {
        list.appendChild(h("div", { class: "empty" }, h("p", null, q ? "Nothing matches that search." : "Nothing here yet."),
          q ? null : h("a", { class: "btn", href: "#/publications/new/" + newKind }, "Add the first one")));
        return;
      }
      sorted.forEach(function (x, i) {
        var meta = [x.type, x.venue, x.when || x.year].filter(Boolean).join(" · ");
        var sameUp = i > 0 && sorted[i - 1].year === x.year;
        var sameDown = i < sorted.length - 1 && sorted[i + 1].year === x.year;
        list.appendChild(h("div", { class: "row" },
          thumb(x, x.year),
          h("div", { style: "min-width:0" },
            h("a", { class: "title", href: "#/publications/" + x.id }, x.title),
            h("div", { class: "meta" }, meta)),
          h("div", { class: "acts" },
            h("span", { class: "pill " + x.status, style: "margin-right:6px" }, x.status === "published" ? "Live" : "Draft"),
            h("button", { class: "icon-btn" + (x.home ? " on" : ""), type: "button", title: x.home ? "On the homepage. Click to remove" : "Show on the homepage", "aria-pressed": String(Boolean(x.home)),
              onclick: function () {
                api("PUT", "/api/admin/publications/" + x.id, Object.assign({}, x, { home: !x.home }))
                  .then(function (r) { Object.assign(x, r.item); toast(r.item.home ? "Added to the homepage" : "Removed from the homepage"); paint(); }).catch(fail);
              } }, icon("homeflag")),
            h("button", { class: "icon-btn", type: "button", title: x.status === "published" ? "Unpublish" : "Publish",
              onclick: function () { togglePublish("publications", x, function (it) { Object.assign(x, it); paint(); }); } }, icon(x.status === "published" ? "eyeoff" : "eye")),
            h("button", { class: "icon-btn", type: "button", title: "Move up", disabled: !sameUp, onclick: function () { move(sorted, i, -1); } }, icon("up")),
            h("button", { class: "icon-btn", type: "button", title: "Move down", disabled: !sameDown, onclick: function () { move(sorted, i, 1); } }, icon("down")),
            h("a", { class: "icon-btn", href: "#/publications/" + x.id, title: "Edit" }, icon("edit")))));
      });
    }

    api("GET", "/api/admin/publications").then(function (r) { items = r.items; paintTabs(); paint(); }).catch(function (e) { loadError(list, e); });
    paintTabs();
  }

  function editPublication(id, kindHint) {
    var isNew = id === "new";
    var main = shell("publications");
    var load = isNew ? Promise.resolve({ item: {
      kind: KINDS.some(function (k) { return k.id === kindHint; }) ? kindHint : "publication",
      title: "", authors: "Wesley Maraire", venue: "", details: "", year: new Date().getFullYear(), when: "", city: "",
      summary: "", url: "", pdf_url: "", doi: "", image: "", image_alt: "", home: false, status: "draft", type: "",
    } }) : api("GET", "/api/admin/publications/" + id);

    load.then(function (r) {
      var m = r.item;
      if (!m.type) m.type = WORK_TYPES[m.kind][0];
      var kindLabel = function () { return (KINDS.filter(function (k) { return k.id === m.kind; })[0] || KINDS[0]).label; };

      var head = pageHead(isNew ? "New " + kindLabel().toLowerCase() : "Edit " + kindLabel().toLowerCase(),
        h("a", { class: "crumb", href: "#/publications" }, "← Publications & talks"));
      var form = h("div", { class: "stack" });
      var cite = h("div", { class: "cite" });
      main.appendChild(head);

      function save() {
        var payload = Object.assign({}, m);
        return (isNew ? api("POST", "/api/admin/publications", payload) : api("PUT", "/api/admin/publications/" + m.id, payload)).then(function (res) {
          dirty = false;
          toast(res.item.status === "published" ? "Saved. It's live on the site." : "Saved as a draft.");
          go("#/publications/" + res.item.id);
        });
      }
      function remove() {
        return api("DELETE", "/api/admin/publications/" + m.id).then(function () { toast("Deleted"); go("#/publications"); });
      }

      function paintCite() {
        clear(cite);
        var bits = [m.authors, m.year ? "(" + (m.when || m.year) + ")" : ""].filter(Boolean).join(" ");
        append(cite, [bits ? bits + ". " : "", h("strong", null, m.title || "Title"), ". "]);
        if (m.venue) append(cite, [h("em", null, m.venue), m.details ? ", " + m.details : "", ". "]);
        if (m.city) append(cite, m.city + ". ");
        if (m.doi) append(cite, "https://doi.org/" + m.doi);
      }
      onDirty = paintCite;

      function paintForm() {
        clear(form);
        var seg = h("div", { class: "segmented", role: "group", "aria-label": "Kind" }, KINDS.map(function (k) {
          return h("button", { type: "button", "aria-pressed": String(m.kind === k.id), onclick: function () {
            if (m.kind === k.id) return;
            var oldTypes = WORK_TYPES[m.kind];
            m.kind = k.id;
            if (!m.type || oldTypes.indexOf(m.type) !== -1) m.type = WORK_TYPES[k.id][0];
            head.querySelector("h1").textContent = (isNew ? "New " : "Edit ") + kindLabel().toLowerCase();
            markDirty(); paintForm();
          } }, k.label);
        }));
        var isPub = m.kind === "publication", isTalk = m.kind === "talk";
        var listId = fid();
        var types = h("datalist", { id: listId }, WORK_TYPES[m.kind].map(function (t) { return h("option", { value: t }); }));

        // DOI lookup (publications only)
        var doiBox = null;
        if (isPub) {
          var doiInput = h("input", { class: "input", placeholder: "10.1017/S0021855324000251 or a doi.org link", value: m.doi || "" });
          var doiBtn = h("button", { class: "btn dark", type: "button", onclick: function () {
            if (!doiInput.value.trim()) { doiInput.focus(); return; }
            doiBtn.disabled = true; doiBtn.textContent = "Looking up…";
            api("GET", "/api/admin/doi?doi=" + encodeURIComponent(doiInput.value.trim())).then(function (res) {
              var f = res.fields, filled = 0;
              Object.keys(f).forEach(function (k) {
                if (!f[k]) return;
                if (k === "type" && WORK_TYPES.publication.indexOf(f[k]) === -1) return;
                m[k] = f[k]; filled++;
              });
              markDirty(); paintForm();
              toast("Filled in " + filled + " fields from Crossref. Check them before publishing.");
            }).catch(fail).finally(function () { doiBtn.disabled = false; doiBtn.textContent = "Fill from DOI"; });
          } }, "Fill from DOI");
          doiBox = h("div", { class: "card" }, h("h2", null, "Start from a DOI"),
            h("p", { class: "sub" }, "Paste the DOI and we'll fill in the title, authors, journal and year from Crossref. You can edit everything after."),
            h("div", { class: "doi-row" }, doiInput, doiBtn));
        }

        append(form, [
          h("div", { class: "card" }, h("div", { class: "field" }, h("span", { class: "label" }, "What is it?"), seg)),
          doiBox,
          h("div", { class: "card" }, h("div", { class: "stack" },
            text(m, "title", "Title", { big: true, required: true, max: 300 }),
            h("div", { class: "grid2" },
              text(m, "type", "Type", { list: listId, max: 40, hint: "Pick from the list or type your own." }),
              text(m, "year", "Year", { type: "number", inputmode: "numeric", hint: "Used for sorting, newest first." })),
            types,
            isPub ? text(m, "authors", "Authors", { max: 500, placeholder: "Wesley Maraire, Co-author Name" }) : null,
            h("div", { class: "grid2" },
              text(m, "venue", isPub ? "Journal or publisher" : isTalk ? "Conference or host" : "University or institution", { max: 200 }),
              isPub ? text(m, "details", "Volume, issue, pages, publisher", { max: 200, placeholder: "vol. 20, no. 2" })
                : isTalk ? text(m, "city", "City", { max: 80 }) : text(m, "details", "Level or programme", { max: 200, placeholder: "Master's, LLM" })),
            !isPub ? text(m, "when", isTalk ? "Date" : "Term", { max: 60, placeholder: isTalk ? "12 May 2026" : "Spring 2026", hint: "Shown instead of the year, if you fill it in." }) : null,
            area(m, "summary", isPub ? "Abstract or short summary" : "Short description", { rows: 5, count: 600, max: 2000, hint: "A few plain sentences. Shown under the title." }))),
          h("div", { class: "card" }, h("h2", null, "Links"), h("p", { class: "sub" }, "Where people can read or watch it."), h("div", { class: "stack" },
            text(m, "url", isPub ? "Link to the article" : "Link (event page, recording, course page)", { max: 500, placeholder: "https://" }),
            isPub ? text(m, "pdf_url", "Open-access PDF", { max: 500, placeholder: "https://", hint: "Optional. Shown as a separate “PDF” link." }) : null,
            isPub ? text(m, "doi", "DOI", { max: 200, placeholder: "10.xxxx/xxxxx" }) : null)),
          h("div", { class: "card" }, h("h2", null, "Image"), h("p", { class: "sub" }, isTalk ? "An event photo. Used on the talks list and the homepage." : "Used on the homepage card. Publications without one show a plain tile."),
            imageField(m, "image", "image_alt", "Photo")),
          h("div", { class: "card" }, h("h2", null, "Homepage"),
            check(m, "home", "Show in “Latest work” on the homepage", "The homepage shows three at a time, with filter buttons for each kind.")),
          h("div", { class: "card" }, h("h2", null, "How it reads"), h("p", { class: "sub" }, "A citation-style preview."), cite),
        ]);
        paintCite();
      }
      paintForm();

      main.appendChild(h("div", { class: "editor" }, form, saveBar(m, {
        isNew: isNew, save: save, remove: remove,
        links: h("a", { href: "/publications", target: "_blank", rel: "noopener" }, "Open the Publications page ↗"),
      })));
    }).catch(function (e) { loadError(main, e); });
  }

  // ---------- news articles ----------

  function listArticles() {
    var main = shell("articles");
    main.appendChild(pageHead("News articles", "News", [h("a", { class: "btn", href: "#/articles/new" }, "Write an article")]));
    var items = [], q = "", cat = "";
    var tabs = h("div", { class: "tabs", role: "group", "aria-label": "Category" });
    var list = h("div", { class: "list" }, h("p", { class: "empty" }, "Loading…"));
    main.appendChild(h("div", { class: "toolbar" }, tabs, searchBox(function (v) { q = v; paint(); })));
    main.appendChild(list);
    main.appendChild(h("p", { class: "hint", style: "margin-top:14px" },
      "The star marks the featured story: it leads the News page and the homepage. Only one can be featured. Articles are listed newest first by date."));

    function paintTabs() {
      clear(tabs);
      [""].concat(CATEGORIES).forEach(function (c) {
        var n = items.filter(function (x) { return !c || x.category === c; }).length;
        tabs.appendChild(h("button", { type: "button", class: "tab", "aria-pressed": String(cat === c), onclick: function () { cat = c; paintTabs(); paint(); } },
          c ? c + (c === "Media" ? "" : "s") : "All", h("span", { class: "c" }, n)));
      });
    }
    function sorted() {
      return items.slice().sort(function (a, b) {
        if (a.date !== b.date) { if (!a.date) return 1; if (!b.date) return -1; return a.date < b.date ? 1 : -1; }
        return (a.order || 0) - (b.order || 0);
      });
    }
    function paint() {
      var rows = sorted().filter(function (x) {
        if (cat && x.category !== cat) return false;
        return !q || [x.title, x.excerpt, x.source, (x.tags || []).join(" ")].join(" ").toLowerCase().indexOf(q) !== -1;
      });
      clear(list);
      if (!rows.length) {
        list.appendChild(h("div", { class: "empty" }, h("p", null, q ? "Nothing matches that search." : "No articles here yet."),
          q ? null : h("a", { class: "btn", href: "#/articles/new" }, "Write the first one")));
        return;
      }
      rows.forEach(function (x) {
        var meta = [x.category, x.date ? fmtDate(x.date) : "No date", x.external_url ? "Links out" : null].filter(Boolean).join(" · ");
        list.appendChild(h("div", { class: "row" },
          thumb(x, x.date ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(x.date.slice(5, 7)) - 1] : "—"),
          h("div", { style: "min-width:0" },
            h("a", { class: "title", href: "#/articles/" + x.id }, x.title),
            h("div", { class: "meta" }, meta)),
          h("div", { class: "acts" },
            h("span", { class: "pill " + x.status, style: "margin-right:6px" }, x.status === "published" ? "Live" : "Draft"),
            h("button", { class: "icon-btn" + (x.featured ? " on" : ""), type: "button", title: x.featured ? "Featured story" : "Make this the featured story", "aria-pressed": String(Boolean(x.featured)),
              onclick: function () {
                api("PUT", "/api/admin/articles/" + x.id, Object.assign({}, x, { featured: !x.featured })).then(function (r) {
                  items.forEach(function (o) { if (r.item.featured && o.id !== x.id) o.featured = false; });
                  Object.assign(x, r.item);
                  toast(r.item.featured ? "Now the featured story" : "No longer featured");
                  paint();
                }).catch(fail);
              } }, icon("star")),
            h("button", { class: "icon-btn", type: "button", title: x.status === "published" ? "Unpublish" : "Publish",
              onclick: function () { togglePublish("articles", x, function (it) { Object.assign(x, it); paint(); }); } }, icon(x.status === "published" ? "eyeoff" : "eye")),
            x.status === "published" ? h("a", { class: "icon-btn", href: x.external_url || "/news/" + x.slug, target: "_blank", rel: "noopener", title: "View on the site" }, icon("ext")) : null,
            h("a", { class: "icon-btn", href: "#/articles/" + x.id, title: "Edit" }, icon("edit")))));
      });
    }
    api("GET", "/api/admin/articles").then(function (r) { items = r.items; paintTabs(); paint(); }).catch(function (e) { loadError(list, e); });
    paintTabs();
  }

  function editArticle(id) {
    var isNew = id === "new";
    var main = shell("articles");
    var load = isNew ? Promise.resolve({ item: {
      title: "", slug: "", category: "Announcement", date: today(), source: "", excerpt: "", image: "", image_alt: "", caption: "",
      body: "", tags: [], external_url: "", featured: false, seo_title: "", seo_description: "", status: "draft",
    } }) : api("GET", "/api/admin/articles/" + id);

    load.then(function (r) {
      var m = r.item;
      var slugTouched = !isNew && Boolean(m.slug);
      var tagsModel = { tags: (m.tags || []).join(", ") };
      main.appendChild(pageHead(isNew ? "New article" : "Edit article", h("a", { class: "crumb", href: "#/articles" }, "← News articles")));

      function save() {
        var payload = Object.assign({}, m, { tags: tagsModel.tags.split(",").map(function (t) { return t.trim(); }).filter(Boolean) });
        return (isNew ? api("POST", "/api/admin/articles", payload) : api("PUT", "/api/admin/articles/" + m.id, payload)).then(function (res) {
          dirty = false;
          toast(res.item.status === "published" ? "Saved. It's live on the site." : "Saved as a draft.");
          go("#/articles/" + res.item.id);
        });
      }
      function remove() {
        return api("DELETE", "/api/admin/articles/" + m.id).then(function () { toast("Deleted"); go("#/articles"); });
      }

      // Title + web address
      var slugField = text(m, "slug", "Web address", { max: 80, onInput: function (v) { slugTouched = Boolean(v); paintUrl(); } });
      var urlHint = h("span", { class: "hint" });
      slugField.appendChild(urlHint);
      function paintUrl() { urlHint.textContent = "wesleymaraire.com/news/" + (slugify(m.slug || m.title) || "…"); }
      var titleField = text(m, "title", "Headline", { big: true, required: true, max: 200, onInput: function (v) {
        if (!slugTouched) { m.slug = slugify(v); slugField.input.value = m.slug; }
        paintUrl(); paintSerp();
      } });
      paintUrl();

      // Body with write / preview
      var bodyArea = area(m, "body", "Article", { rows: 18, mono: true, max: 100000, placeholder: "Write the story here. Leave a blank line between paragraphs." });
      var previewBox = h("div", { class: "md-preview", hidden: true });
      var writeBtn = h("button", { type: "button", "aria-pressed": "true" }, "Write");
      var prevBtn = h("button", { type: "button", "aria-pressed": "false" }, "Preview");
      function showPreview(on) {
        writeBtn.setAttribute("aria-pressed", String(!on)); prevBtn.setAttribute("aria-pressed", String(on));
        bodyArea.hidden = on; previewBox.hidden = !on;
        if (on) previewBox.innerHTML = window.DOMPurify && window.marked ? window.DOMPurify.sanitize(window.marked.parse(m.body || "*Nothing written yet.*")) : "";
      }
      writeBtn.addEventListener("click", function () { showPreview(false); });
      prevBtn.addEventListener("click", function () { showPreview(true); });

      // Search preview
      var serp = h("div", { class: "serp" });
      function paintSerp() {
        clear(serp);
        append(serp, [
          h("div", { class: "u" }, "wesleymaraire.com › news › " + (slugify(m.slug || m.title) || "…")),
          h("div", { class: "t" }, (m.seo_title || m.title || "Headline") + " — Wesley Maraire"),
          h("div", { class: "d" }, (m.seo_description || m.excerpt || "Add a summary so search engines have something to show.").slice(0, 160)),
        ]);
      }
      onDirty = paintSerp;
      paintSerp();

      var form = h("div", { class: "stack" },
        h("div", { class: "card" }, h("div", { class: "stack" },
          titleField,
          slugField,
          area(m, "excerpt", "Summary", { rows: 3, count: 220, max: 600, hint: "One or two sentences under the headline, and on the news cards." }),
          h("div", { class: "grid2" },
            select(m, "category", "Category", CATEGORIES, { hint: "Matches the filter buttons on the News page." }),
            text(m, "date", "Date", { type: "date" })),
          text(m, "source", "Source", { max: 160, placeholder: "CLIMA, University of Copenhagen", hint: "Optional. Who published it first, or where it appeared." }))),
        h("div", { class: "card" }, h("div", { class: "stack" },
          h("div", { class: "md-head" }, h("h2", { style: "margin:0" }, "Story"), h("div", { class: "md-tabs" }, writeBtn, prevBtn)),
          bodyArea, previewBox,
          h("p", { class: "md-help", style: "margin:0" },
            "Formatting: ", h("code", null, "## Heading"), "  ", h("code", null, "**bold**"), "  ", h("code", null, "*italic*"), "  ",
            h("code", null, "[link text](https://…)"), "  ", h("code", null, "> quote"), "  ", h("code", null, "- list item")),
          text(tagsModel, "tags", "Tags", { max: 500, placeholder: "PluriCarb, CLIMA, MSCA", hint: "Separate with commas." }))),
        h("div", { class: "card" }, h("h2", null, "Lead image"), h("p", { class: "sub" }, "Shown at the top of the article and on news cards."),
          h("div", { class: "stack" }, imageField(m, "image", "image_alt", "Photo"), text(m, "caption", "Caption and credit", { max: 300, placeholder: "Photo: …" }))),
        h("div", { class: "card" }, h("h2", null, "Linking out"), h("p", { class: "sub" }, "For media coverage that lives on another site."),
          text(m, "external_url", "External link", { max: 500, placeholder: "https://", hint: "If you fill this in, the news cards link straight there instead of to an article page." })),
        h("div", { class: "card" }, h("h2", null, "Search & sharing"), h("p", { class: "sub" }, "Optional. Leave empty to use the headline and summary."),
          h("div", { class: "stack" }, serp,
            text(m, "seo_title", "Search title", { max: 120, count: 60 }),
            area(m, "seo_description", "Search description", { rows: 2, max: 320, count: 160 }))));

      main.appendChild(h("div", { class: "editor" }, form, h("div", null,
        saveBar(m, {
          isNew: isNew, save: save, remove: remove,
          links: !isNew && m.status === "published" ? h("a", { href: m.external_url || "/news/" + m.slug, target: "_blank", rel: "noopener" }, "View on the site ↗") : null,
        }),
        h("div", { class: "card", style: "margin-top:16px" }, check(m, "featured", "Featured story", "Leads the News page and the homepage. Featuring this one un-features the others.")))));
    }).catch(function (e) { loadError(main, e); });
  }

  // ---------- boot ----------

  api("GET", "/api/auth/session").then(function (s) {
    state.admin = s.admin;
    if (!s.admin) return renderLogin(null, s.configured);
    return refreshCounts().catch(function () {}).then(route);
  }).catch(function () { renderLogin("Couldn't reach the server. Check your connection and reload."); });
})();
