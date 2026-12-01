// =========================================================
// 1. IMPORT ARCGIS MODULES DIRECTLY FROM THE ARCGIS CDN
// =========================================================

import EsriMap from "https://js.arcgis.com/5.2/@arcgis/core/Map.js";
import MapView from "https://js.arcgis.com/5.2/@arcgis/core/views/MapView.js";
import GraphicsLayer from "https://js.arcgis.com/5.2/@arcgis/core/layers/GraphicsLayer.js";
import Graphic from "https://js.arcgis.com/5.2/@arcgis/core/Graphic.js";
import Point from "https://js.arcgis.com/5.2/@arcgis/core/geometry/Point.js";
import SimpleMarkerSymbol from "https://js.arcgis.com/5.2/@arcgis/core/symbols/SimpleMarkerSymbol.js";
import PictureMarkerSymbol from "https://js.arcgis.com/5.2/@arcgis/core/symbols/PictureMarkerSymbol.js";
import TextSymbol from "https://js.arcgis.com/5.2/@arcgis/core/symbols/TextSymbol.js";
import * as reactiveUtils from "https://js.arcgis.com/5.2/@arcgis/core/core/reactiveUtils.js";

// D3.js was loaded in index.html as a normal CDN script.
const d3 = window.d3;

// =========================================================
// 2. DATA
// The values are illustrative teaching data, not official
// Algerian demographic or employment statistics.
// =========================================================

const data = [
  {
    wilaya: "Algiers",
    longitude: 3.0588,
    latitude: 36.7538,
    population: 3.0,
    unemployment: 11.0,
  },
  {
    wilaya: "Oran",
    longitude: -0.6417,
    latitude: 35.6971,
    population: 1.6,
    unemployment: 12.5,
  },
  {
    wilaya: "Constantine",
    longitude: 6.6147,
    latitude: 36.365,
    population: 0.95,
    unemployment: 13.0,
  },
  {
    wilaya: "Annaba",
    longitude: 7.7667,
    latitude: 36.9,
    population: 0.65,
    unemployment: 10.5,
  },
  {
    wilaya: "Tlemcen",
    longitude: -1.3167,
    latitude: 34.8828,
    population: 0.75,
    unemployment: 14.0,
  },
  {
    wilaya: "Bejaia",
    longitude: 5.0667,
    latitude: 36.75,
    population: 0.9,
    unemployment: 9.5,
  },
  {
    wilaya: "Setif",
    longitude: 5.4,
    latitude: 36.19,
    population: 1.0,
    unemployment: 12.0,
  },
  {
    wilaya: "Ghardaia",
    longitude: 3.6736,
    latitude: 32.4902,
    population: 0.45,
    unemployment: 8.5,
  },

  // Task 1: new wilaya. Coordinates are approximate city-centre values;
  // population and unemployment are illustrative, not official statistics.
  {
    wilaya: "Tamanrasset",
    longitude: 5.5228,
    latitude: 22.785,
    population: 0.2,
    unemployment: 9.0,
  },
];

const dataByName = new Map(data.map((d) => [d.wilaya, d]));

// Task 2: one colour per wilaya, shared by the map, the bars, the pie chart
// and the bubble chart. The user can switch between several palettes.
//  - standard: d3.schemeTableau10 (10 colours)
//  - colorblind: Paul Tol "muted" qualitative scheme (9 colours + pale grey),
//    designed to stay distinguishable for the common types of colour blindness.
// Use a larger palette if you add more than 10 wilayas.
const PALETTES = {
  standard: d3.schemeTableau10,
  colorblind: [
    "#CC6677", // rose
    "#332288", // indigo
    "#DDCC77", // sand
    "#117733", // green
    "#88CCEE", // cyan
    "#882255", // wine
    "#44AA99", // teal
    "#999933", // olive
    "#AA4499", // purple
    "#DDDDDD", // pale grey
  ],
};

const color = d3
  .scaleOrdinal()
  .domain(data.map((d) => d.wilaya))
  .range(PALETTES.standard);

// =========================================================
// 3. GLOBAL VARIABLES AND HTML ELEMENTS
// =========================================================

let selectedWilaya = null;
let currentMetric = "population";
let chartMode = "bar"; // "bar", "pie" or "bubble": only one chart is shown at a time

