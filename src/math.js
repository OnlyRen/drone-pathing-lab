export const EPSILON = 1e-9;

export function pointDistance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function normalizeLine(line) {
  const magnitude = Math.hypot(line.a, line.b);
  if (magnitude < EPSILON) {
    throw new Error("A and B cannot both be zero.");
  }

  let normalized = {
    a: line.a / magnitude,
    b: line.b / magnitude,
    c: line.c / magnitude,
  };

  if (normalized.a < -EPSILON || (Math.abs(normalized.a) < EPSILON && normalized.b < 0)) {
    normalized = {
      a: -normalized.a,
      b: -normalized.b,
      c: -normalized.c,
    };
  }

  return normalized;
}

export function lineFromPoints(first, second) {
  if (pointDistance(first, second) < EPSILON) {
    throw new Error("A route needs two different points.");
  }

  return normalizeLine({
    a: first.y - second.y,
    b: second.x - first.x,
    c: first.x * second.y - second.x * first.y,
  });
}

export function signedPointLineDistance(point, line) {
  const normalized = normalizeLine(line);
  return normalized.a * point.x + normalized.b * point.y + normalized.c;
}

export function pointLineDistance(point, line) {
  return Math.abs(signedPointLineDistance(point, line));
}

export function projectPointToLine(point, line) {
  const normalized = normalizeLine(line);
  const signedDistance =
    normalized.a * point.x + normalized.b * point.y + normalized.c;

  return {
    x: point.x - normalized.a * signedDistance,
    y: point.y - normalized.b * signedDistance,
  };
}

export function routeDirection(line) {
  const normalized = normalizeLine(line);
  return { x: normalized.b, y: -normalized.a };
}

export function routeCoordinate(point, line) {
  const direction = routeDirection(line);
  return point.x * direction.x + point.y * direction.y;
}

export function lineToPoints(line, distance = 55) {
  const normalized = normalizeLine(line);
  const center = { x: -normalized.a * normalized.c, y: -normalized.b * normalized.c };
  const direction = routeDirection(normalized);

  return [
    {
      x: center.x - direction.x * distance,
      y: center.y - direction.y * distance,
    },
    {
      x: center.x + direction.x * distance,
      y: center.y + direction.y * distance,
    },
  ];
}

export function orthogonalRegressionLine(points) {
  if (points.length < 2) {
    throw new Error("At least two targets are required.");
  }

  const centroid = points.reduce(
    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
    { x: 0, y: 0 },
  );
  centroid.x /= points.length;
  centroid.y /= points.length;

  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const point of points) {
    const dx = point.x - centroid.x;
    const dy = point.y - centroid.y;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }

  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const normal = { x: -direction.y, y: direction.x };

  return normalizeLine({
    a: normal.x,
    b: normal.y,
    c: -(normal.x * centroid.x + normal.y * centroid.y),
  });
}

export function analyzeLine(points, line) {
  const normalized = normalizeLine(line);
  const targetResults = points
    .map((point) => {
      const projection = projectPointToLine(point, normalized);
      return {
        ...point,
        distance: pointDistance(point, projection),
        projection,
        routeCoordinate: routeCoordinate(projection, normalized),
      };
    })
    .sort((first, second) => first.routeCoordinate - second.routeCoordinate);

  const distances = targetResults.map((result) => result.distance);
  const totalDistance = distances.reduce((sum, distance) => sum + distance, 0);
  const averageDistance = totalDistance / distances.length;
  const maximumDistance = Math.max(...distances);
  const rmsDistance = Math.sqrt(
    distances.reduce((sum, distance) => sum + distance * distance, 0) /
      distances.length,
  );
  const corridorSpan =
    targetResults.at(-1).routeCoordinate - targetResults[0].routeCoordinate;
  const missionDistance = corridorSpan + 2 * totalDistance;
  const routeEfficiency =
    missionDistance < EPSILON ? 100 : (corridorSpan / missionDistance) * 100;

  return {
    line: normalized,
    targetResults,
    totalDistance,
    averageDistance,
    maximumDistance,
    rmsDistance,
    corridorSpan,
    missionDistance,
    routeEfficiency,
  };
}

function pairCandidateLines(points) {
  const lines = [];
  for (let first = 0; first < points.length; first += 1) {
    for (let second = first + 1; second < points.length; second += 1) {
      if (pointDistance(points[first], points[second]) > EPSILON) {
        lines.push(lineFromPoints(points[first], points[second]));
      }
    }
  }
  return lines;
}

export function optimizeRoute(points, objective = "totalDistance") {
  const candidates = [orthogonalRegressionLine(points), ...pairCandidateLines(points)];
  let best = analyzeLine(points, candidates[0]);

  for (const candidate of candidates.slice(1)) {
    const analysis = analyzeLine(points, candidate);
    if (analysis[objective] < best[objective] - EPSILON) {
      best = analysis;
    }
  }

  return best;
}

export function compareStrategies(points, userLine) {
  const strategies = [
    {
      id: "manual",
      name: "User route",
      description: "The line you define with handles or coefficients.",
      analysis: analyzeLine(points, userLine),
    },
    {
      id: "regression",
      name: "Best-fit route",
      description: "Orthogonal least-squares line; minimizes squared distances.",
      analysis: analyzeLine(points, orthogonalRegressionLine(points)),
    },
    {
      id: "minimum-total",
      name: "Minimum total",
      description: "Best target-pair route for the sum of distances.",
      analysis: optimizeRoute(points, "totalDistance"),
    },
    {
      id: "minimax",
      name: "Minimax route",
      description: "Best target-pair route for the worst-served target.",
      analysis: optimizeRoute(points, "maximumDistance"),
    },
  ];

  return strategies.sort(
    (first, second) => first.analysis.missionDistance - second.analysis.missionDistance,
  );
}

export function buildMissionSegments(analysis) {
  const segments = [];
  let current = analysis.targetResults[0].projection;

  for (const target of analysis.targetResults) {
    if (pointDistance(current, target.projection) > EPSILON) {
      segments.push({ type: "corridor", start: current, end: target.projection });
    }
    if (target.distance > EPSILON) {
      segments.push({ type: "delivery", start: target.projection, end: target });
      segments.push({ type: "return", start: target, end: target.projection });
    }
    current = target.projection;
  }

  return segments.map((segment) => ({
    ...segment,
    length: pointDistance(segment.start, segment.end),
  }));
}

export function positionAlongSegments(segments, travelled) {
  if (!segments.length) {
    return null;
  }

  let remaining = travelled;
  for (const segment of segments) {
    if (remaining <= segment.length) {
      const ratio = segment.length < EPSILON ? 1 : remaining / segment.length;
      return {
        x: segment.start.x + (segment.end.x - segment.start.x) * ratio,
        y: segment.start.y + (segment.end.y - segment.start.y) * ratio,
        type: segment.type,
      };
    }
    remaining -= segment.length;
  }

  return { ...segments.at(-1).end, type: segments.at(-1).type };
}

export function formatLineEquation(line, digits = 3) {
  const normalized = normalizeLine(line);
  const format = (value) => {
    const rounded = Number(value.toFixed(digits));
    return Object.is(rounded, -0) ? "0" : String(rounded);
  };

  const bSign = normalized.b >= 0 ? "+" : "−";
  const cSign = normalized.c >= 0 ? "+" : "−";
  return `${format(normalized.a)}x ${bSign} ${format(Math.abs(normalized.b))}y ${cSign} ${format(Math.abs(normalized.c))} = 0`;
}
