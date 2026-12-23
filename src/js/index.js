import imagesLoaded from "imagesloaded";
import { createGardenState } from "@/js/state/garden-state.js";
import { decodeGardenFromHash } from "@/js/state/share-codec.js";
import { createMeadowSoundscape } from "@/js/audio/meadow-soundscape.js";
import { MeadowScene } from "@/js/meadow/meadow-scene.js";
import { createEditorControls } from "@/js/ui/editor-controls.js";
import { createGiftControls } from "@/js/ui/gift-controls.js";

document.documentElement.classList.add("js");

async function loadScriptFont() {
  if (!document.fonts || !document.fonts.load) {
    return;
  }
  try {
    await Promise.race([
      document.fonts.load('400 72px "Pacifico"'),
      new Promise((resolve) => window.setTimeout(resolve, 4000)),
    ]);
  } catch (error) {
    console.warn("Pacifico font preload failed, falling back to cursive:", error?.message || error);
  }
}

async function init() {
  const canvas = document.getElementById("meadow-canvas");
  if (!canvas) {
    return;
  }

  const gardenState = createGardenState();
  const soundscape = createMeadowSoundscape();
  const sharedGarden = decodeGardenFromHash(window.location.hash);

  if (sharedGarden) {
    gardenState.setLightMood(sharedGarden.lightMood);
  }

  const meadowScene = new MeadowScene(canvas, gardenState, { soundscape });
  const editorControls = createEditorControls({ gardenState, meadowScene, soundscape });
  const giftControls = createGiftControls({
    gardenState,
    meadowScene,
    onExitGiftMode: () => editorControls.syncLayout(),
  });

  if (sharedGarden) {
    giftControls.prepareInitialGiftUi();
  }

  await loadScriptFont();

  if (sharedGarden) {
    giftControls.enterGiftMode(sharedGarden);
  } else if (gardenState.getSnapshot().text.trim()) {
    meadowScene.syncFromState(gardenState.getSnapshot(), "text");
  }

  window.addEventListener("hashchange", () => {
    const updated = decodeGardenFromHash(window.location.hash);
    if (updated) {
      giftControls.enterGiftMode(updated);
    }
  });
}

imagesLoaded(document.body, () => {
  document.body.classList.remove("loading");
  init();
});