const metricSelect = document.getElementById("metricSelect");
const paletteSelect = document.getElementById("paletteSelect");
const basemapSelect = document.getElementById("basemapSelect");
const chartTitle = document.getElementById("chartTitle");
const chartHint = document.getElementById("chartHint");
const barView = document.getElementById("barView");
const pieView = document.getElementById("pieView");
const bubbleView = document.getElementById("bubbleView");
const bubbleTooltip = document.getElementById("bubbleTooltip");
const pieSortButton = document.getElementById("pieSort");
const pieResetButton = document.getElementById("pieReset");
const chartModeInputs = document.querySelectorAll('input[name="chartMode"]');
const mapModeInputs = document.querySelectorAll('input[name="mapMode"]');
const lens = document.getElementById("lens");
const lensFrame = document.getElementById("lensFrame");
const lensControls = document.getElementById("lensControls");
const lensStrength = document.getElementById("lensStrength");
const lensWidth = document.getElementById("lensWidth");

// One selection message per view (map, bar chart, pie chart).
const selectionMessages = document.querySelectorAll(".selection-info");

// =========================================================
// 4. CREATE THE ARCGIS MAP
// =========================================================

const graphicsLayer = new GraphicsLayer({
  title: "Algerian wilayas",
});

// Task 6: a second layer holds the column ("bar chart") symbols drawn on the map.
const columnsLayer = new GraphicsLayer({
  title: "Indicator columns",
});

// Labels layer (below markers and columns, see updateLabels for anti-overlap).
const labelsLayer = new GraphicsLayer({ title: "Wilaya labels" });

const map = new EsriMap({
  basemap: basemapSelect.value, // "streets-vector" by default, changed by the dropdown
  layers: [labelsLayer, graphicsLayer, columnsLayer],
});

const view = new MapView({
  container: "viewDiv",
  map: map,
  center: [3, 35.5],
  zoom: 4.7,
  // Limit zooming out: below this level the world becomes smaller than the
  // view and grey empty bands appear on the sides of the map.
  constraints: { minZoom: 4 },
});

// Change of basemap. The inset (lens) shares the same Map object,
// so it follows automatically.
basemapSelect.addEventListener("change", function (event) {
  map.basemap = event.target.value;
});

// Keep a reference to each marker to update its appearance.
const graphicByWilaya = new Map();
const columnByWilaya = new Map();

function createMarkerSymbol(wilaya, isSelected) {
  return new SimpleMarkerSymbol({
    style: "circle",
    color: color(wilaya),
    size: isSelected ? 14 : 10,
    outline: {
      // Selected: soft slate border. Normal: thin white border.
      color: isSelected ? "#475467" : "#ffffff",
      width: isSelected ? 2 : 1.5,
    },
  });
}

// Create one point graphic for every wilaya.
data.forEach(function (d) {
  const point = new Point({
    longitude: d.longitude,
    latitude: d.latitude,
  });

  const marker = new Graphic({
    geometry: point,
    symbol: createMarkerSymbol(d.wilaya, false),
    attributes: {
      wilaya: d.wilaya,
      population: d.population,
      unemployment: d.unemployment,
    },
    popupTemplate: {
      title: "{wilaya}",
      content:
        "Population: {population} million<br>" +
        "Unemployment: {unemployment}%",
    },
  });

  graphicsLayer.add(marker);
  graphicByWilaya.set(d.wilaya, marker);

  // Column symbol (height set later in refreshMapGraphics).
  const column = new Graphic({
    geometry: point,
    attributes: { wilaya: d.wilaya },
  });

  columnsLayer.add(column);
  columnByWilaya.set(d.wilaya, column);
});

// =========================================================
// 4b. COLUMNS AND LABELS ON THE MAP
// =========================================================

const BAR_WIDTH = 16; // column width in pixels
const BAR_MAX_HEIGHT = 90; // height of the largest column in pixels

let hoveredWilaya = null;
const columnHeight = new Map(); // current height (px) of each column

