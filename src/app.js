import {
  analyzeLine,
  buildMissionSegments,
  compareStrategies,
  formatLineEquation,
  lineFromPoints,
  lineToPoints,
  normalizeLine,
  pointDistance,
  positionAlongSegments,
} from "./math.js";

const canvas = document.querySelector("#routeCanvas");
const context = canvas.getContext("2d");
const canvasWrap = document.querySelector("#canvasWrap");
const targetList = document.querySelector("#targetList");
const strategyList = document.querySelector("#strategyList");
const comparisonList = document.querySelector("#comparisonList");
const ranking = document.querySelector("#distanceRanking");
const lineInputs = {
  a: document.querySelector("#lineA"),
  b: document.querySelector("#lineB"),
  c: document.querySelector("#lineC"),
};

const colors = {
  gridMinor: "rgba(145, 170, 196, 0.07)",
  gridMajor: "rgba(145, 170, 196, 0.14)",
  axis: "rgba(145, 170, 196, 0.24)",
  route: "#4ed8ed",
  routeSoft: "rgba(78, 216, 237, 0.18)",
  amber: "#ffbd4a",
  amberSoft: "rgba(255, 189, 74, 0.18)",
  text: "#eef6ff",
  muted: "#8fa4ba",
  panel: "rgba(5, 11, 20, 0.88)",
};

const defaultTargets = [
  { id: "target-a", label: "Hospital", x: -72, y: 54 },
  { id: "target-b", label: "Library", x: -38, y: -28 },
  { id: "target-c", label: "School", x: 4, y: 34 },
  { id: "target-d", label: "Warehouse", x: 48, y: -42 },
  { id: "target-e", label: "Relief Center", x: 76, y: 28 },
];

const defaultRouteHandles = [
  { x: -88, y: -58 },
  { x: 86, y: 54 },
];

const state = {
  targets: structuredClone(defaultTargets),
  routeHandles: structuredClone(defaultRouteHandles),
  userLine: lineFromPoints(defaultRouteHandles[0], defaultRouteHandles[1]),
  activeStrategyId: "manual",
  selectedTargetId: "target-a",
  showDistances: true,
  showCoordinates: true,
  comparisons: [],
  activeAnalysis: null,
  drag: null,
  animation: {
    playing: false,
    progress: 0,
    speed: 1,
    lastTime: 0,
    segments: [],
    totalLength: 0,
  },
};

let viewport = {
  width: 1,
  height: 1,
  pixelRatio: 1,
  scale: 1,
  originX: 0,
  originY: 0,
};

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const round = (value, digits = 2) => Number(value.toFixed(digits));
const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

function targetLetter(index) {
  return String.fromCharCode(65 + index);
}

function resizeCanvas() {
  const rectangle = canvasWrap.getBoundingClientRect();
  viewport.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  viewport.width = Math.max(1, rectangle.width);
  viewport.height = Math.max(1, rectangle.height);
  canvas.width = Math.round(viewport.width * viewport.pixelRatio);
  canvas.height = Math.round(viewport.height * viewport.pixelRatio);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  context.setTransform(viewport.pixelRatio, 0, 0, viewport.pixelRatio, 0, 0);

  const padding = viewport.width < 560 ? 28 : 46;
  viewport.scale = Math.min(
    (viewport.width - padding * 2) / 220,
    (viewport.height - padding * 2) / 220,
  );
  viewport.originX = viewport.width / 2;
  viewport.originY = viewport.height / 2;
  draw();
}

function toCanvas(point) {
  return {
    x: viewport.originX + point.x * viewport.scale,
    y: viewport.originY - point.y * viewport.scale,
  };
}

function fromCanvas(point) {
  return {
    x: (point.x - viewport.originX) / viewport.scale,
    y: (viewport.originY - point.y) / viewport.scale,
  };
}

function canvasPoint(event) {
  const rectangle = canvas.getBoundingClientRect();
  return { x: event.clientX - rectangle.left, y: event.clientY - rectangle.top };
}

