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

const map = new EsriMap({
  basemap: basemapSelect.value, // "streets-vector" by default, changed by the dropdown
  layers: [graphicsLayer, columnsLayer],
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
    size: isSelected ? 16 : 10,
    outline: {
      // Selected: thick dark border. Normal: thin white border.
      color: isSelected ? "#101828" : "#ffffff",
      width: isSelected ? 3 : 1.5,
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
// 4b. COLUMNS ON THE MAP
// =========================================================

const BAR_WIDTH = 16; // column width in pixels
const BAR_MAX_HEIGHT = 90; // height of the largest column in pixels

// A column drawn as an SVG picture marker whose bottom sits just above the dot.
function createColumnSymbol(wilaya, isSelected, height) {
  const w = BAR_WIDTH;
  const h = height;
  const pad = 3;

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * pad}" height="${h + 2 * pad}">` +
    `<rect x="${pad}" y="${pad}" width="${w}" height="${h}" rx="2" ` +
    `fill="${color(wilaya)}" ` +
    `stroke="${isSelected ? "#101828" : "#ffffff"}" ` +
    `stroke-width="${isSelected ? 3 : 1.5}"/>` +
    `</svg>`;

  return new PictureMarkerSymbol({
    url: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
    width: w + 2 * pad,
    height: h + 2 * pad,
    yoffset: (h + 2 * pad) / 2 + 8,
  });
}

// Re-style every marker and column (selection highlight + column heights).
function refreshMapGraphics() {
  const maxValue = d3.max(data, getMetricValue);

  data.forEach(function (d) {
    const isSelected = d.wilaya === selectedWilaya;
    const height = Math.max(4, (getMetricValue(d) / maxValue) * BAR_MAX_HEIGHT);

    graphicByWilaya.get(d.wilaya).symbol = createMarkerSymbol(
      d.wilaya,
      isSelected,
    );
    columnByWilaya.get(d.wilaya).symbol = createColumnSymbol(
      d.wilaya,
      isSelected,
      height,
    );
  });
}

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

// ---- Drag a legend entry (HTML5 drag and drop) ----
let draggedName = null;

legendItems
  .on("dragstart", function (event, d) {
    draggedName = d.wilaya;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", d.wilaya);
    d3.select(this).classed("dragging", true);
  })
  .on("dragover", function (event, d) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    d3.select(this).classed("drag-over", d.wilaya !== draggedName);
  })
  .on("dragleave", function () {
    d3.select(this).classed("drag-over", false);
  })
  .on("drop", function (event, d) {
    event.preventDefault();
    d3.select(this).classed("drag-over", false);

    if (draggedName) {
      movePieItem(draggedName, pieOrder.indexOf(d.wilaya));
    }
  })
  .on("dragend", function () {
    draggedName = null;
    legendItems.classed("dragging", false).classed("drag-over", false);
  });

// ---- Buttons ----
pieSortButton.addEventListener("click", function () {
  pieOrder = [...data]
    .sort((a, b) => b.population - a.population)
    .map((d) => d.wilaya);
  renderPie(450);
});

pieResetButton.addEventListener("click", function () {
  pieOrder = data.map((d) => d.wilaya);
  renderPie(450);
});

// =========================================================
// 5c. CREATE THE D3.JS BUBBLE CHART
// x = wilaya, y = population, bubble AREA = unemployment,
// colour + label = wilaya (same colours as the map and the other charts).
// =========================================================

const bubbleWidth = 650;
const bubbleHeight = 440;
const bubbleMargin = { top: 30, right: 25, bottom: 95, left: 65 };
const bubbleInnerW = bubbleWidth - bubbleMargin.left - bubbleMargin.right;
const bubbleInnerH = bubbleHeight - bubbleMargin.top - bubbleMargin.bottom;

// One position per wilaya (same order as the bar chart).
const bubbleX = d3
  .scalePoint()
  .domain(data.map((d) => d.wilaya))
  .range([0, bubbleInnerW])
  .padding(0.5);

const bubbleY = d3
  .scaleLinear()
  .domain([0, d3.max(data, (d) => d.population) * 1.15])
  .range([bubbleInnerH, 0])
  .nice();

// scaleSqrt from 0: the bubble AREA is proportional to unemployment.
const bubbleR = d3
  .scaleSqrt()
  .domain([0, d3.max(data, (d) => d.unemployment)])
  .range([0, 27]);

const bubbleSvg = d3
  .select("#bubbleChart")
  .append("svg")
  .attr("viewBox", `0 0 ${bubbleWidth} ${bubbleHeight}`)
  .attr("role", "img")
  .attr(
    "aria-label",
    "Bubble chart: population by wilaya, bubble size is unemployment",
  );

const bubbleGroup = bubbleSvg
  .append("g")
  .attr("transform", `translate(${bubbleMargin.left},${bubbleMargin.top})`);

// Transparent background: clicking an empty area clears the selection.
bubbleGroup
  .append("rect")
  .attr("width", bubbleInnerW)
  .attr("height", bubbleInnerH)
  .attr("fill", "transparent")
  .on("click", function () {
    selectWilaya(null);
  });

// Horizontal grid lines + axes.
bubbleGroup
  .append("g")
  .attr("class", "grid")
  .call(d3.axisLeft(bubbleY).ticks(6).tickSize(-bubbleInnerW).tickFormat(""));

const bubbleXAxisGroup = bubbleGroup
  .append("g")
  .attr("class", "axis")
  .attr("transform", `translate(0,${bubbleInnerH})`)
  .call(d3.axisBottom(bubbleX));

bubbleXAxisGroup
  .selectAll("text")
  .attr("transform", "rotate(-40)")
  .style("text-anchor", "end")
  .attr("dx", "-0.6em")
  .attr("dy", "0.2em");

bubbleGroup
  .append("g")
  .attr("class", "axis")
  .call(d3.axisLeft(bubbleY).ticks(6));

bubbleGroup
  .append("text")
  .attr("class", "axis-label")
  .attr("transform", "rotate(-90)")
  .attr("x", -bubbleInnerH / 2)
  .attr("y", -48)
  .attr("text-anchor", "middle")
  .text("Population (millions)");

bubbleGroup
  .append("text")
  .attr("class", "axis-label")
  .attr("x", bubbleInnerW / 2)
  .attr("y", bubbleInnerH + 82)
  .attr("text-anchor", "middle")
  .text("Wilaya");

// Size legend (top right, the emptiest area): reference circles drawn with the same scale.
const sizeLegendValues = [8, 11, 14];
const sizeLegend = bubbleGroup
  .append("g")
  .attr("class", "size-legend")
  .attr("transform", `translate(${bubbleInnerW - 185},${bubbleR(14) + 18})`);

sizeLegend
  .append("text")
  .attr("x", 90)
  .attr("y", -bubbleR(14) - 8)
  .text("Bubble area = unemployment");

sizeLegendValues.forEach(function (value, i) {
  const cx = 30 + i * 62;

  sizeLegend
    .append("circle")
    .attr("cx", cx)
    .attr("cy", 0)
    .attr("r", bubbleR(value));

  sizeLegend
    .append("text")
    .attr("x", cx)
    .attr("y", bubbleR(14) + 12)
    .text(value + "%");
});

// Largest bubbles first in the DOM, so the small ones stay visible on top.
const bubbleData = [...data].sort((a, b) => b.unemployment - a.unemployment);

const bubbleCircles = bubbleGroup
  .append("g")
  .selectAll(".bubble")
  .data(bubbleData)
  .join("circle")
  .attr("class", "bubble")
  .attr("fill", (d) => color(d.wilaya))
  .attr("cx", (d) => bubbleX(d.wilaya))
  .attr("cy", (d) => bubbleY(d.population))
  .attr("r", (d) => bubbleR(d.unemployment))
  .on("mouseenter", function (event, d) {
    // Focus + context: dim every other bubble and its label.
    bubbleCircles.classed("dimmed", (o) => o !== d);
    bubbleLabels.classed("dimmed", (o) => o !== d);
    d3.select(this).raise();

    const share = (d.population / totalPopulation) * 100;
    bubbleTooltip.innerHTML =
      `<strong>${d.wilaya}</strong><br>` +
      `Population: ${d.population.toFixed(2)} million (${share.toFixed(1)}%)<br>` +
      `Unemployment: ${d.unemployment}%<br>` +
      `Click to select and zoom`;
    bubbleTooltip.hidden = false;
  })
  .on("mousemove", function (event) {
    const [x, y] = d3.pointer(event, bubbleView);
    const flip = x > bubbleView.clientWidth - 190;

    bubbleTooltip.style.left =
      (flip ? x - bubbleTooltip.offsetWidth - 14 : x + 14) + "px";
    bubbleTooltip.style.top = y + 14 + "px";
  })
  .on("mouseleave", hideBubbleHover)
  .on("click", function (event, d) {
    selectWilaya(d.wilaya);
    zoomToWilaya(d.wilaya);
  });

// Labels (wilaya tag) sit above each bubble and never block the mouse.
const bubbleLabels = bubbleGroup
  .append("g")
  .selectAll(".bubble-label")
  .data(bubbleData)
  .join("text")
  .attr("class", "bubble-label")
  .attr("x", (d) => bubbleX(d.wilaya))
  .attr("y", (d) => bubbleY(d.population) - bubbleR(d.unemployment) - 5)
  .text((d) => d.wilaya);

function hideBubbleHover() {
  bubbleCircles.classed("dimmed", false);
  bubbleLabels.classed("dimmed", false);
  bubbleTooltip.hidden = true;
}

// =========================================================
// 5d. COLOUR PALETTE (standard / colour-blind safe)
// The scale `color` is shared by every view, so changing its range and
// repainting each view is enough to keep the whole dashboard consistent.
// =========================================================

function applyPalette(name) {
  color.range(PALETTES[name] || PALETTES.standard);

  bars.attr("fill", (d) => color(d.wilaya));
  slices.attr("fill", (d) => color(d.data.wilaya));
  legendItems.select(".swatch").style("background", (d) => color(d.wilaya));
  bubbleCircles.attr("fill", (d) => color(d.wilaya));

  // Map markers and columns (also keeps the current selection highlight).
  refreshMapGraphics();
}

paletteSelect.addEventListener("change", function (event) {
  applyPalette(event.target.value);
});

// =========================================================
// 6. UPDATE THE CHART WHEN THE INDICATOR CHANGES
// =========================================================

function getMetricValue(d) {
  return d[currentMetric];
}

// Title and hint of the chart panel depend on which chart is shown.
function updateChartHeading() {
  if (chartMode === "bubble") {
    chartTitle.textContent = "Population vs. unemployment";
    chartHint.textContent =
      "x = wilaya, y = population, bubble area = unemployment. Hover to focus, click to select and zoom. Choose one chart:";
  } else if (chartMode === "pie") {
    chartTitle.textContent = "Population distribution";
    chartHint.textContent =
      "Click a slice or a legend entry to select a wilaya. Drag to reorder. The pie always shows population. Choose one chart:";
  } else {
    chartTitle.textContent =
      currentMetric === "population"
        ? "Population by wilaya"
        : "Unemployment by wilaya";
    chartHint.textContent =
      "Click a bar to select a wilaya and zoom to it. Choose one chart:";
  }
}

// Show one chart at a time.
chartModeInputs.forEach(function (input) {
  input.addEventListener("change", function () {
    if (!input.checked) {
      return;
    }

    chartMode = input.value;
    barView.hidden = chartMode !== "bar";
    pieView.hidden = chartMode !== "pie";
    bubbleView.hidden = chartMode !== "bubble";
    hideBubbleHover();
    updateChartHeading();
  });
});

function updateChart() {
  const isPopulation = currentMetric === "population";

  updateChartHeading();

  yAxisLabel.text(isPopulation ? "Population (millions)" : "Unemployment (%)");

  yScale.domain([0, d3.max(data, getMetricValue) * 1.12]).nice();

  xAxisGroup.call(d3.axisBottom(xScale));

  xAxisGroup
    .selectAll("text")
    .attr("transform", "rotate(-40)")
    .style("text-anchor", "end")
    .attr("dx", "-0.6em")
    .attr("dy", "0.2em");

  yAxisGroup.call(d3.axisLeft(yScale).ticks(6));

  bars
    .transition()
    .duration(450)
    .attr("y", (d) => yScale(getMetricValue(d)))
    .attr("height", (d) => innerHeight - yScale(getMetricValue(d)))
    .attr(
      "title",
      (d) =>
        `${d.wilaya}: ${getMetricValue(d)}${isPopulation ? " million" : "%"}`,
    );

  updateSelection();
}

// Listen for changes in the dropdown list.
metricSelect.addEventListener("change", function (event) {
  currentMetric = event.target.value;
  updateChart();
});

// =========================================================
// 7. SYNCHRONIZE THE MAP AND THE CHART
// =========================================================

function selectWilaya(wilayaName) {
  selectedWilaya = wilayaName;
  updateSelection();
}

// Zoom the map to a wilaya (used when a bar, pie slice or legend entry is clicked).
async function zoomToWilaya(wilayaName) {
  const d = data.find((item) => item.wilaya === wilayaName);

  if (d) {
    await view.goTo({
      center: [d.longitude, d.latitude],
      zoom: 7,
    });
  }
}

function updateSelection() {
  // A. Highlight the selected ArcGIS marker and column (also applies the
  //    column heights, see refreshMapGraphics). The lens shows the same graphics.
  refreshMapGraphics();

  // B. Highlight the selected pie slice (raised so its outline is not hidden)
  //    and the matching legend entry.
  slices.classed("selected", (d) => d.data.wilaya === selectedWilaya);
  slices.filter((d) => d.data.wilaya === selectedWilaya).raise();
  legendItems.classed("selected", (d) => d.wilaya === selectedWilaya);

  // C. Highlight the selected bar.
  bars.classed("selected", (d) => d.wilaya === selectedWilaya);

  // C2. Highlight the selected bubble and its label.
  bubbleCircles.classed("selected", (d) => d.wilaya === selectedWilaya);
  bubbleLabels.classed("selected", (d) => d.wilaya === selectedWilaya);

  // D. Update the selection message in all three views.
  const selected = data.find((d) => d.wilaya === selectedWilaya);
  const message = selected
    ? `Selected wilaya: ${selected.wilaya} \u2014 population ${selected.population.toFixed(2)} million, ` +
      `unemployment ${selected.unemployment}%`
    : "Selected wilaya: none";

  selectionMessages.forEach(function (element) {
    element.textContent = message;
  });
}

// Clicking a map marker or column selects that wilaya in all views.
view.on("click", async function (event) {
  const hit = await view.hitTest(event);

  const result = hit.results.find(function (item) {
    return (
      item.graphic &&
      (item.graphic.layer === graphicsLayer ||
        item.graphic.layer === columnsLayer)
    );
  });

  if (result) {
    const wilayaName = result.graphic.attributes.wilaya;
    selectWilaya(wilayaName);
  }
});

// =========================================================
// 8. INITIALIZE THE APPLICATION
// =========================================================

updateChart();

view.when(function () {
  console.log("ArcGIS map is ready.");
  console.log("Number of wilayas loaded:", data.length);
});