// A column drawn as an SVG picture marker whose bottom sits just above the dot.
// Small details (dark top edge + thin highlight) are part of the image itself,
// so the hover area never changes.
function createColumnSymbol(wilaya, isSelected, height, isHovered) {
  const w = BAR_WIDTH;
  const h = height;
  const pad = 3;

  const shine =
    h > 14
      ? `<rect x="${pad + 3}" y="${pad + 5}" width="3" height="${h - 10}" rx="1.5" fill="#fff" opacity="0.35"/>`
      : "";

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * pad}" height="${h + 2 * pad}">` +
    `<rect x="${pad}" y="${pad}" width="${w}" height="${h}" rx="2" ` +
    `fill="${color(wilaya)}" fill-opacity="${isHovered || isSelected ? 1 : 0.9}" ` +
    `stroke="${isSelected ? "#475467" : "#ffffff"}" ` +
    `stroke-width="${isSelected ? 1.5 : 1.2}"/>` +
    `<rect x="${pad}" y="${pad}" width="${w}" height="3" rx="1.5" fill="#000" opacity="0.18"/>` +
    shine +
    `</svg>`;

  return new PictureMarkerSymbol({
    url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
    width: w + 2 * pad,
    height: h + 2 * pad,
    yoffset: (h + 2 * pad) / 2 + 8,
  });
}

// Label below the point, with a white halo to stay readable on any basemap.
function createLabelSymbol(wilaya, isSelected) {
  return new TextSymbol({
    text: wilaya,
    color: "#1d2939",
    haloColor: "#ffffff",
    haloSize: 2,
    verticalAlignment: "top",
    horizontalAlignment: "center",
    yoffset: isSelected ? -11 : -8,
    font: {
      family: "Arial",
      size: 11,
      weight: isSelected ? "bold" : "normal",
    },
  });
}

// Create the labels (once).
const labelByWilaya = new Map();

data.forEach(function (d) {
  const label = new Graphic({
    geometry: new Point({ longitude: d.longitude, latitude: d.latitude }),
    symbol: createLabelSymbol(d.wilaya, false),
    attributes: { wilaya: d.wilaya },
  });
  labelsLayer.add(label);
  labelByWilaya.set(d.wilaya, label);
});

// Anti-overlap: labels are processed by priority (selected first, then
// population). A label is hidden if it touches another label, a marker or a
// column. Recomputed on every zoom or pan.
function rectsOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function updateLabels() {
  if (!view.ready) {
    return;
  }

  const items = data
    .map(function (d) {
      const p = view.toScreen(graphicByWilaya.get(d.wilaya).geometry);
      return { d, p };
    })
    .filter((i) => i.p);

  // Obstacles: markers + columns of every wilaya.
  const obstacles = items.map(function ({ d, p }) {
    const h = (columnHeight.get(d.wilaya) || 0) + 6;
    return {
      wilaya: d.wilaya,
      rects: [
        { x1: p.x - 7, x2: p.x + 7, y1: p.y - 7, y2: p.y + 7 },
        {
          x1: p.x - BAR_WIDTH / 2 - 3,
          x2: p.x + BAR_WIDTH / 2 + 3,
          y1: p.y - 8 - h,
          y2: p.y - 8,
        },
      ],
    };
  });

  const placed = [];
  const visible = new Set();

  items
    .slice()
    .sort(function (a, b) {
      if (a.d.wilaya === selectedWilaya) return -1;
      if (b.d.wilaya === selectedWilaya) return 1;
      return b.d.population - a.d.population;
    })
    .forEach(function ({ d, p }) {
      const isSel = d.wilaya === selectedWilaya;
      const w = d.wilaya.length * 6.4 + 8;
      const top = p.y + (isSel ? 11 : 8);
      const rect = { x1: p.x - w / 2, x2: p.x + w / 2, y1: top, y2: top + 15 };

      const inView =
        rect.x1 > 0 && rect.x2 < view.width && rect.y2 < view.height;

      const blocked =
        placed.some((r) => rectsOverlap(rect, r)) ||
        obstacles.some(
          (o) =>
            o.wilaya !== d.wilaya && o.rects.some((r) => rectsOverlap(rect, r)),
        );

      if (inView && (isSel || !blocked)) {
        placed.push(rect);
        visible.add(d.wilaya);
      }
    });

  data.forEach(function (d) {
    labelByWilaya.get(d.wilaya).visible = visible.has(d.wilaya);
  });
}

let labelsQueued = false;

function scheduleLabelUpdate() {
  if (labelsQueued) return;
  labelsQueued = true;
  requestAnimationFrame(function () {
    labelsQueued = false;
    updateLabels();
  });
}

reactiveUtils.watch(
  () => [view.extent, view.width, view.height],
  scheduleLabelUpdate,
);

