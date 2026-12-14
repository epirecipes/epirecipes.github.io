(function () {
  "use strict";

  var DATA = window.EPIRECIPES;
  var MATRIX = window.EPIRECIPES_MATRIX || {};
  var ORG = DATA.org;
  var GH = "https://github.com/" + ORG + "/";
  var DOCS = DATA.docsBase || ("https://" + ORG + ".github.io/");

  var byName = {};
  DATA.PACKAGES.forEach(function (p) { byName[p.name] = p; });
  var roleById = {};
  DATA.ROLES.forEach(function (r, i) { roleById[r.id] = { label: r.label, order: i, hint: r.hint }; });

  var state = { q: "", family: null, role: null, matrixFilter: "all", matrixQ: "" };
  var hasCatalogue = !!document.getElementById("families");

  /* ---------- tiny DOM helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  function $(id) { return document.getElementById(id); }
  function anchorId(name) { return "pkg-" + name.replace(/[^A-Za-z0-9]+/g, "-"); }
  function icon(path) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "14"); s.setAttribute("height", "14");
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  var ICON = {
    book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm0 16a2 2 0 0 0 2 2h13",
    code: "m8 8-4 4 4 4m8-8 4 4-4 4M14 5l-4 14",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  };

  function isJuliaPkg(p) {
    return (!p.lang || p.lang === "Julia") && /\.jl$/.test(p.name);
  }

  function installCommand(p) {
    return 'using Pkg; Pkg.add(url="' + GH + p.name + '")';
  }

  function ciBadgeUrl(name, wf) {
    return GH + name + "/actions/workflows/" + encodeURIComponent(wf) + "/badge.svg";
  }

  function ciActionsUrl(name, wf) {
    return GH + name + "/actions/workflows/" + encodeURIComponent(wf);
  }

  function copyText(text, btn, done) {
    var original = btn.lastChild.textContent;
    function ok() {
      btn.lastChild.textContent = done || "Copied";
      setTimeout(function () { btn.lastChild.textContent = original; }, 1400);
    }
    function fallback() {
      var ta = h("textarea", { style: "position:fixed;opacity:0" });
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) {}
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
  }

  /* ---------- package link (used by tasks, map, matrix, overview, see-also) ---------- */
  function pkgLink(name, shortLabel) {
    var p = byName[name];
    var label = shortLabel ? name.replace(/\.jl$/, "") : name;
    var target = "#" + anchorId(name);
    var attrs = {
      class: "pkg-link",
      href: hasCatalogue ? target : "packages.html" + target,
      "data-family": p ? p.family : null,
      title: name,
      text: label,
    };
    if (hasCatalogue) {
      attrs.onclick = function (e) { e.preventDefault(); reveal(name); };
    }
    return h("a", attrs);
  }

  function reveal(name) {
    if (!byName[name] || !hasCatalogue) return;
    state.q = ""; state.family = null; state.role = null;
    if ($("q")) $("q").value = "";
    applyFilters();
    var el = $(anchorId(name));
    if (!el) return;
    history.replaceState(null, "", "#" + el.id);
    el.scrollIntoView({ block: "center" });
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }

  /* ---------- cards ---------- */
  function card(p) {
    var isJulia = isJuliaPkg(p);
    var m = MATRIX[p.name];
    var base = p.name.replace(/\.jl$/, "");
    var title = h("a", { href: p.docs ? DOCS + p.name + "/" : GH + p.name }, base,
      /\.jl$/.test(p.name) ? h("span", { class: "ext", text: ".jl" }) : null);

    var badges = [
      h("span", { class: "role", text: roleById[p.role].label, title: roleById[p.role].hint }),
    ];
    if (m && m.version && m.version !== "?") {
      badges.push(h("span", { class: "badge mono", text: "v" + m.version }));
    }
    if (m && m.lean) {
      badges.push(h("span", { class: "badge accent", text: "Lean 4", title: "Includes Lean 4 formal proofs" }));
    }
    if (m && m.catlab) {
      badges.push(h("span", { class: "badge", text: "Catlab" }));
    }
    if (m && m.vignettes > 0) {
      badges.push(h("span", { class: "badge", text: m.vignettes + (m.vignettes === 1 ? " vignette" : " vignettes") }));
    }
    if (p.lang && p.lang !== "Julia") {
      badges.push(h("span", { class: "badge", text: p.lang }));
    }
    if (p.fork) {
      badges.push(h("span", { class: "badge", text: "Fork" }));
    }

    var extRow = null;
    var internalLinks = m ? [].concat(m.epiDeps || [], m.epiWeak || []) : [];
    if (internalLinks.length) {
      var list = h("div", { class: "card-exts" }, h("span", { class: "ext-label", text: "Connects:" }));
      internalLinks.forEach(function (dep) {
        if (byName[dep]) list.appendChild(pkgLink(dep, true));
        else list.appendChild(h("span", { class: "badge mono", text: dep.replace(/\.jl$/, "") }));
      });
      extRow = list;
    }

    var actions = h("div", { class: "card-actions" },
      p.docs
        ? h("a", { href: DOCS + p.name + "/" }, icon(ICON.book), "Docs")
        : h("span", { class: "no-docs", text: "README only" }),
      h("a", { href: GH + p.name }, icon(ICON.code), "Source"),
      m && m.ci
        ? h("a", { class: "ci-pill", href: ciActionsUrl(p.name, m.ci), title: "GitHub Actions CI status" },
            h("img", { src: ciBadgeUrl(p.name, m.ci), alt: p.name + " CI", loading: "lazy", height: "18" }))
        : null,
      isJulia
        ? h("button", {
            type: "button", class: "copy-install", title: installCommand(p),
            onclick: function (e) { copyText(installCommand(p), e.currentTarget); },
          }, icon(ICON.copy), "Copy install")
        : null
    );

    return h("article", { class: "card", id: anchorId(p.name), "data-family": p.family, "data-name": p.name },
      h.apply(null, ["div", { class: "card-top" }].concat(badges)),
      h("h4", null, title),
      p.pkg ? h("p", { class: "aka" }, "Package name: ", h("code", { text: p.pkg })) : null,
      h("p", { class: "blurb", text: p.blurb }),
      extRow,
      actions
    );
  }

  /* ---------- Epidemiological Scale × Workflow Stage map ---------- */
  function renderScaleMap() {
    var container = $("scale-map");
    if (!container || !DATA.SCALE_MAP) return;
    var sm = DATA.SCALE_MAP;
    var theadRow = h("tr", null, h("th", { scope: "col", text: "Epidemiological scale" }));
    sm.stages.forEach(function (st) {
      theadRow.appendChild(h("th", { scope: "col", text: st }));
    });
    var tbody = h("tbody");
    sm.rows.forEach(function (r) {
      var tr = h("tr", null,
        h("th", { scope: "row" },
          h("span", { class: "scale-name", text: r.scale }),
          h("span", { class: "scale-hint", text: r.hint })
        )
      );
      r.cells.forEach(function (cellPkgs) {
        var td = h("td");
        var stack = h("div", { class: "cell-pills" });
        cellPkgs.forEach(function (name) {
          stack.appendChild(pkgLink(name, true));
        });
        td.appendChild(stack);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    container.appendChild(
      h("figure", { class: "scale-figure" },
        h("div", { class: "scale-scroll" },
          h("table", { class: "scale-table" }, h("thead", null, theadRow), tbody)
        ),
        h("figcaption", { text: sm.caption })
      )
    );
  }

  /* ---------- render family overview (index.html) ---------- */
  function renderFamilyOverview() {
    var root = $("family-overview");
    if (!root) return;
    var MAX_PILLS = 5;
    DATA.FAMILIES.forEach(function (f) {
      var pkgs = DATA.PACKAGES.filter(function (p) { return p.family === f.id; })
        .sort(function (a, b) { return roleById[a.role].order - roleById[b.role].order; });
      var pills = h("div", { class: "cell-pills pillar-pills" });
      pkgs.slice(0, MAX_PILLS).forEach(function (p) {
        pills.appendChild(pkgLink(p.name, true));
      });
      if (pkgs.length > MAX_PILLS) {
        pills.appendChild(h("span", { class: "badge", text: "+" + (pkgs.length - MAX_PILLS) + " more" }));
      }
      var countLabel = pkgs.length + (pkgs.length === 1 ? " repository" : " repositories");
      root.appendChild(h("article", { class: "pillar-card", "data-family": f.id },
        h("div", { class: "pillar-top" },
          h("span", { class: "pillar-swatch", "aria-hidden": "true" }),
          h("span", { class: "badge", text: countLabel })
        ),
        h("h3", null, f.title),
        h("p", { class: "blurb", text: f.blurb }),
        pills,
        h("div", { class: "pillar-foot" },
          h("a", { href: "packages.html?family=" + encodeURIComponent(f.id) }, "Explore " + f.short + " \u2192")
        )
      ));
    });
  }

  /* ---------- render families & tasks & chips & counts ---------- */
  function renderFamilies() {
    var root = $("families");
    if (!root) return;
    DATA.FAMILIES.forEach(function (f) {
      var pkgs = DATA.PACKAGES.filter(function (p) { return p.family === f.id; })
        .sort(function (a, b) { return roleById[a.role].order - roleById[b.role].order; });
      var grid = h("div", { class: "grid" });
      pkgs.forEach(function (p) { grid.appendChild(card(p)); });

      var head = h("header", { class: "family-head" },
        h("h3", null, f.title, h("span", { class: "count", text: pkgs.length + (pkgs.length === 1 ? " repository" : " repositories") })),
        h("p", { text: f.blurb })
      );
      if (f.seeAlso) {
        var sa = h("p", { class: "see-also" }, "See also ");
        f.seeAlso.forEach(function (n, i) { if (i) sa.appendChild(document.createTextNode(" ")); sa.appendChild(pkgLink(n)); });
        head.appendChild(sa);
      }
      root.appendChild(h("section", { class: "family", id: "family-" + f.id, "data-family": f.id },
        head, grid));
    });
  }

  function renderTasks() {
    var ul = $("tasks");
    if (!ul) return;
    DATA.TASKS.forEach(function (t) {
      var use = h("span", { class: "use" });
      t.use.forEach(function (n) { use.appendChild(pkgLink(n)); });
      ul.appendChild(h("li", null, h("span", { class: "want", text: t.want }), use));
    });
  }

  function renderChips() {
    var fam = $("family-chips");
    var roles = $("role-chips");
    if (!fam || !roles) return;
    function famChip(id, label, n) {
      return h("button", {
        type: "button", class: "chip", "data-family": id, "data-value": id || "", "aria-pressed": id ? "false" : "true",
        onclick: function () { state.family = id; applyFilters(); },
      }, id ? h("span", { class: "dot" }) : null, label, h("span", { class: "n", text: String(n) }));
    }
    fam.appendChild(famChip(null, "All", DATA.PACKAGES.length));
    DATA.FAMILIES.forEach(function (f) {
      var n = DATA.PACKAGES.filter(function (p) { return p.family === f.id; }).length;
      fam.appendChild(famChip(f.id, f.short, n));
    });

    DATA.ROLES.forEach(function (r) {
      roles.appendChild(h("button", {
        type: "button", class: "chip", "data-value": r.id, "aria-pressed": "false", title: r.hint,
        onclick: function () { state.role = state.role === r.id ? null : r.id; applyFilters(); },
        text: r.label,
      }));
    });
  }

  function renderCounts() {
    var nJulia = DATA.PACKAGES.filter(isJuliaPkg).length;
    document.querySelectorAll('[data-stat="julia"]').forEach(function (el) { el.textContent = String(nJulia); });
    document.querySelectorAll('[data-stat="packages"]').forEach(function (el) { el.textContent = String(DATA.PACKAGES.length); });
  }

  /* ---------- compatibility & weakdep matrix ---------- */
  function renderMatrix() {
    var body = $("matrix-body");
    var chips = $("matrix-chips");
    if (!body || !chips) return;

    var names = Object.keys(MATRIX).sort();
    var filters = [
      { id: "all", label: "All Julia", fn: function () { return true; } },
      { id: "weak", label: "With weakdeps", fn: function (m) { return (m.epiWeak && m.epiWeak.length > 0) || (m.extWeak && m.extWeak.length > 0); } },
      { id: "lean", label: "With Lean 4 proofs", fn: function (m) { return !!m.lean; } },
      { id: "catlab", label: "Catlab / ACT", fn: function (m) { return !!m.catlab; } },
    ];

    function paint() {
      body.textContent = "";
      var active = filters.filter(function (f) { return f.id === state.matrixFilter; })[0] || filters[0];
      var terms = state.matrixQ.toLowerCase().split(/\s+/).filter(Boolean);
      var shown = 0;
      names.forEach(function (name) {
        var m = MATRIX[name];
        var p = byName[name];
        if (!active.fn(m)) return;
        if (terms.length) {
          var hay = (name + " " + (m.pkg || "") + " " + (m.julia || "") + " " +
            (m.epiDeps || []).join(" ") + " " + (m.epiWeak || []).join(" ") + " " + (m.extWeak || []).join(" ") + " " +
            (m.lean ? "lean lean4" : "") + " " + (m.catlab ? "catlab act" : "") + " " +
            (p && p.tags ? p.tags : "")).toLowerCase();
          if (!terms.every(function (t) { return hay.indexOf(t) !== -1; })) return;
        }
        shown++;
        var archBadges = [];
        if (m.catlab) archBadges.push(h("span", { class: "badge", text: "Catlab" }));
        if (m.lean) archBadges.push(h("span", { class: "badge accent", text: "Lean 4" }));
        if (!archBadges.length) archBadges.push(h("span", { class: "muted", text: "—" }));
        var arch = h.apply(null, ["div", { class: "arch-pills" }].concat(archBadges));

        var epiCell = h("div", { class: "cell-pills" });
        var internal = [].concat(m.epiDeps || [], m.epiWeak || []);
        if (internal.length) {
          internal.forEach(function (dep) {
            if (byName[dep]) epiCell.appendChild(pkgLink(dep, true));
            else epiCell.appendChild(h("span", { class: "badge mono", text: dep.replace(/\.jl$/, "") }));
          });
        } else {
          epiCell.appendChild(h("span", { class: "muted", text: "—" }));
        }

        var extCell = h("div", { class: "cell-pills" });
        if (m.extWeak && m.extWeak.length) {
          m.extWeak.forEach(function (w) { extCell.appendChild(h("span", { class: "badge mono", text: w })); });
        } else {
          extCell.appendChild(h("span", { class: "muted", text: "—" }));
        }

        var docsCell = (p && p.docs)
          ? h("a", { href: DOCS + name + "/", text: "Manual" })
          : h("span", { class: "muted", text: "—" });

        body.appendChild(h("tr", null,
          h("td", null, pkgLink(name, false)),
          h("td", { class: "mono", text: "v" + m.version }),
          h("td", { class: "mono", text: m.julia + "+" }),
          h("td", null, arch),
          h("td", { class: "mono", text: m.vignettes ? String(m.vignettes) : "—" }),
          h("td", null, m.ci
            ? h("a", { href: ciActionsUrl(name, m.ci) },
                h("img", { src: ciBadgeUrl(name, m.ci), alt: name + " CI", loading: "lazy", height: "18" }))
            : h("span", { class: "muted", text: "—" })),
          h("td", null, docsCell),
          h("td", null, epiCell),
          h("td", null, extCell)
        ));
      });
      $("matrix-count").textContent = "Showing " + shown + " of " + names.length + " Julia packages";
      chips.querySelectorAll(".chip").forEach(function (c) {
        c.setAttribute("aria-pressed", String(c.dataset.value === state.matrixFilter));
      });
    }

    filters.forEach(function (f) {
      var n = names.filter(function (k) { return f.fn(MATRIX[k]); }).length;
      chips.appendChild(h("button", {
        type: "button", class: "chip", "data-value": f.id,
        "aria-pressed": String(f.id === state.matrixFilter),
        onclick: function () { state.matrixFilter = f.id; paint(); },
      }, f.label, h("span", { class: "n", text: String(n) })));
    });
    var mq = $("matrix-q");
    if (mq) {
      mq.addEventListener("input", function () { state.matrixQ = mq.value; paint(); });
    }
    paint();
  }

  /* ---------- filtering ---------- */
  function matches(p, terms) {
    if (state.family && p.family !== state.family) return false;
    if (state.role && p.role !== state.role) return false;
    if (!terms.length) return true;
    var m = MATRIX[p.name];
    var extra = m ? (" " + (m.epiDeps || []).join(" ") + " " + (m.epiWeak || []).join(" ") + " " + (m.extWeak || []).join(" ") + (m.lean ? " lean4" : "") + (m.catlab ? " catlab" : "")) : "";
    var hay = (p.name + " " + (p.pkg || "") + " " + p.blurb + " " + (p.tags || "") + " " +
      roleById[p.role].label + " " + (p.lang || "Julia") + extra).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function applyFilters() {
    if (!hasCatalogue) return;
    var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    DATA.FAMILIES.forEach(function (f) {
      var sec = $("family-" + f.id), any = false;
      sec.querySelectorAll(".card").forEach(function (el) {
        var ok = matches(byName[el.dataset.name], terms);
        el.hidden = !ok;
        if (ok) { any = true; shown++; }
      });
      sec.hidden = !any;
    });
    document.querySelectorAll("#family-chips .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", String((c.dataset.value || null) === state.family));
    });
    document.querySelectorAll("#role-chips .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", String(c.dataset.value === state.role));
    });
    var filtered = !!(terms.length || state.family || state.role);
    $("empty").hidden = shown > 0;
    $("result-count").textContent = filtered
      ? "Showing " + shown + " of " + DATA.PACKAGES.length + " repositories"
      : "";
  }

  /* ---------- repositories not yet in the catalogue ---------- */
  function checkUncatalogued() {
    if (!$("uncatalogued-grid") || !$("uncatalogued")) return;
    var KEY = "epirecipes-repos-v1";
    function show(repos) {
      var hidden = DATA.HIDDEN || [];
      var extra = repos.filter(function (r) {
        return !byName[r.name] && hidden.indexOf(r.name) === -1 && r.name !== ORG + ".github.io" && r.name !== ".github";
      });
      if (!extra.length) return;
      var grid = $("uncatalogued-grid");
      extra.forEach(function (r) {
        grid.appendChild(h("article", { class: "card" },
          h("h4", null, h("a", { href: GH + r.name, text: r.name })),
          h("p", { class: "blurb", text: r.description || "No description yet." })
        ));
      });
      $("uncatalogued").hidden = false;
    }
    try {
      var cached = sessionStorage.getItem(KEY);
      if (cached) return show(JSON.parse(cached));
    } catch (e) {}
    if (!window.fetch || location.protocol === "file:") return;
    fetch("https://api.github.com/orgs/" + ORG + "/repos?type=public&per_page=100&sort=created")
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (list) {
        var repos = list.filter(function (r) { return !r.archived; })
          .map(function (r) { return { name: r.name, description: r.description }; });
        try { sessionStorage.setItem(KEY, JSON.stringify(repos)); } catch (e) {}
        show(repos);
      })
      .catch(function () {});
  }

  /* ---------- hero: stochastic SIR epidemic on a spatial contact network ---------- */
  function heroEpidemic() {
    var canvas = $("hero-epi");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, dpr = 1;
    var nodes = [], edges = [], timer = null, visible = true;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // State: 0 = Susceptible, 1 = Infectious, 2 = Recovered
    var BETA = 0.16, GAMMA = 0.08, WANE = 0.015;

    function colors() {
      var cs = getComputedStyle(document.documentElement);
      return {
        infected: cs.getPropertyValue("--accent").trim(),
        recovered: cs.getPropertyValue("--signal").trim(),
        muted: cs.getPropertyValue("--muted").trim(),
        line: cs.getPropertyValue("--line").trim(),
      };
    }
    var col = colors();

    function resize() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);

      var count = Math.max(48, Math.min(115, Math.round((W * H) / 6200)));
      nodes = [];
      for (var i = 0; i < count; i++) {
        nodes.push({
          x: 20 + Math.random() * Math.max(20, W - 40),
          y: 20 + Math.random() * Math.max(20, H - 40),
          s: 0,
          next: 0,
          nbrs: [],
        });
      }
      var maxDist = Math.max(70, Math.min(125, Math.sqrt((W * H) / count) * 1.45));
      var maxD2 = maxDist * maxDist;
      edges = [];
      for (var a = 0; a < nodes.length; a++) {
        for (var b = a + 1; b < nodes.length; b++) {
          var dx = nodes[a].x - nodes[b].x, dy = nodes[a].y - nodes[b].y;
          if (dx * dx + dy * dy <= maxD2 && nodes[a].nbrs.length < 6 && nodes[b].nbrs.length < 6) {
            edges.push([a, b]);
            nodes[a].nbrs.push(b);
            nodes[b].nbrs.push(a);
          }
        }
      }
      // Seed a few infectious nodes on the right half for immediate visual structure
      var seeded = 0;
      for (var k = 0; k < nodes.length && seeded < 3; k++) {
        if (nodes[k].x > W * 0.45 && nodes[k].nbrs.length >= 2) {
          nodes[k].s = 1;
          seeded++;
        }
      }
      for (var warm = 0; warm < 8; warm++) step();
      draw();
    }

    function step() {
      var infCount = 0;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i], ns = n.s;
        if (n.s === 0) {
          for (var j = 0; j < n.nbrs.length; j++) {
            if (nodes[n.nbrs[j]].s === 1 && Math.random() < BETA) {
              ns = 1;
              break;
            }
          }
        } else if (n.s === 1) {
          if (Math.random() < GAMMA) ns = 2;
        } else if (n.s === 2) {
          if (Math.random() < WANE) ns = 0;
        }
        n.next = ns;
      }
      for (var u = 0; u < nodes.length; u++) {
        nodes[u].s = nodes[u].next;
        if (nodes[u].s === 1) infCount++;
      }
      if (infCount === 0 && nodes.length) {
        var idx = Math.floor(Math.random() * nodes.length);
        nodes[idx].s = 1;
      }
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Contact edges
      ctx.lineWidth = 1;
      for (var e = 0; e < edges.length; e++) {
        var u = nodes[edges[e][0]], v = nodes[edges[e][1]];
        var active = u.s === 1 || v.s === 1;
        ctx.strokeStyle = active ? col.infected : col.line;
        ctx.globalAlpha = active ? 0.32 : 0.4;
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.lineTo(v.x, v.y);
        ctx.stroke();
      }

      // Nodes by state
      for (var s = 0; s <= 2; s++) {
        ctx.fillStyle = s === 1 ? col.infected : (s === 2 ? col.recovered : col.muted);
        ctx.globalAlpha = s === 1 ? 0.88 : (s === 2 ? 0.42 : 0.25);
        ctx.beginPath();
        var rad = s === 1 ? 4.2 : 3.0;
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i].s !== s) continue;
          ctx.moveTo(nodes[i].x + rad, nodes[i].y);
          ctx.arc(nodes[i].x, nodes[i].y, rad, 0, 6.2832);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function tick() { step(); draw(); }
    function run() {
      var should = visible && !document.hidden && !reduce;
      if (should && !timer) timer = setInterval(tick, 260);
      else if (!should && timer) { clearInterval(timer); timer = null; }
    }

    resize();
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    document.addEventListener("visibilitychange", run);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; run(); }).observe(canvas);
    }
    document.addEventListener("epirecipes:theme", function () { col = colors(); draw(); });
    run();
  }

  /* ---------- theme ---------- */
  function initTheme() {
    $("theme-toggle").addEventListener("click", function () {
      var root = document.documentElement;
      var dark = root.dataset.theme
        ? root.dataset.theme === "dark"
        : window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.dataset.theme = dark ? "light" : "dark";
      try { localStorage.setItem("epirecipes-theme", root.dataset.theme); } catch (e) {}
      document.dispatchEvent(new Event("epirecipes:theme"));
    });
  }

  /* ---------- init ---------- */
  if (hasCatalogue && window.URLSearchParams) {
    var params = new URLSearchParams(location.search);
    var pf = params.get("family");
    if (pf && DATA.FAMILIES.some(function (f) { return f.id === pf; })) state.family = pf;
    var pr = params.get("role");
    if (pr && roleById[pr]) state.role = pr;
    var pq = params.get("q");
    if (pq) {
      state.q = pq;
      if ($("q")) $("q").value = pq;
    }
  }

  renderCounts();
  renderFamilyOverview();
  renderScaleMap();
  renderTasks();
  renderChips();
  renderFamilies();
  renderMatrix();
  applyFilters();
  initTheme();
  heroEpidemic();
  checkUncatalogued();

  var q = $("q");
  var mq = $("matrix-q");
  var searchBox = q || mq;
  if (q) {
    q.addEventListener("input", function () { state.q = q.value; applyFilters(); });
  }
  if ($("clear-filters")) {
    $("clear-filters").addEventListener("click", function () {
      state.q = ""; state.family = null; state.role = null;
      if (q) { q.value = ""; q.focus(); }
      applyFilters();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (!searchBox) return;
    if (e.key === "/" && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault(); searchBox.focus();
    } else if (e.key === "Escape" && document.activeElement === searchBox) {
      searchBox.value = "";
      searchBox.dispatchEvent(new Event("input"));
      searchBox.blur();
    }
  });
  document.querySelectorAll("[data-copy-from]").forEach(function (btn) {
    btn.addEventListener("click", function () { copyText($(btn.dataset.copyFrom).textContent, btn); });
  });

  if (/^#pkg-/.test(location.hash)) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) { target.scrollIntoView({ block: "center" }); target.classList.add("flash"); }
  }
})();
