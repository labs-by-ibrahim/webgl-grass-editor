import { MEADOW_CONFIG, TOOLS } from "@/js/config/garden-config.js";

const GRASS_SCRIPT_FONT = '"Pacifico", cursive';

function createDeterministicRng(seedText) {
  let state = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    state ^= seedText.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function measureScriptInkWidth(ctx, line) {
  const metrics = ctx.measureText(line);
  const inkSpan =
    (metrics.actualBoundingBoxLeft || 0) + (metrics.actualBoundingBoxRight || 0);
  return Math.max(metrics.width, inkSpan) * 1.04;
}

function measureBestTypography(ctx, text, width, height) {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return { fontSize: 0, lines: [] };
  }

  const words = normalized.split(" ");
  ctx.font = `400 100px ${GRASS_SCRIPT_FONT}`;
  ctx.textAlign = "center";

  let best = null;
  const evaluateSplit = (lines) => {
    const widest = Math.max(...lines.map((line) => measureScriptInkWidth(ctx, line)));
    if (widest <= 0) {
      return;
    }
    const fontSize = Math.min(
      (100 * width * 0.80) / widest,
      (height * 0.82) / (lines.length * 1.45),
      height * 0.44
    );
    if (!best || fontSize > best.fontSize) {
      best = { fontSize, lines };
    }
  };

  evaluateSplit([normalized]);
  for (let i = 1; i < words.length; i += 1) {
    evaluateSplit([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
    for (let j = i + 1; j < words.length && words.length <= 10; j += 1) {
      evaluateSplit([
        words.slice(0, i).join(" "),
        words.slice(i, j).join(" "),
        words.slice(j).join(" "),
      ]);
    }
  }

  return best || { fontSize: 32, lines: [normalized] };
}

function drawTypographyMask(ctx, text, width, height, strokeFactor = 0.05) {
  const layout = measureBestTypography(ctx, text, width, height);
  const { fontSize, lines } = layout;
  if (lines.length === 0 || fontSize <= 0) {
    return layout;
  }

  ctx.save();
  ctx.font = `400 ${fontSize}px ${GRASS_SCRIPT_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = strokeFactor > 0 ? Math.max(1.2, fontSize * strokeFactor) : 0;

  const lineHeight = fontSize * 1.42;
  const startY = height * 0.5 - ((lines.length - 1) * lineHeight) * 0.5;

  lines.forEach((line, index) => {
    const y = startY + index * lineHeight;
    ctx.fillText(line, width * 0.5, y);
    if (ctx.lineWidth > 0) {
      ctx.strokeText(line, width * 0.5, y);
    }
  });

  ctx.restore();
  return layout;
}

function drawCutStroke(ctx, stroke, width, height) {
  const { points, radius } = stroke;
  if (!points || points.length === 0) {
    return;
  }

  const pxRadius = radius * height;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";

  ctx.shadowColor = "rgba(255, 255, 255, 0.85)";
  ctx.shadowBlur = Math.max(3, pxRadius * 0.34);

  if (points.length === 1) {
    const px = points[0].x * width;
    const py = (1 - points[0].y) * height;
    ctx.beginPath();
    ctx.arc(px, py, pxRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.lineWidth = pxRadius * 1.12;
  ctx.beginPath();
  ctx.moveTo(points[0].x * width, (1 - points[0].y) * height);

  for (let i = 1; i < points.length - 1; i += 1) {
    const currX = points[i].x * width;
    const currY = (1 - points[i].y) * height;
    const nextX = points[i + 1].x * width;
    const nextY = (1 - points[i + 1].y) * height;
    ctx.quadraticCurveTo(currX, currY, (currX + nextX) * 0.5, (currY + nextY) * 0.5);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x * width, (1 - last.y) * height);
  ctx.stroke();
  ctx.restore();
}

export function createMaskManager() {
  const width = MEADOW_CONFIG.maskWidth;
  const height = MEADOW_CONFIG.maskHeight;

  const cutCanvas = document.createElement("canvas");
  cutCanvas.width = width;
  cutCanvas.height = height;
  const cutCtx = cutCanvas.getContext("2d", { willReadFrequently: false });

  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 640;
  sampleCanvas.height = 480;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

  function redrawCutMask(snapshot, textRevealProgress = 1) {
    cutCtx.clearRect(0, 0, width, height);
    cutCtx.fillStyle = "#000000";
    cutCtx.fillRect(0, 0, width, height);

    const progress = Math.max(0, Math.min(1, textRevealProgress));
    if (snapshot.text.trim() && snapshot.textStyle === TOOLS.CUT && progress > 0) {
      cutCtx.save();
      if (progress < 1) {
        const revealX = width * (0.06 + 0.88 * progress);
        cutCtx.beginPath();
        cutCtx.rect(0, 0, revealX, height);
        cutCtx.clip();
      }
      cutCtx.shadowColor = "rgba(255, 255, 255, 0.85)";
      cutCtx.shadowBlur = 4;
      drawTypographyMask(cutCtx, snapshot.text, width, height, 0.055);
      cutCtx.restore();
    }

    for (const stroke of snapshot.strokes) {
      if (stroke.type === TOOLS.CUT) {
        drawCutStroke(cutCtx, stroke, width, height);
      }
    }
  }

  function sampleFlowerTextPositions(text, maxCount = 1250) {
    const clean = text.trim();
    if (!clean) {
      return [];
    }

    const sWidth = sampleCanvas.width;
    const sHeight = sampleCanvas.height;
    sampleCtx.clearRect(0, 0, sWidth, sHeight);
    const { fontSize } = drawTypographyMask(sampleCtx, clean, sWidth, sHeight, 0.01);
    if (fontSize <= 0) {
      return [];
    }

    const imageData = sampleCtx.getImageData(0, 0, sWidth, sHeight).data;
    const rng = createDeterministicRng(clean);
    const alphaAt = (px, py) => imageData[(py * sWidth + px) * 4 + 3];

    const coreCandidates = [];
    const edgeCandidates = [];
    const probe = Math.max(3, Math.round(fontSize * 0.055));

    for (let y = probe; y < sHeight - probe; y += 2) {
      for (let x = probe; x < sWidth - probe; x += 2) {
        if (alphaAt(x, y) < 150) {
          continue;
        }
        const isInterior =
          alphaAt(x - probe, y) > 130 &&
          alphaAt(x + probe, y) > 130 &&
          alphaAt(x, y - probe) > 130 &&
          alphaAt(x, y + probe) > 130;

        const point = {
          x: (x + (rng() - 0.5) * 0.9) / sWidth,
          y: 1 - (y + (rng() - 0.5) * 0.9) / sHeight,
          isInterior,
        };
        if (isInterior) {
          coreCandidates.push(point);
        } else {
          edgeCandidates.push(point);
        }
      }
    }

    const shuffle = (list) => {
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const swap = list[i];
        list[i] = list[j];
        list[j] = swap;
      }
    };

    shuffle(coreCandidates);
    shuffle(edgeCandidates);

    // Place interior pixels before edges so outline blossoms never crowd into letter counters.
    const ordered = coreCandidates.concat(edgeCandidates);

    const sizeRatio = Math.max(0.46, Math.min(1.0, fontSize / (sHeight * 0.34)));
    const minDist = Math.max(0.0086, 0.0152 * sizeRatio);
    const minDistSq = minDist * minDist;
    const baseRadius = 0.0185 * sizeRatio;

    const cellSize = minDist;
    const gridCols = Math.ceil(MEADOW_CONFIG.aspect / cellSize) + 2;
    const grid = new Map();

    const isSpaceFree = (ax, ay) => {
      const gx = Math.floor(ax / cellSize);
      const gy = Math.floor(ay / cellSize);
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const bucket = grid.get((gy + oy) * gridCols + (gx + ox));
          if (!bucket) {
            continue;
          }
          for (let i = 0; i < bucket.length; i += 1) {
            const dx = ax - bucket[i].ax;
            const dy = ay - bucket[i].ay;
            if (dx * dx + dy * dy < minDistSq) {
              return false;
            }
          }
        }
      }
      return true;
    };

    const selected = [];
    for (let i = 0; i < ordered.length && selected.length < maxCount; i += 1) {
      const candidate = ordered[i];
      const ax = candidate.x * MEADOW_CONFIG.aspect;
      const ay = candidate.y;
      if (!isSpaceFree(ax, ay)) {
        continue;
      }

      const gx = Math.floor(ax / cellSize);
      const gy = Math.floor(ay / cellSize);
      const key = gy * gridCols + gx;
      const bucket = grid.get(key);
      if (bucket) {
        bucket.push({ ax, ay });
      } else {
        grid.set(key, [{ ax, ay }]);
      }

      const scaleFactor = candidate.isInterior
        ? 0.88 + rng() * 0.24
        : 0.62 + rng() * 0.18;

      selected.push({
        x: candidate.x,
        y: candidate.y,
        seed: rng(),
        radius: baseRadius * scaleFactor,
      });
    }

    return selected;
  }

  return {
    cutCanvas,
    width,
    height,
    redrawCutMask,
    sampleFlowerTextPositions,
  };
}