// Re-style every marker, column and label (selection highlight + column heights).
function refreshMapGraphics() {
  const maxValue = d3.max(data, getMetricValue);

  data.forEach(function (d) {
    const isSelected = d.wilaya === selectedWilaya;
    const height = Math.max(4, (getMetricValue(d) / maxValue) * BAR_MAX_HEIGHT);
    columnHeight.set(d.wilaya, height);

    graphicByWilaya.get(d.wilaya).symbol = createMarkerSymbol(
      d.wilaya,
      isSelected,
    );
    columnByWilaya.get(d.wilaya).symbol = createColumnSymbol(
      d.wilaya,
      isSelected,
      height,
      d.wilaya === hoveredWilaya,
    );
    labelByWilaya.get(d.wilaya).symbol = createLabelSymbol(
      d.wilaya,
      isSelected,
    );
  });

  scheduleLabelUpdate();
}

// Hover: "pointer" cursor + slightly stronger column.
// Only the rendering changes (not the size), so the hover never flickers.
view.on("pointer-move", function (event) {
  view
    .hitTest(event, { include: [columnsLayer, graphicsLayer] })
    .then(function (res) {
      const hit = res.results.find((r) => r.graphic?.attributes?.wilaya);
      const name = hit ? hit.graphic.attributes.wilaya : null;

      view.container.style.cursor = name ? "pointer" : "";

      if (name !== hoveredWilaya) {
        hoveredWilaya = name;
        refreshMapGraphics();
      }
    });
});

// =========================================================
// 4c. ZOOMED INSET = SECOND MAP VIEW
// A second MapView shares the same Map (same basemap, same graphics) and is
// kept centred on the point under the cursor. Its scale is always
//     lensView.scale = view.scale / zoomFactor
// so the magnification stays proportional to the current zoom of the main map.
// Nothing is distorted: the lens simply shows the real map at a larger scale.
// =========================================================

const LENS_ASPECT = 2 / 3; // inset height / inset width
const INSET_MARGIN = 12; // distance between the inset and the map border (px)

let lensEnabled = false;
let focus = null; // last known cursor position (screen px)
let cursorInside = false; // is the cursor currently over the main map?
let zoomFactor = Number(lensStrength.value); // inset scale = main scale / zoomFactor
let lensW = Number(lensWidth.value); // inset width in screen pixels

// The inset needs a real size BEFORE the view is created, otherwise the view
// never becomes ready (zero-size container).
function applyLensSize() {
  lens.style.width = lensW + "px";
  lens.style.height = lensW * LENS_ASPECT + "px";
}

applyLensSize();

const lensView = new MapView({
  container: "lensView",
  map: map, // same map as the main view
  center: [3, 35.5],
  scale: view.scale / zoomFactor,
  constraints: { snapToZoom: false }, // allow any fractional scale
  popupEnabled: false,
  ui: { components: [] }, // no zoom buttons or attribution widgets
});

// Put the inset in the first corner that does not hide the cursor.
function placeInset(point) {
  const w = lensW;
  const h = lensW * LENS_ASPECT;
  const m = INSET_MARGIN;
  const corners = [
    { left: view.width - w - m, top: view.height - h - m }, // bottom right
    { left: m, top: view.height - h - m }, // bottom left
    { left: view.width - w - m, top: m }, // top right
    { left: m, top: m }, // top left
  ];

  const free =
    corners.find(function (c) {
      return (
        !cursorInside ||
        point.x < c.left - 24 ||
        point.x > c.left + w + 24 ||
        point.y < c.top - 24 ||
        point.y > c.top + h + 24
      );
    }) || corners[0];

  lens.style.left = free.left + "px";
  lens.style.top = free.top + "px";
}

function updateLens() {
  const active = lensEnabled && view.ready;

  lens.classList.toggle("lens-off", !active);
  lensFrame.classList.toggle("lens-off", !(active && cursorInside && focus));

  if (!active) {
    return;
  }

  applyLensSize();

  // Before the first mouse move, show the centre of the map.
  const point = focus || { x: view.width / 2, y: view.height / 2 };
  const center = view.toMap(point);

  if (center) {
    lensView.rotation = view.rotation;
    lensView.scale = view.scale / zoomFactor; // proportional to the main map zoom
    lensView.center = center;
  }

  placeInset(point);
  lens.dataset.zoom = "\u00d7" + zoomFactor;

  // Rectangle on the main map = exactly the area shown in the inset.
  const frameW = lensW / zoomFactor;
  const frameH = (lensW * LENS_ASPECT) / zoomFactor;

  lensFrame.style.width = frameW + "px";
  lensFrame.style.height = frameH + "px";
  lensFrame.style.left = point.x - frameW / 2 + "px";
  lensFrame.style.top = point.y - frameH / 2 + "px";
}

