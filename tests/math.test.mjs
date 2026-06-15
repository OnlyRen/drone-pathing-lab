import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeLine,
  buildMissionSegments,
  lineFromPoints,
  optimizeRoute,
  orthogonalRegressionLine,
  pointDistance,
  pointLineDistance,
  projectPointToLine,
} from "../src/math.js";

const closeTo = (actual, expected, tolerance = 1e-8) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
};

test("calculates Euclidean point-to-point distance", () => {
  closeTo(pointDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});

test("calculates point-to-line distance and perpendicular projection", () => {
  const line = { a: 0, b: 1, c: -2 };
  closeTo(pointLineDistance({ x: 4, y: 7 }, line), 5);
  assert.deepEqual(projectPointToLine({ x: 4, y: 7 }, line), { x: 4, y: 2 });
});

test("builds a normalized line from two points", () => {
  const line = lineFromPoints({ x: 0, y: 0 }, { x: 10, y: 10 });
  closeTo(pointLineDistance({ x: 5, y: 5 }, line), 0);
  closeTo(pointLineDistance({ x: 0, y: 1 }, line), Math.SQRT1_2);
});

test("orthogonal regression recovers collinear targets", () => {
  const points = [
    { x: -10, y: -10 },
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ];
  const analysis = analyzeLine(points, orthogonalRegressionLine(points));
  closeTo(analysis.totalDistance, 0);
});

test("minimum-total route is no worse than a poor user route", () => {
  const points = [
    { x: -20, y: -18 },
    { x: -5, y: -4 },
    { x: 10, y: 11 },
    { x: 25, y: 26 },
  ];
  const poorRoute = analyzeLine(points, { a: 0, b: 1, c: -60 });
  const optimized = optimizeRoute(points, "totalDistance");
  assert.ok(optimized.totalDistance < poorRoute.totalDistance);
});

test("mission path includes corridor travel and return trips", () => {
  const points = [
    { id: "a", x: 0, y: 2 },
    { id: "b", x: 10, y: -3 },
  ];
  const analysis = analyzeLine(points, { a: 0, b: 1, c: 0 });
  const segments = buildMissionSegments(analysis);
  closeTo(segments.reduce((sum, segment) => sum + segment.length, 0), 20);
  assert.equal(segments.filter((segment) => segment.type === "delivery").length, 2);
});
