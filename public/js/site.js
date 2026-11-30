/* Wellness Without Limits — public site renderer.
 * Pages ship with static HTML. This script swaps in live content from
 * /api/public (managed in /admin) for any element marked data-wwl-render,
 * and rebuilds the menus from the navigation settings. If the API is
 * unreachable the static markup simply stays put. */
(function () {
  "use strict";

  var TONES = {
    light: { bg: "#F3DDB8", fg: "#1E2B2A", label: "#7A4A12", hero: "#6B4417", crumb: "#F3DDB8" },
    teal: { bg: "#0E7C7B", fg: "#FFFFFF", label: "#D8F1EE", hero: "#0E7C7B", crumb: "#D8F1EE" },
    dark: { bg: "#2E3A38", fg: "#FFFFFF", label: "#CFE3DD", hero: "#2E3A38", crumb: "#CFE3DD" },
  };

  // ---------- helpers ----------

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;");
  }

  function safeUrl(u) {
    u = String(u || "").trim();
    if (!u) return "#";
    var m = u.match(/^([a-z][a-z0-9+.-]*):/i);
    if (m && ["http", "https", "mailto", "tel"].indexOf(m[1].toLowerCase()) === -1) return "#";
    return u;
  }

  function img(u) {
    return esc(safeUrl(u));
  }

  function fmtDate(d) {
    if (!d) return "";
    var t = new Date(d + "T12:00:00");
    if (isNaN(t)) return "";
    return t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function byline(p, sep) {
    var date = fmtDate(p.date);
    return esc(p.author || "WWL Team") + (date ? " " + sep + " " + esc(date) : "");
  }

  function recipeUrl(r) {
    return "/recipes/" + encodeURIComponent(r.slug);
  }
  function postUrl(p) {
    return "/posts/" + encodeURIComponent(p.slug);
  }

  function tone(r) {
    return TONES[r.tone] || TONES.teal;
  }

  function slugFromPath(prefix) {
    var q = new URLSearchParams(location.search).get("slug");
    if (q) return q;
    var m = location.pathname.match(new RegExp("^/" + prefix + "/([^/?#]+)"));
    return m ? decodeURIComponent(m[1]) : "";
  }

  function normPath(p) {
    p = String(p || "").split(/[?#]/)[0];
    p = p.replace(/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "");
    return p || "/";
  }

  // ---------- data ----------

  var STATIC_FALLBACK = { nav: 1, posts: 1, recipes: 1, directory: 1 };

  function fetchStatic(include, postSlug) {
    // Used when there's no API (e.g. a plain local preview server).
    var out = {};
    return Promise.all(
      include.map(function (name) {
        if (!STATIC_FALLBACK[name]) return null;
        return fetch("/content/" + name + ".json")
          .then(function (r) { return r.ok ? r.json() : []; })
          .then(function (items) {
            out[name] = name === "nav" ? items : items.filter(function (x) { return x.status === "published"; });
          });
      })
    ).then(function () {
      if (postSlug && out.posts) {
        out.post = out.posts.filter(function (p) { return p.slug === postSlug; })[0] || null;
      }
      return out;
    });
  }

  function load(include, postSlug) {
    var url = "/api/public?include=" + include.join(",") + (postSlug ? "&post=" + encodeURIComponent(postSlug) : "");
    return fetch(url, { headers: { Accept: "application/json" } }).then(function (r) {
      if (r.status === 404) return fetchStatic(include.concat(postSlug ? ["posts"] : []), postSlug);
      if (!r.ok) throw new Error("API " + r.status);
      return r.json();
    });
  }

  // ---------- navigation ----------

  function renderNav(nav) {
    var items = (nav || []).filter(function (n) { return n.visible; });
    if (!items.length) return;
    var here = normPath(location.pathname);
    function isActive(href) {
      if (/^[a-z]+:/i.test(href) || href.charAt(0) === "#") return false;
      var h = normPath(href.charAt(0) === "/" ? href : "/" + href);
      if (h === here) return true;
      return h !== "/" && here.indexOf(h + "/") === 0;
    }
    function link(n, withActive) {
      var href = safeUrl(n.href);
      var active = withActive && isActive(href);
      var attrs = ' href="' + esc(href) + '"';
      if (n.new_tab) attrs += ' target="_blank" rel="noopener"';
      if (active) attrs += ' style="color: #0E7C7B; font-weight: 700" aria-current="page"';
      return "<a" + attrs + ">" + esc(n.label) + "</a>";
    }
    document.querySelectorAll("[data-wwl-nav]").forEach(function (el) {
      el.innerHTML = items.map(function (n) { return link(n, true); }).join("");
    });
    document.querySelectorAll("[data-wwl-footer-nav]").forEach(function (el) {
      var heading = el.querySelector("h3");
      el.innerHTML = (heading ? heading.outerHTML : "") + items.map(function (n) { return link(n, false); }).join("");
    });
  }

  // ---------- shared fragments ----------

  function toneTile(r, opts) {
    var t = tone(r);
    return (
      '<div style="width: 100%; ' + (opts.size || "aspect-ratio: 1 / 1") + "; border-radius: 12px; background: " + t.bg + "; color: " + t.fg +
      '; padding: 28px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden">' +
      '<div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px"><span style="font-size: 11px; font-weight: 600; letter-spacing: 0.1em; color: ' + t.label + '">' +
      esc(String(r.category).toUpperCase()) +
      '</span><img src="/images/logo-mark.png" alt="" aria-hidden="true" style="width: 44px; height: 44px; object-fit: contain; display: block"></div>' +
      "<span style=\"font-family: 'Bebas Neue', sans-serif; font-size: " + (opts.font || 40) + 'px; line-height: 0.95; letter-spacing: 0.01em">' + esc(r.title) + "</span></div>"
    );
  }

  function recipeVisual(r, opts) {
    if (r.image) {
      return '<img src="' + img(r.image) + '" alt="' + esc(r.image_alt) + '" loading="lazy" style="width: 100%; ' + (opts.size || "aspect-ratio: 1 / 1") + '; object-fit: cover; border-radius: 12px; display: block">';
    }
    return toneTile(r, opts);
  }

  function recipeCard(r, opts) {
    opts = opts || {};
    var meta = [r.time, r.yield].filter(Boolean).map(esc).join(" · ");
    return (
      '<a data-cat="' + esc(String(r.category).toUpperCase()) + '" href="' + recipeUrl(r) + '" style="display: flex; flex-direction: column; gap: ' + (opts.gap || 14) + 'px">' +
      recipeVisual(r, opts) +
      '<span style="font-size: 11px; font-weight: 600; letter-spacing: 0.08em; color: #0E7C7B">' + esc(String(r.category).toUpperCase()) + "</span>" +
      '<span style="font-size: 18px; font-weight: 600; line-height: 1.3; margin-top: ' + (opts.gap === 12 ? -4 : -6) + 'px">' + esc(r.title) + "</span>" +
      (meta ? '<span style="font-size: 13px; color: #5F6B68">' + meta + "</span>" : "") +
      "</a>"
    );
  }

  function placeholderThumb(w, h) {
    return '<span aria-hidden="true" style="width: ' + w + "; height: " + h + '; flex-shrink: 0; background: #E4EFE3; display: flex; align-items: center; justify-content: center"><img src="/images/logo-mark.png" alt="" style="width: 40%; height: auto; opacity: 0.6"></span>';
  }

  // ---------- renderers ----------

  var R = {};

  R["home-features"] = function (el, data) {
    var posts = (data.posts || []).filter(function (p) { return p.featured; }).slice(0, 2);
    if (!posts.length) { el.closest("[data-wwl-features-wrap]") && (el.closest("[data-wwl-features-wrap]").style.display = "none"); return; }
    var bgs = ["#111", "#2A241C"];
    el.innerHTML = posts.map(function (p, i) {
      return (
        '<a href="' + postUrl(p) + '" style="position: relative; height: 480px; background: ' + bgs[i % 2] + '; display: block; overflow: hidden">' +
        (p.image ? '<img src="' + img(p.image) + '" alt="' + esc(p.image_alt) + '" style="width: 100%; height: 72%; object-fit: cover; display: block">' : "") +
        '<div style="position: absolute; left: 0; right: 0; bottom: 0; padding: 26px; color: #fff; display: flex; flex-direction: column; gap: 10px">' +
        '<span style="align-self: flex-start; background: rgba(255,255,255,0.18); font-size: 10px; letter-spacing: 0.06em; padding: 4px 8px">' + esc(String(p.tag).toUpperCase()) + "</span>" +
        '<span style="font-size: 17px; font-weight: 600; line-height: 1.35">' + esc(p.title) + "</span>" +
        '<span style="font-size: 12px; opacity: 0.85">' + byline(p, "·") + "</span>" +
        "</div></a>"
      );
    }).join("");
  };

  R["home-latest"] = function (el, data) {
    var posts = (data.posts || []).filter(function (p) { return !p.featured; }).slice(0, 4);
    el.innerHTML = posts.map(function (p) {
      var thumb = p.image
        ? '<img src="' + img(p.image) + '" alt="' + esc(p.image_alt) + '" loading="lazy" style="width: 140px; height: 110px; object-fit: cover; flex-shrink: 0">'
        : placeholderThumb("140px", "110px");
      return (
        '<a href="' + postUrl(p) + '" style="display: flex; gap: 20px; align-items: flex-start">' + thumb +
        '<span style="display: flex; flex-direction: column; gap: 10px"><span style="font-size: 18px; font-weight: 500; line-height: 1.35">' + esc(p.title) +
        '</span><span style="font-size: 14px; color: #5F6B68">' + byline(p, "|") + "</span></span></a>"
      );
    }).join("");
  };

  R["home-recipes"] = function (el, data) {
    var recipes = (data.recipes || []).filter(function (r) { return r.homepage; }).slice(0, 8);
    if (!recipes.length) recipes = (data.recipes || []).slice(0, 4);
    el.innerHTML = recipes.map(function (r) {
      var visual = r.image
        ? '<img src="' + img(r.image) + '" alt="' + esc(r.image_alt) + '" loading="lazy" style="width: 340px; height: 330px; object-fit: cover; border-radius: 12px; display: block">'
        : toneTile(r, { size: "width: 340px; height: 330px", font: 48 }).replace("width: 100%; width: 340px", "width: 340px");
      return '<a href="' + recipeUrl(r) + '" style="flex: 0 0 340px; display: flex; flex-direction: column; gap: 14px">' + visual + '<span style="font-size: 16px; font-weight: 600">' + esc(r.title) + "</span></a>";
    }).join("");
  };

  R["recipes-featured"] = function (el, data) {
    var list = data.recipes || [];
    var r = list.filter(function (x) { return x.featured; })[0] || list[0];
    if (!r) { el.style.display = "none"; return; }
    var t = tone(r);
    var visual = r.image
      ? '<img src="' + img(r.image) + '" alt="' + esc(r.image_alt) + '" style="flex: 1 1 520px; min-width: 0; height: 460px; object-fit: cover; display: block">'
      : '<div style="flex: 1 1 520px; min-width: 0; height: 460px; background: ' + t.bg + '; display: flex; align-items: center; justify-content: center"><img src="/images/logo-mark.png" alt="" aria-hidden="true" style="width: 160px; height: 160px; object-fit: contain; opacity: 0.5"></div>';
    var meta = [["Time", r.time], ["Yield", r.yield], ["Category", r.category]]
      .filter(function (m) { return m[1]; })
      .map(function (m) { return '<span><strong style="font-weight: 600">' + m[0] + "</strong> " + esc(m[1]) + "</span>"; }).join("");
    el.innerHTML =
      '<a href="' + recipeUrl(r) + '" style="display: flex; flex-wrap: wrap; background: #fff; border-radius: 18px; overflow: hidden">' + visual +
      '<div style="flex: 1 1 380px; min-width: 0; padding: 48px; display: flex; flex-direction: column; justify-content: center; gap: 18px">' +
      '<span style="align-self: flex-start; background: #2E3A38; color: #fff; font-size: 10px; font-weight: 600; letter-spacing: 0.06em; padding: 5px 10px">RECIPE OF THE WEEK</span>' +
      "<h2 style=\"margin: 0; font-family: 'Bebas Neue', sans-serif; font-weight: 400; font-size: 54px; line-height: 0.98; color: #111\">" + esc(String(r.title).toUpperCase()) + "</h2>" +
      (r.intro ? '<p style="margin: 0; font-size: 14px; line-height: 1.8; color: #5F6B68">' + esc(r.intro) + "</p>" : "") +
      '<div style="display: flex; flex-wrap: wrap; gap: 24px; font-size: 13px; color: #1E2B2A">' + meta + "</div>" +
      '<span style="align-self: flex-start; color: #0E7C7B; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; padding: 12px 0">VIEW RECIPE →</span>' +
      "</div></a>";
  };

  R["recipes-grid"] = function (el, data) {
    el.innerHTML = (data.recipes || []).map(function (r) { return recipeCard(r); }).join("");
    document.dispatchEvent(new CustomEvent("wwl:filters"));
  };

  R["recipe-page"] = function (el, data) {
    var slug = slugFromPath("recipes");
    var list = data.recipes || [];
    var idx = -1;
    list.forEach(function (x, i) { if (x.slug === slug) idx = i; });
    var r = list[idx];
    if (!r) return notFound("recipe", "/recipes.html", "ALL RECIPES");

    setPageMeta(r.title, r.intro);
    var t = tone(r);
    var hero = document.querySelector("[data-wwl-hero]");
    var crumbColor = r.image ? "rgba(255,255,255,0.85)" : t.crumb;
    hero.style.background = r.image ? "#2F3F31" : t.hero;
    hero.querySelector("[data-wwl-hero-media]").innerHTML = r.image
      ? '<img src="' + img(r.image) + '" alt="' + esc(r.image_alt) + '" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 50%; display: block"><div style="position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.4) 45%, rgba(0,0,0,0.75) 100%)"></div>'
      : '<img src="/images/logo-mark.png" alt="" aria-hidden="true" style="position: absolute; right: 6%; bottom: -60px; width: 420px; height: 420px; object-fit: contain; opacity: 0.16; display: block">';
    var meta = [["Time", r.time], ["Yield", r.yield], ["Category", r.category]].filter(function (m) { return m[1]; });
    hero.querySelector("[data-wwl-hero-text]").innerHTML =
      '<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; color: ' + crumbColor + '">' +
      '<a href="/recipes.html" style="color: ' + crumbColor + '">RECIPES</a><span aria-hidden="true">/</span><span>' + esc(String(r.category).toUpperCase()) + "</span></div>" +
      '<h1 style="margin: 0; font-family: Marcellus, serif; font-weight: 400; font-size: clamp(40px, 5.2vw, 76px); line-height: 1.05">' + esc(r.title) + "</h1>" +
      '<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px 28px; font-size: 14px">' +
      meta.map(function (m) { return '<span><strong style="font-weight: 600">' + m[0] + "</strong> " + esc(m[1]) + "</span>"; })
        .join('<span style="width: 1px; height: 16px; background: rgba(255,255,255,0.6)"></span>') +
      "</div>";

    var steps = (r.method || []).map(function (s, i) {
      return (
        '<li style="display: flex; gap: 22px; align-items: flex-start">' +
        "<span style=\"flex-shrink: 0; width: 48px; font-family: 'Bebas Neue', sans-serif; font-size: 44px; line-height: 0.9; color: #0E7C7B\">" + (i < 9 ? "0" : "") + (i + 1) + "</span>" +
        '<p style="margin: 0; padding-top: 4px; font-size: 16px; line-height: 1.75; color: #1E2B2A">' + esc(s) + "</p></li>"
      );
    }).join("");
    var ingredients = (r.ingredients || []).map(function (s) {
      return '<li style="padding: 12px 0; border-top: 1px solid #E1E8E1">' + esc(s) + "</li>";
    }).join("");

    el.innerHTML =
      '<article style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 48px">' +
      '<a href="/recipes.html" style="align-self: flex-start; color: #0E7C7B; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; padding: 10px 0">← ALL RECIPES</a>' +
      (r.intro ? '<p style="margin: -24px 0 0; font-family: Archivo, sans-serif; font-stretch: 105%; font-weight: 500; font-size: 26px; line-height: 1.45; color: #111">' + esc(r.intro) + "</p>" : "") +
      (steps
        ? '<section style="display: flex; flex-direction: column; gap: 28px">' +
          "<h2 style=\"margin: 0; font-family: 'Bebas Neue', sans-serif; font-weight: 400; font-size: 44px; line-height: 1; color: #111\">METHOD</h2>" +
          '<ol style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 28px">' + steps + "</ol></section>"
        : "") +
      (r.tip
        ? '<aside style="background: #E4EFE3; border-radius: 14px; padding: 28px 32px; display: flex; flex-direction: column; gap: 10px">' +
          '<span style="font-size: 12px; font-weight: 700; letter-spacing: 0.1em; color: #0E7C7B">GOOD TO KNOW</span>' +
          '<p style="margin: 0; font-size: 15px; line-height: 1.75; color: #1E2B2A">' + esc(r.tip) + "</p></aside>"
        : "") +
      "</article>" +
      (ingredients
        ? '<aside style="flex: 1 1 320px; min-width: 0; background: #fff; border-radius: 16px; padding: 32px; display: flex; flex-direction: column; gap: 6px">' +
          "<h2 style=\"margin: 0; font-family: 'Bebas Neue', sans-serif; font-weight: 400; font-size: 36px; line-height: 1; color: #111\">INGREDIENTS</h2>" +
          (r.yield ? '<span style="font-size: 13px; color: #5F6B68; margin-bottom: 10px">' + esc(r.yield) + "</span>" : "") +
          '<ul style="margin: 0; padding: 0; list-style: none; font-size: 15px; line-height: 1.5; color: #1E2B2A">' + ingredients + "</ul></aside>"
        : "");

    var more = [];
    for (var i = 1; i < list.length && more.length < 3; i++) more.push(list[(idx + i) % list.length]);
    var moreEl = document.querySelector("[data-wwl-render-more]");
    if (moreEl) {
      if (!more.length) moreEl.closest("section").style.display = "none";
      else moreEl.innerHTML = more.map(function (m) { return recipeCard(m, { size: "height: auto; aspect-ratio: 4 / 3", font: 36, gap: 12 }); }).join("");
    }
  };

  R["post-page"] = function (el, data) {
    var p = data.post;
    if (!p) return notFound("article", "/", "BACK HOME");
    setPageMeta(p.title, p.excerpt || p.title);
    var hero = document.querySelector("[data-wwl-hero]");
    hero.querySelector("[data-wwl-hero-media]").innerHTML = p.image
      ? '<img src="' + img(p.image) + '" alt="' + esc(p.image_alt) + '" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 40%; display: block"><div style="position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.4) 45%, rgba(0,0,0,0.75) 100%)"></div>'
      : '<img src="/images/logo-mark.png" alt="" aria-hidden="true" style="position: absolute; right: 6%; bottom: -60px; width: 420px; height: 420px; object-fit: contain; opacity: 0.16; display: block">';
    if (!p.image) hero.style.background = "#0E7C7B";
    hero.querySelector("[data-wwl-hero-text]").innerHTML =
      '<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; color: rgba(255,255,255,0.85)">' +
      '<a href="/" style="color: rgba(255,255,255,0.85)">CONVERSATIONS</a><span aria-hidden="true">/</span><span>' + esc(String(p.tag).toUpperCase()) + "</span></div>" +
      '<h1 style="margin: 0; font-family: Marcellus, serif; font-weight: 400; font-size: clamp(38px, 4.8vw, 68px); line-height: 1.08">' + esc(p.title) + "</h1>" +
      '<div style="font-size: 14px; opacity: 0.92">' + byline(p, "·") + "</div>";

    var bodyHtml = "";
    if (p.body && window.marked && window.DOMPurify) {
      bodyHtml = window.DOMPurify.sanitize(window.marked.parse(p.body), { USE_PROFILES: { html: true } });
    } else if (p.body) {
      bodyHtml = p.body.split(/\n{2,}/).map(function (para) { return "<p>" + esc(para) + "</p>"; }).join("");
    }
    el.innerHTML =
      '<article style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 36px">' +
      '<a href="/" style="align-self: flex-start; color: #0E7C7B; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; padding: 10px 0">← BACK HOME</a>' +
      (p.excerpt ? '<p style="margin: -12px 0 0; font-family: Archivo, sans-serif; font-stretch: 105%; font-weight: 500; font-size: 26px; line-height: 1.45; color: #111">' + esc(p.excerpt) + "</p>" : "") +
      (bodyHtml
        ? '<div class="wwl-prose">' + bodyHtml + "</div>"
        : '<aside style="background: #E4EFE3; border-radius: 14px; padding: 28px 32px; display: flex; flex-direction: column; gap: 10px"><span style="font-size: 12px; font-weight: 700; letter-spacing: 0.1em; color: #0E7C7B">COMING SOON</span><p style="margin: 0; font-size: 15px; line-height: 1.75; color: #1E2B2A">This conversation is still being written. Check back soon.</p></aside>') +
      "</article>";

    var others = (data.posts || []).filter(function (x) { return x.slug !== p.slug; }).slice(0, 4);
    var side = document.querySelector("[data-wwl-render-more]");
    if (side) {
      if (!others.length) side.closest("aside").style.display = "none";
      else side.innerHTML = others.map(function (o) {
        var thumb = o.image ? '<img src="' + img(o.image) + '" alt="" loading="lazy" style="width: 96px; height: 80px; object-fit: cover; flex-shrink: 0; border-radius: 8px">' : placeholderThumb("96px", "80px");
        return '<a href="' + postUrl(o) + '" style="display: flex; gap: 16px; align-items: flex-start; padding: 14px 0; border-top: 1px solid #E1E8E1">' + thumb +
          '<span style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 15px; font-weight: 600; line-height: 1.35">' + esc(o.title) + '</span><span style="font-size: 13px; color: #5F6B68">' + byline(o, "|") + "</span></span></a>";
      }).join("");
    }
  };

  R["directory"] = function (el, data) {
    var items = data.directory || [];
    var chipsEl = document.querySelector("[data-wwl-directory-chips]");
    var countEl = document.getElementById("filter-count");
    if (!items.length) {
      if (chipsEl) chipsEl.innerHTML = "";
      if (countEl) countEl.textContent = "";
      el.innerHTML = '<div style="grid-column: 1 / -1; background: #fff; border-radius: 16px; padding: 40px; text-align: center; color: #5F6B68; font-size: 15px; line-height: 1.7">The directory is being put together. Check back soon, or <a href="/contact.html" style="color: #0E7C7B; font-weight: 600">get in touch</a> if you want to be listed.</div>';
      return;
    }
    var cats = [];
    items.forEach(function (x) { var c = String(x.category || "Other").toUpperCase(); if (cats.indexOf(c) === -1) cats.push(c); });
    var chip = function (label, on) {
      return '<button type="button" data-filter="' + esc(label) + '" aria-pressed="' + (on ? "true" : "false") + '" style="border: 1.5px solid #9DB8B4; border-radius: 999px; background: transparent; color: #1E2B2A; font: 600 12px Inter, sans-serif; letter-spacing: 0.06em; padding: 0 22px; min-height: 44px; cursor: pointer">' + esc(label) + "</button>";
    };
    if (chipsEl) chipsEl.innerHTML = chip("ALL", true) + cats.map(function (c) { return chip(c, false); }).join("");

    el.innerHTML = items.map(function (x) {
      var links = [];
      if (x.website) links.push('<a href="' + esc(safeUrl(x.website)) + '" target="_blank" rel="noopener" style="color: #0E7C7B; font-weight: 600">Website</a>');
      if (x.email) links.push('<a href="mailto:' + esc(x.email) + '" style="color: #0E7C7B; font-weight: 600">Email</a>');
      if (x.phone) links.push('<a href="tel:' + esc(String(x.phone).replace(/[^0-9+]/g, "")) + '" style="color: #0E7C7B; font-weight: 600">' + esc(x.phone) + "</a>");
      return (
        '<article data-cat="' + esc(String(x.category || "Other").toUpperCase()) + '" style="background: #fff; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column">' +
        (x.image ? '<img src="' + img(x.image) + '" alt="' + esc(x.image_alt) + '" loading="lazy" style="width: 100%; aspect-ratio: 16 / 10; object-fit: cover; display: block">' : "") +
        '<div style="padding: 26px 28px 28px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">' +
        '<span style="font-size: 11px; font-weight: 600; letter-spacing: 0.08em; color: #0E7C7B">' + esc(String(x.category || "Other").toUpperCase()) + (x.featured ? ' <span style="color: #5F6B68">· FEATURED</span>' : "") + "</span>" +
        '<h3 style="margin: 0; font-size: 20px; font-weight: 600; line-height: 1.3; color: #111">' + esc(x.name) + "</h3>" +
        (x.location ? '<span style="font-size: 13px; color: #5F6B68">' + esc(x.location) + "</span>" : "") +
        (x.summary ? '<p style="margin: 0; font-size: 14px; line-height: 1.7; color: #1E2B2A">' + esc(x.summary) + "</p>" : "") +
        (x.description
          ? '<details style="font-size: 14px; line-height: 1.7; color: #1E2B2A"><summary style="cursor: pointer; color: #0E7C7B; font-weight: 600; min-height: 32px">More about ' + esc(x.name) + "</summary>" +
            x.description.split(/\n{2,}/).map(function (para) { return '<p style="margin: 10px 0 0">' + esc(para) + "</p>"; }).join("") + "</details>"
          : "") +
        (links.length ? '<div style="display: flex; flex-wrap: wrap; gap: 18px; margin-top: auto; padding-top: 10px; font-size: 14px">' + links.join("") + "</div>" : "") +
        "</div></article>"
      );
    }).join("");
    document.dispatchEvent(new CustomEvent("wwl:filters"));
  };

  // The edge function writes proper SEO tags on Netlify. Only fill in a
  // basic title when they're missing (e.g. a plain local preview).
  function setPageMeta(title, description) {
    if (document.querySelector('meta[property="og:title"]')) return;
    document.title = "Wellness Without Limits — " + title;
    setMeta(description);
  }

  function setMeta(text) {
    var m = document.querySelector('meta[name="description"]');
    if (m && text) m.setAttribute("content", String(text).slice(0, 300));
  }

  function notFound(kind, href, label) {
    var hero = document.querySelector("[data-wwl-hero]");
    if (hero) {
      hero.style.background = "#2E3A38";
      hero.querySelector("[data-wwl-hero-text]").innerHTML =
        '<h1 style="margin: 0; font-family: Marcellus, serif; font-weight: 400; font-size: clamp(40px, 5.2vw, 76px); line-height: 1.05">We couldn\'t find that ' + kind + "</h1>";
    }
    var main = document.querySelector('[data-wwl-render$="-page"]');
    if (main) main.innerHTML = '<a href="' + href + '" style="color: #0E7C7B; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; padding: 10px 0">← ' + label + "</a>";
    var more = document.querySelector("[data-wwl-render-more]");
    if (more) (more.closest("section") || more.closest("aside")).style.display = "none";
  }

  // ---------- filters (recipes + directory) ----------

  function initFilters() {
    var count = document.getElementById("filter-count");
    function apply(cat) {
      var n = 0;
      document.querySelectorAll("[data-cat]").forEach(function (el) {
        var show = cat === "ALL" || el.getAttribute("data-cat") === cat;
        el.classList.toggle("is-hidden", !show);
        if (show) n++;
      });
      document.querySelectorAll("[data-filter]").forEach(function (c) {
        var on = c.getAttribute("data-filter") === cat;
        c.setAttribute("aria-pressed", on ? "true" : "false");
        c.style.background = on ? "#0E7C7B" : "transparent";
        c.style.color = on ? "#fff" : "#1E2B2A";
        c.style.borderColor = on ? "#0E7C7B" : "#9DB8B4";
      });
      if (count) count.textContent = "Showing " + n + (n === 1 ? " listing" : " listings");
    }
    document.addEventListener("click", function (e) {
      var c = e.target.closest && e.target.closest("[data-filter]");
      if (c) apply(c.getAttribute("data-filter"));
    });
    document.addEventListener("wwl:filters", function () {
      var on = document.querySelector('[data-filter][aria-pressed="true"]');
      apply(on ? on.getAttribute("data-filter") : "ALL");
    });
    if (document.querySelector("[data-filter]")) apply("ALL");
  }

  // ---------- hero slider ----------

  function initHeroSlider() {
    var root = document.querySelector("[data-wwl-hero-slider]");
    if (!root) return;
    var slides = Array.prototype.slice.call(root.querySelectorAll("img"));
    if (slides.length < 2) return;
    var DELAY = 6500;
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var current = 0, timer = null, paused = reduced;

    function ensureLoaded(img) {
      var src = img.getAttribute("data-src");
      if (src) { img.src = src; img.removeAttribute("data-src"); }
    }
    function show(i) {
      i = (i + slides.length) % slides.length;
      if (i === current) return;
      var next = slides[i];
      ensureLoaded(next);
      var swap = function () {
        slides[current].classList.remove("is-active");
        slides[current].setAttribute("aria-hidden", "true");
        next.classList.add("is-active");
        next.removeAttribute("aria-hidden");
        current = i;
        dots.forEach(function (d, k) { d.setAttribute("aria-current", k === i ? "true" : "false"); });
        ensureLoaded(slides[(i + 1) % slides.length]); // warm up the one after
      };
      // Wait for the photo so the crossfade never shows a blank frame.
      if (next.complete && next.naturalWidth) swap();
      else next.addEventListener("load", swap, { once: true });
    }
    function schedule() {
      clearInterval(timer);
      if (!paused && !document.hidden) timer = setInterval(function () { show(current + 1); }, DELAY);
    }

    var ctrl = document.createElement("div");
    ctrl.className = "wwl-slider-ctrl";
    var pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "pause";
    function paintPause() {
      pauseBtn.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
      pauseBtn.innerHTML = '<span aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">' +
        (paused ? '<path d="M3 1.5v9l7.5-4.5z"/>' : '<rect x="2" y="1.5" width="2.8" height="9" rx=".6"/><rect x="7.2" y="1.5" width="2.8" height="9" rx=".6"/>') + "</svg></span>";
    }
    pauseBtn.addEventListener("click", function () { paused = !paused; paintPause(); schedule(); });
    paintPause();
    ctrl.appendChild(pauseBtn);
    var dots = slides.map(function (img, k) {
      var d = document.createElement("button");
      d.type = "button";
      d.className = "dot";
      d.setAttribute("aria-label", "Show photo " + (k + 1) + " of " + slides.length);
      d.setAttribute("aria-current", k === 0 ? "true" : "false");
      d.addEventListener("click", function () { show(k); schedule(); });
      ctrl.appendChild(d);
      return d;
    });
    root.parentNode.appendChild(ctrl);

    // Swipe on touch screens.
    var startX = null;
    root.parentNode.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    root.parentNode.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50) { show(current + (dx < 0 ? 1 : -1)); schedule(); }
    }, { passive: true });

    document.addEventListener("visibilitychange", schedule);
    // Let the first photo paint, then start its slow zoom.
    requestAnimationFrame(function () { requestAnimationFrame(function () { slides[0].classList.remove("is-start"); }); });
    ensureLoaded(slides[1]);
    schedule();
  }

  // ---------- mobile menu ----------

  function initMobileMenu() {
    var nav = document.querySelector("header nav");
    var pill = nav && nav.querySelector("[data-wwl-nav]");
    if (!pill) return;

    var burger = document.createElement("button");
    burger.type = "button";
    burger.className = "wwl-burger";
    burger.setAttribute("aria-label", "Open menu");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-controls", "wwl-menu");
    burger.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>';
    nav.appendChild(burger);

    var menu = document.createElement("div");
    menu.id = "wwl-menu";
    menu.className = "wwl-menu";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    menu.setAttribute("aria-label", "Menu");
    menu.innerHTML =
      '<div class="wwl-menu-top"><a href="/" aria-label="Wellness Without Limits home"><img src="/images/logo.png" alt="Wellness Without Limits"></a>' +
      '<button type="button" class="wwl-menu-close" aria-label="Close menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<ul class="wwl-menu-links"></ul>' +
      '<div class="wwl-menu-foot"><span class="tag">Humanity. Connection. Truth.</span><div class="wwl-menu-social"></div></div>';
    document.body.appendChild(menu);
    var list = menu.querySelector(".wwl-menu-links");
    var closeBtn = menu.querySelector(".wwl-menu-close");

    // Build the panel from whatever the live menu currently shows.
    function fill() {
      list.innerHTML = "";
      Array.prototype.forEach.call(pill.querySelectorAll("a"), function (a, i) {
        var li = document.createElement("li");
        li.style.transitionDelay = 60 + i * 45 + "ms";
        var link = a.cloneNode(true);
        link.removeAttribute("style");
        li.appendChild(link);
        list.appendChild(li);
      });
      var social = menu.querySelector(".wwl-menu-social");
      social.innerHTML = "";
      var icons = nav.querySelector(":scope > div:nth-child(3)");
      if (icons) Array.prototype.forEach.call(icons.querySelectorAll("a"), function (a) {
        var c = a.cloneNode(true);
        c.removeAttribute("style");
        social.appendChild(c);
      });
    }

    function open() {
      fill();
      menu.classList.add("is-open");
      document.documentElement.classList.add("wwl-menu-open");
      burger.setAttribute("aria-expanded", "true");
      setTimeout(function () { closeBtn.focus(); }, 50);
    }
    function close(returnFocus) {
      if (!menu.classList.contains("is-open")) return;
      menu.classList.remove("is-open");
      document.documentElement.classList.remove("wwl-menu-open");
      burger.setAttribute("aria-expanded", "false");
      if (returnFocus !== false) burger.focus();
    }

    burger.addEventListener("click", open);
    closeBtn.addEventListener("click", function () { close(); });
    list.addEventListener("click", function (e) { if (e.target.closest("a")) close(false); });
    document.addEventListener("keydown", function (e) {
      if (!menu.classList.contains("is-open")) return;
      if (e.key === "Escape") return close();
      if (e.key === "Tab") {
        // Keep keyboard focus inside the open menu.
        var f = menu.querySelectorAll("a, button");
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.matchMedia("(min-width: 641px)").addEventListener("change", function (m) { if (m.matches) close(false); });
  }

  // ---------- boot ----------

  function boot() {
    initFilters();
    initHeroSlider();
    initMobileMenu();
    var targets = document.querySelectorAll("[data-wwl-render]");
    var include = ["nav"];
    var postSlug = null;
    targets.forEach(function (el) {
      var kind = el.getAttribute("data-wwl-render");
      if (/^home-(features|latest)$|^post-page$/.test(kind)) include.push("posts");
      if (/^home-recipes$|^recipes-|^recipe-page$/.test(kind)) include.push("recipes");
      if (kind === "directory") include.push("directory");
      if (kind === "post-page") postSlug = slugFromPath("posts");
    });
    include = include.filter(function (x, i) { return include.indexOf(x) === i; });

    load(include, postSlug)
      .then(function (data) {
        renderNav(data.nav);
        targets.forEach(function (el) {
          var fn = R[el.getAttribute("data-wwl-render")];
          if (fn) {
            try { fn(el, data); } catch (err) { console.error(err); }
          }
        });
        document.documentElement.setAttribute("data-wwl-ready", "");
      })
      .catch(function (err) {
        console.warn("Live content unavailable, showing built-in content.", err);
        document.documentElement.setAttribute("data-wwl-ready", "");
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