// Throttle updates to one per animation frame.
let lensQueued = false;

function scheduleLensUpdate() {
  if (lensQueued) {
    return;
  }

  lensQueued = true;

  requestAnimationFrame(function () {
    lensQueued = false;
    updateLens();
  });
}

mapModeInputs.forEach(function (input) {
  input.addEventListener("change", function () {
    if (!input.checked) {
      return;
    }

    lensEnabled = input.value === "lens";
    lensControls.hidden = !lensEnabled;
    updateLens();
  });
});

// User control over the inset: zoom factor and size.
lensStrength.addEventListener("input", function () {
  zoomFactor = Number(lensStrength.value);
  updateLens();
});

lensWidth.addEventListener("input", function () {
  lensW = Number(lensWidth.value);
  updateLens();
});

view.on("pointer-move", function (event) {
  focus = { x: event.x, y: event.y };
  cursorInside = true;

  if (lensEnabled) {
    scheduleLensUpdate();
  }
});

// The inset keeps showing the last area; only the rectangle on the map disappears.
view.on("pointer-leave", function () {
  cursorInside = false;
  updateLens();
});

// Panning or zooming the main map: keep the inset in sync (scale and centre).
reactiveUtils.watch(
  () => [view.extent, view.width, view.height],
  function () {
    if (lensEnabled) {
      scheduleLensUpdate();
    }
  },
);

// =========================================================
// 5. CREATE THE D3.JS BAR CHART
// =========================================================

const width = 650;
const height = 440;

const margin = {
  top: 35,
  right: 25,
  bottom: 105,
  left: 65,
};

const innerWidth = width - margin.left - margin.right;
const innerHeight = height - margin.top - margin.bottom;

const svg = d3
  .select("#chart")
  .append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("role", "img")
  .attr("aria-label", "Comparison of indicators by wilaya");

const chartGroup = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// X scale: wilaya names.
const xScale = d3
  .scaleBand()
  .domain(data.map((d) => d.wilaya))
  .range([0, innerWidth])
  .padding(0.2);

// Y scale: numerical indicator values.
const yScale = d3.scaleLinear().range([innerHeight, 0]);

const xAxisGroup = chartGroup
  .append("g")
  .attr("class", "axis")
  .attr("transform", `translate(0,${innerHeight})`);

const yAxisGroup = chartGroup.append("g").attr("class", "axis");

const yAxisLabel = chartGroup
  .append("text")
  .attr("class", "axis-label")
  .attr("transform", "rotate(-90)")
  .attr("x", -innerHeight / 2)
  .attr("y", -48)
  .attr("text-anchor", "middle");

// X-axis label (the y-axis label is updated in updateChart).
chartGroup
  .append("text")
  .attr("class", "axis-label")
  .attr("x", innerWidth / 2)
  .attr("y", innerHeight + 85)
  .attr("text-anchor", "middle")
  .text("Wilaya");

// Create one bar for each wilaya.
const bars = chartGroup
  .selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("class", "bar")
  .attr("x", (d) => xScale(d.wilaya))
  .attr("width", xScale.bandwidth())
  .attr("rx", 3)
  .attr("fill", (d) => color(d.wilaya))
  .on("click", function (event, d) {
    selectWilaya(d.wilaya);
    zoomToWilaya(d.wilaya);
  });

// =========================================================
// 5b. CREATE THE D3.JS POPULATION PIE CHART
// The pie always shows population, independent of the dropdown.
// Slices can be reordered by drag and drop (on the slices or on the legend).
// =========================================================

const pieSize = 300;
const pieRadius = 110;

const pie = d3
  .pie()
  .value((d) => d.population)
  .sort(null); // keep the order given by pieOrder (not sorted by value)

const arc = d3.arc().innerRadius(0).outerRadius(pieRadius);

const totalPopulation = d3.sum(data, (d) => d.population);

// Current order of the slices (names of the wilayas). Changed by drag and drop.
let pieOrder = data.map((d) => d.wilaya);

function orderedData() {
  return pieOrder.map((name) => dataByName.get(name));
}

