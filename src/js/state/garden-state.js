import {
  FLOWER_SPECIES_MAP,
  MEADOW_CONFIG,
  SHARE_LIMITS,
  TOOLS,
} from "@/js/config/garden-config.js";
import {
  DEFAULT_LIGHT_MOOD,
  isValidLightMood,
} from "@/js/config/light-moods.js";
import { clamp } from "@/js/utils/math.js";

function sanitizeText(rawText) {
  if (typeof rawText !== "string") {
    return "";
  }
  return rawText
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, SHARE_LIMITS.maxTextLength);
}

function isValidSpeciesKey(key) {
  return typeof key === "string" && Boolean(FLOWER_SPECIES_MAP[key]);
}

function isValidTool(tool) {
  return tool === TOOLS.CUT || tool === TOOLS.FLOWERS;
}

export function createGardenState() {
  const listeners = new Set();
  let nextStrokeId = 1;

  let state = {
    text: "",
    textStyle: TOOLS.CUT,
    textSpecies: "white",
    activeTool: TOOLS.CUT,
    activeSpecies: "white",
    lightMood: DEFAULT_LIGHT_MOOD,
    strokes: [],
    activeStroke: null,
  };

  function emit(reason) {
    const snapshot = getSnapshot();
    for (const listener of listeners) {
      listener(snapshot, reason);
    }
  }

  function getSnapshot() {
    const hasCutStroke = state.strokes.some((stroke) => stroke.type === TOOLS.CUT);
    const hasCutText = state.text.trim().length > 0 && state.textStyle === TOOLS.CUT;
    return {
      text: state.text,
      textStyle: state.textStyle,
      textSpecies: state.textSpecies,
      activeTool: state.activeTool,
      activeSpecies: state.activeSpecies,
      lightMood: state.lightMood,
      strokes: state.strokes,
      activeStroke: state.activeStroke,
      canUndo: state.strokes.length > 0,
      canClear: state.strokes.length > 0 || state.text.trim().length > 0,
      hasCutGrass: hasCutStroke || hasCutText,
    };
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function setTool(tool) {
    if (!isValidTool(tool) || state.activeTool === tool) {
      return;
    }
    const hasWord = state.text.trim().length > 0;
    state = {
      ...state,
      activeTool: tool,
      textStyle: tool,
      textSpecies: tool === TOOLS.FLOWERS ? state.activeSpecies : state.textSpecies,
    };
    emit(hasWord ? "text" : "tool");
  }

  function setSpecies(speciesKey) {
    if (!isValidSpeciesKey(speciesKey)) {
      return;
    }
    const shouldUpdateTextSpecies = state.textStyle === TOOLS.FLOWERS;
    state = {
      ...state,
      activeSpecies: speciesKey,
      textSpecies: shouldUpdateTextSpecies ? speciesKey : state.textSpecies,
    };
    emit(shouldUpdateTextSpecies && state.text.trim() ? "text" : "species");
  }

  function setLightMood(moodKey) {
    if (!isValidLightMood(moodKey) || state.lightMood === moodKey) {
      return;
    }
    state = { ...state, lightMood: moodKey };
    emit("mood");
  }

  function setText(rawText) {
    const cleanText = sanitizeText(rawText);
    if (cleanText === state.text) {
      return;
    }
    const nextTextStyle = state.text.length === 0 ? state.activeTool : state.textStyle;
    const nextTextSpecies =
      nextTextStyle === TOOLS.FLOWERS ? state.activeSpecies : state.textSpecies;

    state = {
      ...state,
      text: cleanText,
      textStyle: nextTextStyle,
      textSpecies: nextTextSpecies,
    };
    emit("text");
  }

  function setTextStyle(style) {
    if (!isValidTool(style) || state.textStyle === style) {
      return;
    }
    state = {
      ...state,
      textStyle: style,
      textSpecies: style === TOOLS.FLOWERS ? state.activeSpecies : state.textSpecies,
    };
    emit("text");
  }

  function startStroke(x, y, options = {}) {
    const point = { x: clamp(0, 1, x), y: clamp(0, 1, y) };
    const strokeType = isValidTool(options.type) ? options.type : state.activeTool;
    const strokeSpecies = isValidSpeciesKey(options.species)
      ? options.species
      : state.activeSpecies;
    const stroke = {
      id: nextStrokeId++,
      type: strokeType,
      species: strokeSpecies,
      radius: MEADOW_CONFIG.cutBrushRadius,
      points: [point],
    };

    state = {
      ...state,
      activeStroke: stroke,
      strokes: [...state.strokes.slice(-(SHARE_LIMITS.maxStrokes - 1)), stroke],
    };
    emit("stroke-start");
    return stroke;
  }

  function appendStrokePoint(x, y) {
    const current = state.activeStroke;
    if (!current || current.points.length >= SHARE_LIMITS.maxPointsPerStroke) {
      return null;
    }

    const clampedX = clamp(0, 1, x);
    const clampedY = clamp(0, 1, y);
    const last = current.points[current.points.length - 1];
    const distance = Math.hypot(clampedX - last.x, clampedY - last.y);

    if (distance < MEADOW_CONFIG.minPointDistance) {
      return null;
    }

    const point = { x: clampedX, y: clampedY };
    const updatedStroke = {
      ...current,
      points: [...current.points, point],
    };

    const nextStrokes = state.strokes.slice(0, -1);
    nextStrokes.push(updatedStroke);

    state = {
      ...state,
      activeStroke: updatedStroke,
      strokes: nextStrokes,
    };
    emit("stroke-move");
    return { from: last, to: point, stroke: updatedStroke };
  }

  function finishStroke() {
    if (!state.activeStroke) {
      return;
    }
    state = { ...state, activeStroke: null };
    emit("stroke-end");
  }

  function undoLastStroke() {
    if (state.strokes.length === 0) {
      return null;
    }
    const removed = state.strokes[state.strokes.length - 1];
    state = {
      ...state,
      activeStroke: null,
      strokes: state.strokes.slice(0, -1),
    };
    emit("undo");
    return removed;
  }

  function clearField() {
    if (state.strokes.length === 0 && state.text.length === 0) {
      return false;
    }
    state = {
      ...state,
      text: "",
      strokes: [],
      activeStroke: null,
    };
    emit("clear");
    return true;
  }

  function clearCutGrass() {
    const remainingStrokes = state.strokes.filter(
      (stroke) => stroke.type !== TOOLS.CUT
    );
    const shouldClearText =
      state.text.length > 0 && state.textStyle === TOOLS.CUT;

    if (remainingStrokes.length === state.strokes.length && !shouldClearText) {
      return false;
    }

    state = {
      ...state,
      text: shouldClearText ? "" : state.text,
      strokes: remainingStrokes,
      activeStroke:
        state.activeStroke?.type === TOOLS.CUT ? null : state.activeStroke,
    };
    emit("regrow");
    return true;
  }

  function hydrateFromShare(payload) {
    const restoredStrokes = payload.strokes.map((item) => ({
      id: nextStrokeId++,
      type: item.type,
      species: item.species,
      radius: MEADOW_CONFIG.cutBrushRadius,
      points: item.points,
    }));

    state = {
      ...state,
      text: payload.text,
      textStyle: payload.textStyle,
      textSpecies: payload.textSpecies,
      activeTool: payload.textStyle,
      activeSpecies: payload.textSpecies,
      lightMood: isValidLightMood(payload.lightMood)
        ? payload.lightMood
        : DEFAULT_LIGHT_MOOD,
      strokes: restoredStrokes,
      activeStroke: null,
    };
    emit("restore");
  }

  return {
    getSnapshot,
    subscribe,
    setTool,
    setSpecies,
    setLightMood,
    setText,
    setTextStyle,
    startStroke,
    appendStrokePoint,
    finishStroke,
    undoLastStroke,
    clearField,
    clearCutGrass,
    hydrateFromShare,
  };
}