function lineBoundaryPoints(line, minimum = -108, maximum = 108) {
  const normalized = normalizeLine(line);
  const intersections = [];

  if (Math.abs(normalized.b) > 1e-9) {
    for (const x of [minimum, maximum]) {
      const y = -(normalized.a * x + normalized.c) / normalized.b;
      if (y >= minimum && y <= maximum) intersections.push({ x, y });
    }
  }

  if (Math.abs(normalized.a) > 1e-9) {
    for (const y of [minimum, maximum]) {
      const x = -(normalized.b * y + normalized.c) / normalized.a;
      if (x >= minimum && x <= maximum) intersections.push({ x, y });
    }
  }

  return intersections.filter(
    (point, index, points) =>
      points.findIndex((candidate) => pointDistance(candidate, point) < 1e-6) === index,
  ).slice(0, 2);
}

function drawGrid() {
  context.clearRect(0, 0, viewport.width, viewport.height);
  context.fillStyle = "#060e19";
  context.fillRect(0, 0, viewport.width, viewport.height);

  for (let value = -100; value <= 100; value += 10) {
    const verticalStart = toCanvas({ x: value, y: -108 });
    const verticalEnd = toCanvas({ x: value, y: 108 });
    const horizontalStart = toCanvas({ x: -108, y: value });
    const horizontalEnd = toCanvas({ x: 108, y: value });
    const isAxis = value === 0;
    const isMajor = value % 50 === 0;

    context.beginPath();
    context.moveTo(verticalStart.x, verticalStart.y);
    context.lineTo(verticalEnd.x, verticalEnd.y);
    context.moveTo(horizontalStart.x, horizontalStart.y);
    context.lineTo(horizontalEnd.x, horizontalEnd.y);
    context.strokeStyle = isAxis ? colors.axis : isMajor ? colors.gridMajor : colors.gridMinor;
    context.lineWidth = isAxis ? 1.2 : 1;
    context.stroke();

    if (isMajor && !isAxis) {
      context.fillStyle = colors.muted;
      context.font = "9px Consolas, monospace";
      context.textAlign = "center";
      context.fillText(String(value), verticalStart.x, toCanvas({ x: 0, y: 0 }).y + 14);
      context.textAlign = "right";
      context.fillText(String(value), toCanvas({ x: 0, y: 0 }).x - 7, horizontalStart.y + 3);
    }
  }

  context.fillStyle = colors.muted;
  context.font = "10px Consolas, monospace";
  context.textAlign = "left";
  context.fillText("x", toCanvas({ x: 105, y: 0 }).x, toCanvas({ x: 0, y: 0 }).y - 7);
  context.fillText("y", toCanvas({ x: 0, y: 105 }).x + 7, toCanvas({ x: 0, y: 105 }).y);
}

function drawRoute() {
  const linePoints = lineBoundaryPoints(state.activeAnalysis.line);
  if (linePoints.length !== 2) return;
  const first = toCanvas(linePoints[0]);
  const second = toCanvas(linePoints[1]);

  context.save();
  context.beginPath();
  context.moveTo(first.x, first.y);
  context.lineTo(second.x, second.y);
  context.strokeStyle = colors.routeSoft;
  context.lineWidth = 8;
  context.stroke();
  context.beginPath();
  context.moveTo(first.x, first.y);
  context.lineTo(second.x, second.y);
  context.strokeStyle = colors.route;
  context.lineWidth = 2;
  context.stroke();
  context.restore();

  if (state.activeStrategyId === "manual") {
    state.routeHandles.forEach((handle, index) => {
      const point = toCanvas(handle);
      context.beginPath();
      context.arc(point.x, point.y, 8, 0, Math.PI * 2);
      context.fillStyle = colors.panel;
      context.fill();
      context.strokeStyle = colors.route;
      context.lineWidth = 2;
      context.stroke();
      context.fillStyle = colors.route;
      context.font = "800 8px Inter, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(index + 1), point.x, point.y + 0.5);
    });
  }
}

