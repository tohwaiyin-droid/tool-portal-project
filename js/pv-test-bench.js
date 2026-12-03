// Series/Parallel & Bypass Diode Test Bench.
// Part 1 is the teaching model: plain maths, no page code, so it can be tested in Node.
// Part 2 (further down) draws the circuit and the graph in the browser.

// ---------- Part 1: the teaching model ----------

// Every healthy cell is rated 0.5 V and 0.5 W at its best power point, so 1 A.
var V_RATED = 0.5;                    // volts at the best power point
var P_RATED = 0.5;                    // watts at the best power point
var I_RATED = P_RATED / V_RATED;      // 1 amp at the best power point
var V_OC = 0.6;                       // open-circuit volts (no current flowing)
var DROOP = 0.05;                     // the slight slope of the flat part of the line
var I_SC = I_RATED / (1 - DROOP);     // short-circuit amps, just above 1 A
var R_REV = 5;                        // ohms: how hard a cell resists being pushed backwards
var V_DIODE = 0.5;                    // volts across a conducting bypass diode
var MIN_LIGHT = 0.01;                 // a fully shaded cell still makes 1% of its current
var WARM_AT = P_RATED;                // absorbing this much (W) or more: "Warm"
var DANGER_AT = 3 * P_RATED;          // absorbing this much (W) or more: "Danger"
var SWEEP_STEPS = 600;                // points used to draw the I-V curve
var MAX_SHADED = 3;                   // how many cells can be shaded at once

function lightOf(shade) {
  return Math.max(1 - shade, MIN_LIGHT);
}

// Voltage across one cell when a given current flows through it.
// The cell's line always falls, so this can be written directly (no solver needed).
// With a bypass diode the voltage cannot go below -V_DIODE.
function cellVoltage(current, shade, diode) {
  var isc = I_SC * lightOf(shade);
  var knee = isc * (1 - DROOP);
  var v;
  if (current > isc) v = -(current - isc) * R_REV;                  // pushed backwards (reverse bias)
  else if (current >= knee) v = V_RATED * (1 - current / isc) / DROOP; // the flat, sloping part
  else v = V_OC - (V_OC - V_RATED) * current / knee;                 // the steep drop to open-circuit
  if (diode && v < -V_DIODE) v = -V_DIODE;
  return v;
}

// Current a cell makes at a given voltage across it (the same line, read the other way).
function cellCurrent(v, shade) {
  var isc = I_SC * lightOf(shade);
  if (v < 0) return isc - v / R_REV;
  if (v <= V_RATED) return isc * (1 - DROOP * v / V_RATED);
  return isc * (1 - DROOP) * (V_OC - v) / (V_OC - V_RATED);
}

// Series: cells in one string share the current, so their voltages add.
function stringVoltage(current, shades, diode) {
  var total = 0;
  for (var i = 0; i < shades.length; i++) total += cellVoltage(current, shades[i], diode);
  return total;
}

