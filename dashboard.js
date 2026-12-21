/* Zeitfeed Dashboard — leest data/latest.json + data/archive/*.json (laatste 30 dagen).
   Alle tekst gaat via textContent; links alleen http(s). Geen build, geen backend. */
(function () {
  "use strict";

  var WINDOW = 30;
  var HEAT = "217,38,28";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function safeUrl(u) {
    try {
      var x = new URL(u);
      return (x.protocol === "http:" || x.protocol === "https:") ? x.href : null;
    } catch (e) { return null; }
  }
  function getJSON(p) {
    return fetch(p, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(p + " → " + r.status);
      return r.json();
    });
  }
  function dayNum(s) { var p = s.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; }
  function isoFromNum(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function longDate(iso) {
    return new Date(dayNum(iso) * 864e5).toLocaleDateString("nl-BE",
      { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  function insightsOf(brief) {
    var out = [];
    var cats = (brief && brief.daily && brief.daily.categories) || [];
    cats.forEach(function (c) {
      (c.insights || []).forEach(function (i) { out.push({ cat: c, i: i }); });
    });
    return out;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* ── 1. Vandaag ─────────────────────────────────────────────── */
  function renderToday(latest) {
    var root = document.getElementById("vandaag");
    root.textContent = "";
    root.appendChild(el("h2", null, "Vandaag"));
    root.appendChild(el("p", "sub", "Wat de pipeline de afgelopen 24 uur oppikte."));

    var cats = (latest.daily && latest.daily.categories) || [];
    var all = insightsOf(latest);
    var nNew = all.filter(function (x) { return x.i.isNew; }).length;

    var stats = el("div", "stats");
    [[all.length, "trends"], [cats.length, "categorieën"], [nNew, "nieuw"]].forEach(function (s) {
      var d = el("div", "stat"); d.appendChild(el("b", null, String(s[0]))); d.appendChild(el("span", null, s[1]));
      stats.appendChild(d);
    });
    root.appendChild(stats);

    var age = Math.floor(Date.now() / 864e5) - dayNum(latest.date);
    if (age >= 2) {
      root.appendChild(el("p", "notice",
        "De laatste brief is " + age + " dagen oud (" + latest.date + "). De daily Action heeft waarschijnlijk niet gedraaid."));
    }
    if (cats.length < 3 || all.length < 3) {
      root.appendChild(el("p", "notice",
        "Dunne dag: " + plural(all.length, "trend", "trends") + " uit " + plural(cats.length, "categorie", "categorieën") +
        ". Lees dit als ruis, niet als stand van de cultuur."));
    }

    cats.forEach(function (c) {
      var block = el("div", "cat-block");
      block.appendChild(el("h3", "cat-title", c.label || c.id));
      var grid = el("div", "cards");
      (c.insights || []).forEach(function (i) {
        var card = el("article", "card");
        var b = el("div", "badges");
        if (i.isNew) b.appendChild(el("span", "badge new", "nieuw"));
        if (i.trajectory) b.appendChild(el("span", "badge " + i.trajectory, i.trajectory));
        if (i.daysActive > 1) b.appendChild(el("span", "badge", "dag " + i.daysActive));
        if (i.sources && i.sources.length) b.appendChild(el("span", "badge", plural(i.sources.length, "bron", "bronnen")));
        card.appendChild(b);
        card.appendChild(el("h3", null, i.trend || "(zonder titel)"));
        if (i.why_it_matters) card.appendChild(el("p", null, i.why_it_matters));
        var ul = el("ul", "links");
        (i.articles || []).slice(0, 3).forEach(function (a) {
          var href = safeUrl(a.url);
          if (!href) return;
          var li = el("li");
          var link = el("a", null, a.title || href);
          link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
          li.appendChild(link);
          if (a.source) li.appendChild(el("small", null, " · " + a.source));
          ul.appendChild(li);
        });
        if (ul.children.length) card.appendChild(ul);
        grid.appendChild(card);
      });
      block.appendChild(grid);
      root.appendChild(block);
    });
  }

  /* ── 2. Momentum ────────────────────────────────────────────── */
  function renderMomentum(dates, days) {
    var root = document.getElementById("momentum");
    root.textContent = "";
    root.appendChild(el("h2", null, "Momentum"));
    root.appendChild(el("p", "sub", "Aantal signalen per categorie, laatste " + WINDOW + " dagen. Gearceerd = geen run."));

    var totals = {}, labels = {}, grand = 0, runDays = 0;
    dates.forEach(function (d) {
      var b = days[d];
      if (!b) return;
      runDays++;
      insightsOf(b).forEach(function (x) {
        totals[x.cat.id] = (totals[x.cat.id] || 0) + 1;
        labels[x.cat.id] = x.cat.label || x.cat.id;
        grand++;
      });
    });
    var ids = Object.keys(totals).sort(function (a, b) { return totals[b] - totals[a]; });

    if (!ids.length) { root.appendChild(el("p", "notice", "Geen archiefdata in dit venster.")); return; }

    var scroll = el("div", "heat-scroll");
    var heat = el("div", "heat");
    heat.style.gridTemplateColumns = "110px repeat(" + dates.length + ", minmax(14px, 1fr))";
    heat.appendChild(el("div"));
    dates.forEach(function (d) { heat.appendChild(el("div", "collabel", String(+d.slice(8)))); });

    ids.forEach(function (id) {
      heat.appendChild(el("div", "rowlabel", labels[id] + " · " + totals[id]));
      dates.forEach(function (d) {
        var cell = el("div", "cell");
        var b = days[d];
        if (!b) {
          cell.className = "cell gap"; cell.title = d + ": geen run";
        } else {
          var n = insightsOf(b).filter(function (x) { return x.cat.id === id; }).length;
          if (n) cell.style.background = "rgba(" + HEAT + "," + Math.min(1, 0.25 + 0.25 * n) + ")";
          cell.title = labels[id] + " · " + d + ": " + plural(n, "signaal", "signalen");
        }
        heat.appendChild(cell);
      });
    });
    scroll.appendChild(heat);
    root.appendChild(scroll);

    var top = ids[0];
    root.appendChild(el("p", "legend",
      labels[top] + " is " + Math.round(100 * totals[top] / grand) + "% van alle " + grand + " signalen in dit venster; " +
      runDays + " van " + dates.length + " dagen hebben data. Een rij die vol staat zegt dus ook iets over de bronnen, niet alleen over de cultuur."));

    /* Langst levend: op pipeline-veld daysActive, niet op eigen matching. */
    var seen = {};
    dates.forEach(function (d) {
      if (!days[d]) return;
      insightsOf(days[d]).forEach(function (x) {
        var k = x.i.trend; if (!k) return;
        var r = seen[k] || (seen[k] = { trend: k, max: 0, first: d, last: d, label: x.cat.label || x.cat.id });
        r.max = Math.max(r.max, x.i.daysActive || 1);
        r.last = d;
      });
    });
    var long = Object.keys(seen).map(function (k) { return seen[k]; })
      .filter(function (r) { return r.max >= 2; })
      .sort(function (a, b) { return b.max - a.max || (a.last < b.last ? 1 : -1); })
      .slice(0, 8);

    root.appendChild(el("h3", "h3sub", "Langst levend"));
    if (!long.length) {
      root.appendChild(el("p", "sub", "Geen enkele trend bleef meer dan één dag actief in dit venster."));
    } else {
      var ul = el("ul", "rows");
      long.forEach(function (r) {
        var li = el("li");
        li.appendChild(el("span", "days", String(r.max)));
        var t = el("div");
        t.appendChild(el("div", null, r.trend));
        t.appendChild(el("div", "meta", r.label + " · laatst gezien " + r.last));
        li.appendChild(t);
        ul.appendChild(li);
      });
      root.appendChild(ul);
      root.appendChild(el("p", "legend",
        "Getal = dagen actief volgens de pipeline (daysActive). De AI herformuleert trendnamen dagelijks, dus dezelfde beweging kan onder een andere titel opnieuw verschijnen."));
    }
  }

  /* ── 3. Mega-trends ─────────────────────────────────────────── */
  function renderMega(dates, days) {
    var root = document.getElementById("mega");
    root.textContent = "";
    root.appendChild(el("h2", null, "Mega-trends"));
    root.appendChild(el("p", "sub", "Patronen die over meerdere categorieën heen lopen."));

    var map = {}, withCross = 0, runDays = 0;
    dates.forEach(function (d) {
      var b = days[d]; if (!b) return;
      runDays++;
      var mt = b.crossCategory && b.crossCategory.megaTrends;
      if (!mt || !mt.length) return;
      withCross++;
      mt.forEach(function (m) {
        if (!m.trend) return;
        var r = map[m.trend] || (map[m.trend] = { m: m, dates: [] });
        r.m = m; r.dates.push(d);
      });
    });
    var list = Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) {
        var al = a.dates[a.dates.length - 1], bl = b.dates[b.dates.length - 1];
        return al < bl ? 1 : al > bl ? -1 : 0;
      });

    root.appendChild(el("p", "legend",
      "Mega-trends verschijnen op " + withCross + " van " + runDays + " dagen met data. Op de andere dagen is er niets om te tonen."));

    if (!list.length) { root.appendChild(el("p", "notice", "Geen mega-trends in dit venster.")); return; }

    list.slice(0, 10).forEach(function (r) {
      var m = r.m, box = el("article", "mega");
      var b = el("div", "badges");
      if (m.strength) b.appendChild(el("span", "badge " + (m.strength === "sterk" ? "piekend" : ""), m.strength));
      (m.categories || []).forEach(function (c) { b.appendChild(el("span", "badge", c)); });
      b.appendChild(el("span", "badge", plural(r.dates.length, "dag", "dagen") + " · laatst " + r.dates[r.dates.length - 1]));
      box.appendChild(b);
      box.appendChild(el("h3", null, m.trend));
      if (m.summary) box.appendChild(el("p", null, m.summary));
      if (m.why_it_matters) box.appendChild(el("p", null, m.why_it_matters));
      root.appendChild(box);
    });
  }

  /* ── Start ──────────────────────────────────────────────────── */
  Promise.all([getJSON("./data/latest.json"), getJSON("./data/archive/index.json")])
    .then(function (res) {
      var latest = res[0], index = res[1];
      document.getElementById("dash-date").textContent = longDate(latest.date);

      var end = dayNum(latest.date), dates = [];
      for (var n = end - WINDOW + 1; n <= end; n++) dates.push(isoFromNum(n));

      var want = dates.filter(function (d) { return index.indexOf(d) !== -1 && d !== latest.date; });
      var days = {};
      days[latest.date] = latest;
      renderToday(latest);

      return Promise.all(want.map(function (d) {
        return getJSON("./data/archive/" + d + ".json").then(function (b) { days[d] = b; }, function () {});
      })).then(function () {
        renderMomentum(dates, days);
        renderMega(dates, days);
      });
    })
    .catch(function (e) {
      var root = document.getElementById("vandaag");
      root.textContent = "";
      root.appendChild(el("p", "notice", "Kon de data niet laden (" + e.message + "). Open dit via http(s), niet als los bestand."));
    });
})();