const sliceKey = (d) => d.data.wilaya;
const legendKey = (d) => d.wilaya;

const pieSvg = d3
  .select("#pieChart")
  .append("svg")
  .attr("viewBox", `0 0 ${pieSize} ${pieSize}`)
  .attr("role", "img")
  .attr("aria-label", "Population distribution by wilaya");

const pieGroup = pieSvg
  .append("g")
  .attr("transform", `translate(${pieSize / 2},${pieSize / 2})`);

function populationLabel(d) {
  const share = (d.population / totalPopulation) * 100;
  return `${d.wilaya}: ${d.population.toFixed(2)} million (${share.toFixed(1)}%)`;
}

// Animate a slice from its previous angles to its new ones.
function arcTween(d) {
  const interpolate = d3.interpolate(this._current || d, d);

  return (t) => {
    this._current = interpolate(t);
    return arc(this._current);
  };
}

// One path per slice, coloured with the shared wilaya colour.
let slices = pieGroup
  .selectAll(".slice")
  .data(pie(orderedData()), sliceKey)
  .join("path")
  .attr("class", "slice")
  .attr("d", arc)
  .attr("fill", (d) => color(d.data.wilaya))
  .each(function (d) {
    this._current = d;
  })
  .on("click", function (event, d) {
    selectWilaya(d.data.wilaya);
    zoomToWilaya(d.data.wilaya);
  });

slices.append("title").text((d) => populationLabel(d.data));

// Legend: colour swatch + name + share; clicking an entry selects the wilaya.
let legendItems = d3
  .select("#pieLegend")
  .selectAll("li")
  .data(orderedData(), legendKey)
  .join("li")
  .attr("draggable", "true")
  .on("click", function (event, d) {
    selectWilaya(d.wilaya);
    zoomToWilaya(d.wilaya);
  });

legendItems
  .append("span")
  .attr("class", "swatch")
  .style("background", (d) => color(d.wilaya));

legendItems
  .append("span")
  .text(
    (d) =>
      `${d.wilaya} (${((d.population / totalPopulation) * 100).toFixed(1)}%)`,
  );

// Redraw the pie and the legend from pieOrder.
function renderPie(duration) {
  slices = slices.data(pie(orderedData()), sliceKey);

  slices.transition().duration(duration).attrTween("d", arcTween);

  // .order() re-sorts the <li> elements in the DOM to match the new order.
  legendItems = legendItems.data(orderedData(), legendKey).order();
}

// Move one wilaya to a new position in the order.
function movePieItem(name, toIndex) {
  const from = pieOrder.indexOf(name);

  if (from < 0 || from === toIndex) {
    return;
  }

  pieOrder.splice(from, 1);
  pieOrder.splice(toIndex, 0, name);
  renderPie(300);
}

// ---- Drag a slice around the circle ----
// While dragging, the pointer angle decides where the slice is inserted:
// the slice goes after every other slice whose middle lies before the pointer.
// This depends only on the pointer, not on the current order, so it does not flicker.
function insertionIndex(angle, name) {
  const others = pieOrder.filter((n) => n !== name);
  let cumulative = 0;
  let index = 0;

  others.forEach(function (n) {
    const value = dataByName.get(n).population;
    const middle = ((cumulative + value / 2) / totalPopulation) * 2 * Math.PI;

    if (angle > middle) {
      index += 1;
    }

    cumulative += value;
  });

  return index;
}

const sliceDrag = d3
  .drag()
  .clickDistance(4) // a tiny movement is still a click (selection)
  .on("start", function () {
    d3.select(this).classed("dragging", true).raise();
  })
  .on("drag", function (event, d) {
    const [x, y] = d3.pointer(event, pieGroup.node());

    // Ignore the very centre of the pie, where the angle is unstable.
    if (Math.hypot(x, y) < 12) {
      return;
    }

    // Angle from 12 o'clock, clockwise: same convention as d3.pie.
    let angle = Math.atan2(x, -y);

    if (angle < 0) {
      angle += 2 * Math.PI;
    }

    movePieItem(d.data.wilaya, insertionIndex(angle, d.data.wilaya));
  })
  .on("end", function () {
    d3.select(this).classed("dragging", false);
  });

slices.call(sliceDrag);

// ---- Drag a legend entry (HTML5 drag and drop
// >>> COLLE ICI TOUT LE RESTE DE TON script.js ORIGINAL, à partir de cette ligne (inchangé) <<<