import { describe, expect, test } from "bun:test";
import { TOOLS } from "@/js/config/garden-config.js";
import { createGardenState } from "@/js/state/garden-state.js";
import {
  decodeGardenFromHash,
  encodeGardenToHash,
} from "@/js/state/share-codec.js";

describe("createGardenState", () => {
  test("switches typed word rendering style when toggling between Cut grass and Flowers", () => {
    const store = createGardenState();

    store.setText("Hola");
    expect(store.getSnapshot().textStyle).toBe(TOOLS.CUT);

    store.setTool(TOOLS.FLOWERS);
    expect(store.getSnapshot().textStyle).toBe(TOOLS.FLOWERS);

    store.setSpecies("crimson");
    expect(store.getSnapshot().textSpecies).toBe("crimson");
  });

  test("tracks stroke history and supports undo", () => {
    const store = createGardenState();

    store.startStroke(0.2, 0.3);
    store.appendStrokePoint(0.6, 0.7);
    store.finishStroke();
    expect(store.getSnapshot().canUndo).toBe(true);
    expect(store.getSnapshot().strokes).toHaveLength(1);

    store.undoLastStroke();
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(store.getSnapshot().strokes).toHaveLength(0);
  });

  test("clearField resets both text and drawn strokes and updates canClear", () => {
    const store = createGardenState();
    expect(store.getSnapshot().canClear).toBe(false);
    expect(store.clearField()).toBe(false);

    store.setText("tech");
    store.startStroke(0.3, 0.4);
    store.appendStrokePoint(0.6, 0.5);
    store.finishStroke();
    expect(store.getSnapshot().canClear).toBe(true);

    let lastReason = null;
    store.subscribe((_snapshot, reason) => {
      lastReason = reason;
    });

    expect(store.clearField()).toBe(true);
    const snapshot = store.getSnapshot();
    expect(lastReason).toBe("clear");
    expect(snapshot.text).toBe("");
    expect(snapshot.strokes).toHaveLength(0);
    expect(snapshot.canUndo).toBe(false);
    expect(snapshot.canClear).toBe(false);
  });

  test("clearCutGrass removes cut strokes and cut text while preserving planted flowers", () => {
    const store = createGardenState();
    store.setText("mown");
    store.startStroke(0.2, 0.3);
    store.finishStroke();

    store.setTool(TOOLS.FLOWERS);
    store.setSpecies("pink");
    store.startStroke(0.6, 0.7);
    store.finishStroke();
    expect(store.getSnapshot().hasCutGrass).toBe(true);
    expect(store.getSnapshot().strokes).toHaveLength(2);

    expect(store.clearCutGrass()).toBe(true);
    const after = store.getSnapshot();
    expect(after.hasCutGrass).toBe(false);
    expect(after.strokes).toHaveLength(1);
    expect(after.strokes[0].type).toBe(TOOLS.FLOWERS);
    expect(after.text).toBe("mown");
  });
});

describe("share-codec", () => {
  test("round-trips text, style, species, and strokes cleanly", () => {
    const store = createGardenState();
    store.setText("hello friend");
    store.setTool(TOOLS.FLOWERS);
    store.setSpecies("crimson");
    store.startStroke(0.25, 0.4);
    store.appendStrokePoint(0.75, 0.6);
    store.finishStroke();

    const hash = encodeGardenToHash(store.getSnapshot());
    const decoded = decodeGardenFromHash(hash);

    expect(decoded).not.toBeNull();
    expect(decoded.text).toBe("hello friend");
    expect(decoded.textStyle).toBe(TOOLS.FLOWERS);
    expect(decoded.textSpecies).toBe("crimson");
    expect(decoded.strokes).toHaveLength(1);
    expect(decoded.strokes[0].points).toHaveLength(2);
  });

  test("rejects malformed or oversized hashes safely", () => {
    expect(decodeGardenFromHash("#g=!!!not-base64!!!")).toBeNull();
    expect(decodeGardenFromHash(`#g=${"a".repeat(20000)}`)).toBeNull();
    expect(decodeGardenFromHash("#other=123")).toBeNull();
  });

  test("clamps out-of-range coordinates and falls back for unknown flower species", () => {
    const hash = encodeGardenToHash({
      text: "safe",
      textStyle: TOOLS.FLOWERS,
      textSpecies: "unknown",
      strokes: [
        {
          type: TOOLS.CUT,
          species: "invalid-species",
          points: [{ x: 42, y: -9 }],
        },
      ],
    });

    const decoded = decodeGardenFromHash(hash);
    expect(decoded.textSpecies).toBe("white");
    expect(decoded.strokes[0].species).toBe("white");
    expect(decoded.strokes[0].points[0]).toEqual({ x: 1, y: 0 });
  });
});