function drawMissionPath() {
  const segments = state.animation.segments;
  if (!segments.length) return;

  context.save();
  context.setLineDash([5, 6]);
  context.lineWidth = 1.2;
  for (const segment of segments) {
    if (segment.type === "corridor") continue;
    const start = toCanvas(segment.start);
    const end = toCanvas(segment.end);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.strokeStyle = segment.type === "delivery" ? colors.amber : "rgba(255, 189, 74, 0.26)";
    context.stroke();
  }
  context.restore();
}

function drawTargets() {
  const maximumDistance = Math.max(
    1,
    ...state.activeAnalysis.targetResults.map((target) => target.distance),
  );

  state.activeAnalysis.targetResults.forEach((result) => {
    const originalIndex = state.targets.findIndex((target) => target.id === result.id);
    const target = toCanvas(result);
    const projection = toCanvas(result.projection);

    if (state.showDistances) {
      context.save();
      context.setLineDash([4, 5]);
      context.beginPath();
      context.moveTo(target.x, target.y);
      context.lineTo(projection.x, projection.y);
      context.strokeStyle = colors.amber;
      context.lineWidth = 1.2;
      context.stroke();
      context.setLineDash([]);

      context.beginPath();
      context.arc(projection.x, projection.y, 3.5, 0, Math.PI * 2);
      context.fillStyle = colors.route;
      context.fill();

      const midpoint = {
        x: (target.x + projection.x) / 2,
        y: (target.y + projection.y) / 2,
      };
      context.font = "9px Consolas, monospace";
      context.textAlign = "center";
      context.textBaseline = "middle";
      const label = `d=${result.distance.toFixed(1)}`;
      const labelWidth = context.measureText(label).width + 10;
      context.fillStyle = colors.panel;
      context.fillRect(midpoint.x - labelWidth / 2, midpoint.y - 8, labelWidth, 16);
      context.fillStyle = colors.amber;
      context.fillText(label, midpoint.x, midpoint.y + 0.5);
      context.restore();
    }

    context.beginPath();
    context.arc(target.x, target.y, 12, 0, Math.PI * 2);
    context.fillStyle =
      state.selectedTargetId === result.id ? "rgba(255, 189, 74, 0.3)" : colors.amberSoft;
    context.fill();

    context.beginPath();
    context.arc(target.x, target.y, 5.5, 0, Math.PI * 2);
    context.fillStyle = colors.amber;
    context.fill();
    context.strokeStyle = "#ffe2a5";
    context.lineWidth = 1.1;
    context.stroke();

    const label = state.showCoordinates
      ? `${targetLetter(originalIndex)}  ${result.label}  (${round(result.x, 1)}, ${round(result.y, 1)})`
      : `${targetLetter(originalIndex)}  ${result.label}`;
    context.font = "700 9px Inter, sans-serif";
    const labelWidth = context.measureText(label).width + 12;
    const labelX = target.x + 11;
    const labelY = target.y - 18;
    context.fillStyle = colors.panel;
    context.fillRect(labelX - 4, labelY - 10, labelWidth, 17);
    context.fillStyle = colors.text;
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(label, labelX, labelY - 1);

    context.beginPath();
    context.arc(target.x, target.y, 16 + 5 * (result.distance / maximumDistance), 0, Math.PI * 2);
    context.strokeStyle = "rgba(255, 189, 74, 0.08)";
    context.lineWidth = 1;
    context.stroke();
  });
}