// Current in one string at a given string voltage, found by halving a search range.
function stringCurrent(vt, shades, diode) {
  if (stringVoltage(0, shades, diode) <= vt) return 0;
  var lo = 0, hi = 3;
  for (var n = 0; n < 60; n++) {
    var mid = (lo + hi) / 2;
    if (stringVoltage(mid, shades, diode) > vt) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// Is this cell one of the shaded ones? config.shadedCells is a list of { string, index }.
function isShaded(config, stringIndex, cellIndex) {
  for (var i = 0; i < config.shadedCells.length; i++) {
    var s = config.shadedCells[i];
    if (s.string === stringIndex && s.index === cellIndex) return true;
  }
  return false;
}

// The shading of each cell in one string (every shaded cell gets the same amount).
function shadesFor(config, stringIndex) {
  var shades = [];
  for (var c = 0; c < config.nSeries; c++) {
    shades.push(isShaded(config, stringIndex, c) ? config.shading : 0);
  }
  return shades;
}

// Parallel: strings share the voltage, so their currents add.
function arrayCurrent(vt, config) {
  var total = 0;
  for (var r = 0; r < config.nParallel; r++) {
    total += stringCurrent(vt, shadesFor(config, r), config.diodes);
  }
  return total;
}

// The whole I-V curve plus its best power point.
function sweep(config) {
  var voc = config.nSeries * V_OC;
  var points = [];
  var best = { v: 0, i: 0, p: -1 };
  for (var k = 0; k <= SWEEP_STEPS; k++) {
    var v = voc * k / SWEEP_STEPS;
    var i = arrayCurrent(v, config);
    var p = v * i;
    points.push({ v: v, i: i, p: p });
    if (p > best.p) best = { v: v, i: i, p: p };
  }
  return { points: points, mpp: best, voc: voc };
}

function rate(absorbed) {
  if (absorbed >= DANGER_AT) return "Danger";
  if (absorbed >= WARM_AT) return "Warm";
  return "OK";
}

// Every cell's voltage, current and power at one array voltage.
function details(config, vt) {
  var strings = [];
  var arrayI = 0;
  var diodeLoss = 0;
  var hottest = { string: 0, index: 0, absorbed: 0 };

  for (var r = 0; r < config.nParallel; r++) {
    var shades = shadesFor(config, r);
    var current = stringCurrent(vt, shades, config.diodes);
    var cells = [];
    for (var c = 0; c < config.nSeries; c++) {
      var v = cellVoltage(current, shades[c], config.diodes);
      var clamped = config.diodes && cellVoltage(current, shades[c], false) < -V_DIODE;
      var iCell = clamped ? cellCurrent(-V_DIODE, shades[c]) : current;
      var iDiode = clamped ? current - iCell : 0;
      var power = v * iCell;                    // negative means the cell is absorbing power
      var absorbed = Math.max(0, -power);
      diodeLoss += V_DIODE * iDiode;
      cells.push({ v: v, iCell: iCell, iDiode: iDiode, power: power, absorbed: absorbed });
      if (absorbed > hottest.absorbed) hottest = { string: r, index: c, absorbed: absorbed };
    }
    strings.push({ current: current, cells: cells });
    arrayI += current;
  }

  return { v: vt, i: arrayI, p: vt * arrayI, strings: strings, diodeLoss: diodeLoss, hottest: hottest };
}

// Everything the page needs. mode: "mpp" | "sc" | "oc" | "custom"; fraction is used for "custom"
// and is a share (0 to 1) of the array's open-circuit voltage.
function analyse(config, mode, fraction) {
  var clean = {
    nSeries: config.nSeries, nParallel: config.nParallel,
    shadedCells: config.shadedCells,
    shading: 0, diodes: config.diodes
  };
  var curve = sweep(config);
  var cleanCurve = sweep(clean);
  var voc = curve.voc;

  var vt;
  if (mode === "sc") vt = 0;
  else if (mode === "oc") vt = voc;
  else if (mode === "mpp") vt = curve.mpp.v;
  else vt = Math.min(Math.max(fraction, 0), 1) * voc;

  var op = details(config, vt);
  var maxCurrent = I_SC * lightOf(config.shading);
  var hotCell = op.strings[op.hottest.string].cells[op.hottest.index];

  // What is happening to each shaded cell, and which one is in the most trouble (lowest voltage).
  var shadedCells = config.shadedCells.map(function (sc) {
    var cell = op.strings[sc.string].cells[sc.index];
    return {
      string: sc.string, index: sc.index, v: cell.v, absorbed: cell.absorbed,
      iDiode: cell.iDiode, conducting: cell.iDiode > 1e-6,
      stringCurrent: op.strings[sc.string].current, maxCurrent: maxCurrent
    };
  });
  var worst = null;
  shadedCells.forEach(function (c) { if (!worst || c.v < worst.v) worst = c; });

  // Every bypass diode that is conducting, anywhere in the array.
  var diodeCells = [];
  var diodeCurrent = 0;
  op.strings.forEach(function (st, r) {
    st.cells.forEach(function (cell, c) {
      if (cell.iDiode > 1e-6) { diodeCells.push({ string: r, index: c, iDiode: cell.iDiode }); diodeCurrent += cell.iDiode; }
    });
  });

  return {
    config: config,
    voc: voc,
    curve: curve,
    cleanCurve: cleanCurve,
    op: op,
    lossPct: Math.max(0, (1 - curve.mpp.p / cleanCurve.mpp.p) * 100),
    shadedCells: shadedCells,
    worstShaded: worst,
    diodes: { cells: diodeCells, current: diodeCurrent },
    hottest: {
      string: op.hottest.string, index: op.hottest.index,
      v: hotCell.v, absorbed: op.hottest.absorbed,
      rating: rate(op.hottest.absorbed), multiple: op.hottest.absorbed / P_RATED
    }
  };
}

// ---------- Part 2: the page (skipped when loaded outside a browser, e.g. in tests) ----------

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var $ = function (id) { return document.getElementById(id); };
    var form = $("bench-form");
    // The shaded cells, oldest first. Pressing a cell toggles it; a fourth press replaces the oldest.
    var state = { shaded: [{ string: 0, index: 1 }] };
    var last = null;
    var gridKey = "";

    // Display helpers. Numbers round for display; the minus sign is a real minus.
    function fmt(number, decimals) { return String(Number(number.toFixed(decimals))); }
    function volts(v) { return (v < -0.0005 ? "−" : "") + Math.abs(v).toFixed(2) + " V"; }
    function watts(w) { return fmt(w, 2) + " W"; }
    function amps(a) { return fmt(a, 2) + " A"; }

    function readConfig() {
      var nSeries = Number($("series").value);
      var nParallel = Number($("parallel").value);
      // If the grid got smaller, move any shaded cell that no longer exists to the nearest one (no duplicates).
      var kept = [];
      state.shaded.forEach(function (s) {
        var moved = { string: Math.min(s.string, nParallel - 1), index: Math.min(s.index, nSeries - 1) };
        var duplicate = kept.some(function (k) { return k.string === moved.string && k.index === moved.index; });
        if (!duplicate) kept.push(moved);
      });
      state.shaded = kept;
      return {
        nSeries: nSeries,
        nParallel: nParallel,
        shadedCells: state.shaded.slice(),
        shading: Number($("shading").value) / 100,
        diodes: $("diodes").checked
      };
    }

    // ----- circuit drawing -----
    function buildGrid(cfg) {
      var key = cfg.nSeries + "x" + cfg.nParallel;
      if (key === gridKey) return;
      gridKey = key;
      var box = $("circuit");
      box.textContent = "";
      for (var r = 0; r < cfg.nParallel; r++) {
        var row = document.createElement("div");
        row.className = "string-row";
        var label = document.createElement("span");
        label.className = "string-label";
        label.textContent = "String " + (r + 1);
        row.appendChild(label);
        for (var c = 0; c < cfg.nSeries; c++) {
          var button = document.createElement("button");
          button.type = "button";
          button.className = "cell";
          button.dataset.string = r;
          button.dataset.index = c;
          button.innerHTML = '<span class="cell-v"></span><span class="cell-note"></span>';
          button.addEventListener("click", function () {
            var string = Number(this.dataset.string);
            var index = Number(this.dataset.index);
            var at = -1;
            state.shaded.forEach(function (s, k) { if (s.string === string && s.index === index) at = k; });
            if (at >= 0) {
              state.shaded.splice(at, 1);                       // pressing a shaded cell unshades it
            } else {
              state.shaded.push({ string: string, index: index });
              if (state.shaded.length > MAX_SHADED) state.shaded.shift(); // a fourth press replaces the oldest
            }
            render();
          });
          row.appendChild(button);
        }
        box.appendChild(row);
      }
    }

    function updateCells(res) {
      var cfg = res.config;
      var buttons = $("circuit").querySelectorAll(".cell");
      Array.prototype.forEach.call(buttons, function (button) {
        var r = Number(button.dataset.string);
        var c = Number(button.dataset.index);
        var cell = res.op.strings[r].cells[c];
        var selected = isShaded(cfg, r, c);
        var note = "";
        if (selected) note = cfg.shading > 0 ? "shaded " + Math.round(cfg.shading * 100) + "%" : "selected";
        if (cell.iDiode > 1e-6) note += (note ? ", " : "") + "diode on";
        button.querySelector(".cell-v").textContent = volts(cell.v);
        button.querySelector(".cell-note").textContent = note;
        button.setAttribute("aria-pressed", selected ? "true" : "false");
        button.setAttribute("aria-label", "String " + (r + 1) + ", cell " + (c + 1) + ": " + volts(cell.v) +
          (note ? ", " + note : "") + (selected ? ". Press to unshade this cell." : ". Press to shade this cell."));
      });
      $("shade-count").textContent = "Shaded cells: " + cfg.shadedCells.length + " of " + MAX_SHADED + ".";
    }

    // ----- readouts -----
    function updateReadouts(res) {
      var cfg = res.config;
      var op = res.op;
      $("out-v").textContent = volts(op.v);
      $("out-i").textContent = amps(op.i);
      $("out-p").textContent = watts(op.p);
      $("out-best").textContent = watts(res.curve.mpp.p) + " of " + watts(res.cleanCurve.mpp.p);
      $("out-lost").textContent = fmt(res.lossPct, 0) + "%";

      var h = res.hottest;
      var hot = $("out-hot");
      var note = $("out-hot-note");
      if (h.absorbed < 0.005) {
        hot.textContent = "None";
        note.textContent = "No cell is absorbing power at this operating point.";
      } else {
        hot.textContent = h.rating;
        note.textContent = "Cell " + (h.index + 1) + " of string " + (h.string + 1) + ": " + volts(h.v) +
          ", absorbing " + watts(h.absorbed) + " (" + fmt(h.multiple, 1) + "× the " + P_RATED + " W a healthy cell makes).";
      }
      hot.className = h.rating === "Danger" ? "rating-danger" : "";

      var warning = $("hotspot-warning");
      if (h.absorbed >= 0.005 && h.rating === "Danger") {
        warning.className = "message error";
        warning.textContent = "Hotspot danger: cell " + (h.index + 1) + " of string " + (h.string + 1) +
          " is absorbing " + watts(h.absorbed) + ". A real cell could overheat and be damaged.";
      } else if (h.absorbed >= 0.005 && h.rating === "Warm") {
        warning.className = "message";
        warning.textContent = "Hotspot warning: cell " + (h.index + 1) + " of string " + (h.string + 1) +
          " is absorbing " + watts(h.absorbed) + " and would be getting warm.";
      } else {
        warning.className = "message";
        warning.textContent = "";
      }

      var d = res.diodes;
      var diode = $("out-diode");
      var diodeNote = $("out-diode-note");
      if (!cfg.diodes) {
        diode.textContent = "Not fitted";
        diodeNote.textContent = "Tick the box above to fit a bypass diode across every cell.";
      } else if (d.cells.length === 1) {
        diode.textContent = "Conducting";
        diodeNote.textContent = "The diode across cell " + (d.cells[0].index + 1) + " of string " + (d.cells[0].string + 1) +
          " is carrying " + amps(d.cells[0].iDiode) + " around it.";
      } else if (d.cells.length > 1) {
        diode.textContent = "Conducting";
        diodeNote.textContent = d.cells.length + " diodes are conducting, carrying " + amps(d.current) + " around their cells in total.";
      } else {
        diode.textContent = "Not conducting";
        diodeNote.textContent = "The diode only switches on once a cell's reverse voltage reaches " + V_DIODE + " V.";
      }
    }

    // ----- "What is happening" -----
    function explain(res) {
      var cfg = res.config;
      var s = res.worstShaded;
      var n = res.shadedCells.length;
      var names = res.shadedCells.map(function (c) { return "cell " + (c.index + 1) + " of string " + (c.string + 1); });
      var list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
      var lines = [];

      if (n === 0) {
        lines.push("No cell is shaded, so every cell works at its best point (" + V_RATED + " V, " + P_RATED +
          " W). Press up to " + MAX_SHADED + " cells in the circuit to shade them, then use the shading slider.");
      } else if (cfg.shading === 0) {
        lines.push("No light is blocked, so every cell works at its best point (" + V_RATED + " V, " + P_RATED +
          " W). Voltages add up along each string, and currents add up across the strings. Use the shading slider to block some light from " + list + ".");
      } else {
        var where = "cell " + (s.index + 1) + " of string " + (s.string + 1);
        if (n > 1) {
          lines.push(n + " cells are shaded (" + list + "), each blocking " + Math.round(cfg.shading * 100) + "% of the light.");
        }
        var lead = n > 1 ? "The one most affected is " + where + ". It" : "The shaded " + where;
        var conj = s.v >= 0 ? "and" : "but";
        var shadedText = lead + " can now make only " + amps(s.maxCurrent) + ", " + conj + " its string is carrying " + amps(s.stringCurrent) + ". ";
        if (s.v >= 0) {
          lines.push(shadedText +
            "That is no more than the cell can make, so it is not in reverse bias at this operating point. Try Short circuit to see the worst case.");
        } else if (cfg.diodes && s.conducting) {
          lines.push(shadedText + "The bypass diode across it is conducting and carries " + amps(s.iDiode) +
            " around the cell. That holds the cell's voltage to " + volts(s.v) + ", so it absorbs only " + watts(s.absorbed) + ".");
        } else {
          lines.push(shadedText + "The extra current is forced through the shaded cell backwards. Its voltage goes negative (" + volts(s.v) +
            "), which is called reverse bias, and the cell absorbs " + watts(s.absorbed) + " as heat instead of making power." +
            (cfg.diodes ? " The bypass diode is not conducting yet because the reverse voltage has not reached " + V_DIODE + " V." : ""));
        }
        lines.push("The best power this array can give is " + watts(res.curve.mpp.p) + ", compared with " + watts(res.cleanCurve.mpp.p) +
          " with no shading (" + fmt(res.lossPct, 0) + "% lost). " +
          (cfg.diodes ? "Untick the bypass diode box to compare." : "Tick the bypass diode box to see how much power comes back."));
      }

      var box = $("happening-text");
      box.textContent = "";
      lines.forEach(function (text) {
        var p = document.createElement("p");
        p.textContent = text;
        box.appendChild(p);
      });
    }

    // ----- I-V graph -----
    function niceStep(range, ticks) {
      var raw = range / ticks;
      var power = Math.pow(10, Math.floor(Math.log10(raw)));
      var f = raw / power;
      return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * power;
    }

    function drawGraph(res) {
      var canvas = $("iv-graph");
      var box = canvas.parentElement;
      var cssW = Math.max(260, box.clientWidth);
      var cssH = Math.round(Math.min(340, Math.max(220, cssW * 0.6)));
      var dpr = window.devicePixelRatio || 1;
      canvas.style.width = "100%";
      canvas.style.height = cssH + "px";
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      var ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var style = getComputedStyle(document.documentElement);
      var color = function (name) { return style.getPropertyValue(name).trim(); };
      var text = color("--text"), muted = color("--muted"), border = color("--border"), link = color("--link"), bg = color("--bg");

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      var left = 50, right = 14, top = 14, bottom = 42;
      var w = cssW - left - right, h = cssH - top - bottom;
      var xMax = res.voc;
      var maxI = res.cleanCurve.points[0].i;
      var yStep = niceStep(maxI * 1.05, 4);
      var yMax = Math.ceil(maxI * 1.05 / yStep) * yStep;
      var xStep = niceStep(xMax, 5);
      var X = function (v) { return left + v / xMax * w; };
      var Y = function (i) { return top + h - i / yMax * h; };

      ctx.font = "12px system-ui, sans-serif";
      ctx.lineWidth = 1;
      ctx.strokeStyle = border;
      ctx.fillStyle = muted;

      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (var x = 0; x <= xMax + 1e-9; x += xStep) {
        ctx.beginPath(); ctx.moveTo(X(x), top); ctx.lineTo(X(x), top + h); ctx.stroke();
        ctx.fillText(fmt(x, 2), X(x), top + h + 5);
      }
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (var y = 0; y <= yMax + 1e-9; y += yStep) {
        ctx.beginPath(); ctx.moveTo(left, Y(y)); ctx.lineTo(left + w, Y(y)); ctx.stroke();
        ctx.fillText(fmt(y, 2), left - 6, Y(y));
      }

      ctx.fillStyle = text;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("Array voltage (V)", left + w / 2, cssH - 6);
      ctx.save();
      ctx.translate(12, top + h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText("Array current (A)", 0, 0);
      ctx.restore();

      function line(points, dash, width, stroke) {
        ctx.beginPath();
        points.forEach(function (pt, k) { if (k === 0) ctx.moveTo(X(pt.v), Y(pt.i)); else ctx.lineTo(X(pt.v), Y(pt.i)); });
        ctx.setLineDash(dash);
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      line(res.cleanCurve.points, [6, 4], 2, muted);
      line(res.curve.points, [], 2.5, text);

      // operating point
      ctx.beginPath();
      ctx.arc(X(res.op.v), Y(res.op.i), 6, 0, Math.PI * 2);
      ctx.fillStyle = link;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = bg;
      ctx.stroke();

      // key
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      var kx = left + w - 150, ky = top + 12;
      ctx.fillStyle = text;
      ctx.fillText("Shaded", kx + 34, ky);
      ctx.fillText("No shading", kx + 34, ky + 16);
      ctx.fillText("Operating point", kx + 34, ky + 32);
      ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 26, ky); ctx.lineWidth = 2.5; ctx.strokeStyle = text; ctx.stroke();
      ctx.beginPath(); ctx.setLineDash([6, 4]); ctx.moveTo(kx, ky + 16); ctx.lineTo(kx + 26, ky + 16); ctx.lineWidth = 2; ctx.strokeStyle = muted; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(kx + 13, ky + 32, 5, 0, Math.PI * 2); ctx.fillStyle = link; ctx.fill();

      var summary = "Graph of array current against array voltage. With no shading the best power is " +
        watts(res.cleanCurve.mpp.p) + " at " + volts(res.cleanCurve.mpp.v) + ". With the shading it is " +
        watts(res.curve.mpp.p) + " at " + volts(res.curve.mpp.v) + ". The marked operating point is " +
        volts(res.op.v) + " and " + amps(res.op.i) + ".";
      canvas.setAttribute("aria-label", summary);
      $("graph-summary").textContent = summary;
    }

    // ----- one place that updates everything -----
    function render() {
      var cfg = readConfig();
      buildGrid(cfg);

      $("shading-out").textContent = $("shading").value + "%";

      var mode = $("op-mode").value;
      var res = analyse(cfg, mode, Number($("op-slider").value) / 100);
      if (mode !== "custom") $("op-slider").value = Math.round(res.op.v / res.voc * 100);
      $("op-out").textContent = "Array voltage: " + volts(res.op.v) + " (" + Math.round(res.op.v / res.voc * 100) + "% of open-circuit)";

      last = res;
      updateCells(res);
      updateReadouts(res);
      explain(res);
      drawGraph(res);
    }

    form.addEventListener("input", function (event) {
      if (event.target.id === "op-slider") $("op-mode").value = "custom";
      render();
    });
    form.addEventListener("change", render);
    form.addEventListener("submit", function (event) { event.preventDefault(); });

    // Redraw the graph when the window changes size or the theme is switched.
    window.addEventListener("resize", function () { if (last) drawGraph(last); });
    // The graph's panel can change width when the dashboard layout switches, so watch its width too.
    if (window.ResizeObserver) {
      var graphWidth = 0;
      new ResizeObserver(function (entries) {
        var width = Math.round(entries[0].contentRect.width);
        if (width !== graphWidth) {
          graphWidth = width;
          if (last) drawGraph(last);
        }
      }).observe($("iv-graph").parentElement);
    }
    new MutationObserver(function () { if (last) drawGraph(last); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    render();
  });
}

if (typeof module !== "undefined") {
  module.exports = {
    analyse: analyse, sweep: sweep, details: details, cellVoltage: cellVoltage, cellCurrent: cellCurrent,
    stringVoltage: stringVoltage, constants: { MAX_SHADED: MAX_SHADED, V_RATED: V_RATED, P_RATED: P_RATED, I_RATED: I_RATED, V_OC: V_OC, I_SC: I_SC, R_REV: R_REV, V_DIODE: V_DIODE, WARM_AT: WARM_AT, DANGER_AT: DANGER_AT }
  };
}