function drawDrone() {
  if (!state.animation.segments.length) return;
  const travelled = state.animation.progress * state.animation.totalLength;
  const position = positionAlongSegments(state.animation.segments, travelled);
  if (!position) return;
  const point = toCanvas(position);

  context.save();
  context.translate(point.x, point.y);
  context.shadowColor = colors.route;
  context.shadowBlur = 14;
  context.fillStyle = "#dffbff";
  context.strokeStyle = colors.route;
  context.lineWidth = 1.5;

  context.beginPath();
  context.roundRect(-8, -4, 16, 8, 3);
  context.fill();
  context.stroke();
  for (const [x, y] of [
    [-11, -7],
    [11, -7],
    [-11, 7],
    [11, 7],
  ]) {
    context.beginPath();
    context.moveTo(Math.sign(x) * 5, Math.sign(y) * 2);
    context.lineTo(x, y);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 3.5, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

function draw() {
  if (!state.activeAnalysis) return;
  drawGrid();
  drawRoute();
  drawMissionPath();
  drawTargets();
  drawDrone();
}

function findStrategy(id) {
  return state.comparisons.find((strategy) => strategy.id === id) || state.comparisons[0];
}

function updateAnalysis({ resetAnimation = true } = {}) {
  state.comparisons = compareStrategies(state.targets, state.userLine);
  const active = findStrategy(state.activeStrategyId);
  state.activeStrategyId = active.id;
  state.activeAnalysis = active.analysis;

  if (!state.targets.some((target) => target.id === state.selectedTargetId)) {
    state.selectedTargetId = state.targets[0].id;
  }

  state.animation.segments = buildMissionSegments(state.activeAnalysis);
  state.animation.totalLength = state.animation.segments.reduce(
    (sum, segment) => sum + segment.length,
    0,
  );
  if (resetAnimation) {
    state.animation.progress = 0;
    state.animation.playing = false;
  }

  updateInterface();
  draw();
}

function updateInterface() {
  const active = findStrategy(state.activeStrategyId);
  document.querySelector("#activeStrategyLabel").textContent = active.name;
  document.querySelector("#activeEquation").textContent = formatLineEquation(state.activeAnalysis.line);
  document.querySelector("#totalDistance").textContent = state.activeAnalysis.totalDistance.toFixed(2);
  document.querySelector("#averageDistance").textContent =
    state.activeAnalysis.averageDistance.toFixed(2);
  document.querySelector("#maximumDistance").textContent =
    state.activeAnalysis.maximumDistance.toFixed(2);
  document.querySelector("#missionDistance").textContent =
    state.activeAnalysis.missionDistance.toFixed(2);
  document.querySelector("#targetCount").textContent = `${state.targets.length} targets`;

  document.querySelector("#playButton").classList.toggle("playing", state.animation.playing);
  document.querySelector("#progressRange").value = String(Math.round(state.animation.progress * 1000));
  document.querySelector("#playbackTitle").textContent = state.animation.playing
    ? "Drone in flight"
    : state.animation.progress >= 1
      ? "Mission complete"
      : "Mission ready";
  document.querySelector("#playbackStatus").textContent =
    `${state.animation.totalLength.toFixed(1)} units · ` +
    `${state.activeAnalysis.routeEfficiency.toFixed(1)}% corridor efficiency`;

  for (const [key, input] of Object.entries(lineInputs)) {
    if (document.activeElement !== input) input.value = round(state.userLine[key], 4);
  }

  renderStrategies();
  renderRanking();
  renderFormula();
  renderComparisons();
}

function renderTargetList() {
  targetList.innerHTML = state.targets
    .map(
      (target, index) => `
        <div class="target-row" data-target-id="${target.id}">
          <span class="target-chip">${targetLetter(index)}</span>
          <input data-field="label" aria-label="Target ${targetLetter(index)} name" value="${escapeHtml(target.label)}" />
          <input data-field="x" aria-label="Target ${targetLetter(index)} x coordinate" type="number" min="-100" max="100" step="1" value="${round(target.x, 1)}" />
          <input data-field="y" aria-label="Target ${targetLetter(index)} y coordinate" type="number" min="-100" max="100" step="1" value="${round(target.y, 1)}" />
          <button class="remove-target" type="button" aria-label="Remove ${escapeHtml(target.label)}" ${state.targets.length <= 4 ? "disabled" : ""}>×</button>
        </div>`,
    )
    .join("");
}

function renderStrategies() {
  const order = ["manual", "regression", "minimum-total", "minimax"];
  const ordered = order.map((id) => findStrategy(id));
  strategyList.innerHTML = ordered
    .map(
      (strategy) => `
        <button class="strategy-button ${strategy.id === state.activeStrategyId ? "active" : ""}" data-strategy="${strategy.id}" type="button">
          <strong>${escapeHtml(strategy.name)}</strong>
          <output>Σ ${strategy.analysis.totalDistance.toFixed(1)}</output>
          <span>${escapeHtml(strategy.description)}</span>
        </button>`,
    )
    .join("");
}

function renderRanking() {
  const sorted = [...state.activeAnalysis.targetResults].sort(
    (first, second) => first.distance - second.distance,
  );
  const maximum = Math.max(1, ...sorted.map((target) => target.distance));
  ranking.innerHTML = sorted
    .map(
      (target, index) => `
        <button class="distance-row ${target.id === state.selectedTargetId ? "active" : ""}" data-target-id="${target.id}" type="button">
          <span class="distance-rank">${String(index + 1).padStart(2, "0")}</span>
          <span>
            <span class="distance-name">${escapeHtml(target.label)}</span>
            <span class="distance-bar"><i style="width:${(target.distance / maximum) * 100}%"></i></span>
          </span>
          <span class="distance-value">${target.distance.toFixed(2)}</span>
        </button>`,
    )
    .join("");
}

function renderFormula() {
  const selected =
    state.activeAnalysis.targetResults.find((target) => target.id === state.selectedTargetId) ||
    state.activeAnalysis.targetResults[0];
  const line = state.activeAnalysis.line;
  const numerator = Math.abs(line.a * selected.x + line.b * selected.y + line.c);
  const denominator = Math.hypot(line.a, line.b);
  document.querySelector("#selectedTargetLabel").textContent = selected.label;
  document.querySelector("#formulaSubstitution").textContent =
    `|${line.a.toFixed(3)}(${selected.x.toFixed(1)}) + ${line.b.toFixed(3)}(${selected.y.toFixed(1)}) + ${line.c.toFixed(3)}| ` +
    `/ √(${line.a.toFixed(3)}² + ${line.b.toFixed(3)}²) = ${numerator.toFixed(3)} / ${denominator.toFixed(3)} = ${selected.distance.toFixed(3)}`;
}

function renderComparisons() {
  comparisonList.innerHTML = state.comparisons
    .map(
      (strategy) => `
        <button class="comparison-row ${strategy.id === state.activeStrategyId ? "active" : ""}" data-strategy="${strategy.id}" type="button">
          <strong>${escapeHtml(strategy.name)}</strong>
          <output>${strategy.analysis.missionDistance.toFixed(1)} units</output>
          <span>Σ offset ${strategy.analysis.totalDistance.toFixed(1)} · max ${strategy.analysis.maximumDistance.toFixed(1)}</span>
        </button>`,
    )
    .join("");
}

function setActiveStrategy(id) {
  state.activeStrategyId = id;
  updateAnalysis();
}

function setUserRouteFromHandles() {
  try {
    state.userLine = lineFromPoints(state.routeHandles[0], state.routeHandles[1]);
    document.querySelector("#lineError").textContent =
      "Drag the cyan handles to rotate or move the user route.";
    state.activeStrategyId = "manual";
    updateAnalysis();
  } catch (error) {
    document.querySelector("#lineError").textContent = error.message;
  }
}

function setUserRouteFromInputs() {
  try {
    const line = normalizeLine({
      a: Number(lineInputs.a.value),
      b: Number(lineInputs.b.value),
      c: Number(lineInputs.c.value),
    });
    state.userLine = line;
    state.routeHandles = lineToPoints(line, 72);
    state.activeStrategyId = "manual";
    document.querySelector("#lineError").textContent =
      "Equation applied. The route handles have been repositioned.";
    updateAnalysis();
  } catch (error) {
    document.querySelector("#lineError").textContent = error.message;
  }
}

function randomizeTargets() {
  state.targets = state.targets.map((target) => ({
    ...target,
    x: Math.round(Math.random() * 170 - 85),
    y: Math.round(Math.random() * 150 - 75),
  }));
  renderTargetList();
  updateAnalysis();
}

function addTarget(point = null) {
  if (state.targets.length >= 8) return;
  const index = state.targets.length;
  const next = point || {
    x: Math.round(Math.random() * 140 - 70),
    y: Math.round(Math.random() * 120 - 60),
  };
  const target = {
    id: `target-${crypto.randomUUID()}`,
    label: `Delivery ${targetLetter(index)}`,
    x: clamp(round(next.x, 1), -100, 100),
    y: clamp(round(next.y, 1), -100, 100),
  };
  state.targets.push(target);
  state.selectedTargetId = target.id;
  renderTargetList();
  updateAnalysis();
}

function resetMission() {
  state.targets = structuredClone(defaultTargets);
  state.routeHandles = structuredClone(defaultRouteHandles);
  state.userLine = lineFromPoints(state.routeHandles[0], state.routeHandles[1]);
  state.activeStrategyId = "manual";
  state.selectedTargetId = "target-a";
  state.showDistances = true;
  state.showCoordinates = true;
  document.querySelector("#distanceToggle").checked = true;
  document.querySelector("#coordinateToggle").checked = true;
  renderTargetList();
  updateAnalysis();
}

function hitTest(point) {
  const targets = state.targets
    .map((target) => ({ target, distance: pointDistance(point, toCanvas(target)) }))
    .sort((first, second) => first.distance - second.distance);
  if (targets[0]?.distance < 16) {
    return { type: "target", id: targets[0].target.id };
  }

  if (state.activeStrategyId === "manual") {
    const handles = state.routeHandles
      .map((handle, index) => ({ index, distance: pointDistance(point, toCanvas(handle)) }))
      .sort((first, second) => first.distance - second.distance);
    if (handles[0]?.distance < 15) {
      return { type: "handle", index: handles[0].index };
    }
  }

  return null;
}

function exportResults() {
  const active = findStrategy(state.activeStrategyId);
  const payload = {
    title: "Drone Pathing Lab Results",
    generatedAt: new Date().toISOString(),
    strategy: active.name,
    equation: formatLineEquation(state.activeAnalysis.line, 6),
    line: state.activeAnalysis.line,
    metrics: {
      totalPointToLineDistance: state.activeAnalysis.totalDistance,
      averagePointToLineDistance: state.activeAnalysis.averageDistance,
      maximumPointToLineDistance: state.activeAnalysis.maximumDistance,
      corridorSpan: state.activeAnalysis.corridorSpan,
      estimatedMissionDistance: state.activeAnalysis.missionDistance,
      corridorEfficiencyPercent: state.activeAnalysis.routeEfficiency,
    },
    targets: state.activeAnalysis.targetResults.map((target) => ({
      label: target.label,
      point: { x: target.x, y: target.y },
      perpendicularProjection: target.projection,
      pointToLineDistance: target.distance,
    })),
    alternatives: state.comparisons.map((strategy) => ({
      name: strategy.name,
      equation: formatLineEquation(strategy.analysis.line, 6),
      totalOffset: strategy.analysis.totalDistance,
      maximumOffset: strategy.analysis.maximumDistance,
      estimatedMissionDistance: strategy.analysis.missionDistance,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "drone-pathing-results.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

function animationTick(timestamp) {
  if (!state.animation.playing) return;
  if (!state.animation.lastTime) state.animation.lastTime = timestamp;
  const elapsed = timestamp - state.animation.lastTime;
  state.animation.lastTime = timestamp;
  const duration = Math.max(4500, state.animation.totalLength * 28);
  state.animation.progress = clamp(
    state.animation.progress + (elapsed / duration) * state.animation.speed,
    0,
    1,
  );

  if (state.animation.progress >= 1) {
    state.animation.playing = false;
    state.animation.lastTime = 0;
  }

  updateInterface();
  draw();
  if (state.animation.playing) requestAnimationFrame(animationTick);
}

function togglePlayback() {
  if (state.animation.progress >= 1) state.animation.progress = 0;
  state.animation.playing = !state.animation.playing;
  state.animation.lastTime = 0;
  updateInterface();
  if (state.animation.playing) requestAnimationFrame(animationTick);
}

targetList.addEventListener("change", (event) => {
  const row = event.target.closest(".target-row");
  if (!row || !event.target.dataset.field) return;
  const target = state.targets.find((candidate) => candidate.id === row.dataset.targetId);
  const field = event.target.dataset.field;
  if (field === "label") {
    target.label = event.target.value.trim() || "Unnamed target";
  } else {
    target[field] = clamp(Number(event.target.value), -100, 100);
  }
  renderTargetList();
  updateAnalysis();
});

targetList.addEventListener("click", (event) => {
  const button = event.target.closest(".remove-target");
  if (!button || state.targets.length <= 4) return;
  const row = button.closest(".target-row");
  state.targets = state.targets.filter((target) => target.id !== row.dataset.targetId);
  renderTargetList();
  updateAnalysis();
});

strategyList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-strategy]");
  if (button) setActiveStrategy(button.dataset.strategy);
});

comparisonList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-strategy]");
  if (button) setActiveStrategy(button.dataset.strategy);
});

ranking.addEventListener("click", (event) => {
  const button = event.target.closest("[data-target-id]");
  if (!button) return;
  state.selectedTargetId = button.dataset.targetId;
  updateInterface();
  draw();
});

Object.values(lineInputs).forEach((input) => input.addEventListener("change", setUserRouteFromInputs));

canvas.addEventListener("pointerdown", (event) => {
  const point = canvasPoint(event);
  const hit = hitTest(point);
  if (!hit) return;
  state.drag = hit;
  if (hit.type === "target") state.selectedTargetId = hit.id;
  canvas.setPointerCapture(event.pointerId);
  canvas.style.cursor = "grabbing";
});

canvas.addEventListener("pointermove", (event) => {
  const point = canvasPoint(event);
  if (!state.drag) {
    canvas.style.cursor = hitTest(point) ? "grab" : "crosshair";
    return;
  }

  const logical = fromCanvas(point);
  const bounded = {
    x: clamp(round(logical.x, 1), -100, 100),
    y: clamp(round(logical.y, 1), -100, 100),
  };

  if (state.drag.type === "target") {
    const target = state.targets.find((candidate) => candidate.id === state.drag.id);
    Object.assign(target, bounded);
    renderTargetList();
    updateAnalysis();
  } else {
    state.routeHandles[state.drag.index] = bounded;
    setUserRouteFromHandles();
  }
});

canvas.addEventListener("pointerup", (event) => {
  state.drag = null;
  canvas.releasePointerCapture(event.pointerId);
  canvas.style.cursor = "crosshair";
});

canvas.addEventListener("dblclick", (event) => {
  if (!hitTest(canvasPoint(event))) addTarget(fromCanvas(canvasPoint(event)));
});

document.querySelector("#addTargetButton").addEventListener("click", () => addTarget());
document.querySelector("#randomizeButton").addEventListener("click", randomizeTargets);
document.querySelector("#resetButton").addEventListener("click", resetMission);
document.querySelector("#exportButton").addEventListener("click", exportResults);
document.querySelector("#playButton").addEventListener("click", togglePlayback);
document.querySelector("#progressRange").addEventListener("input", (event) => {
  state.animation.playing = false;
  state.animation.progress = Number(event.target.value) / 1000;
  updateInterface();
  draw();
});
document.querySelector("#speedSelect").addEventListener("change", (event) => {
  state.animation.speed = Number(event.target.value);
});
document.querySelector("#distanceToggle").addEventListener("change", (event) => {
  state.showDistances = event.target.checked;
  draw();
});
document.querySelector("#coordinateToggle").addEventListener("change", (event) => {
  state.showCoordinates = event.target.checked;
  draw();
});
document.querySelector("#presentationButton").addEventListener("click", () => {
  document.body.classList.toggle("presentation-mode");
  setTimeout(resizeCanvas, 50);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("presentation-mode")) {
    document.body.classList.remove("presentation-mode");
    setTimeout(resizeCanvas, 50);
  }
});

new ResizeObserver(resizeCanvas).observe(canvasWrap);
renderTargetList();
updateAnalysis();
