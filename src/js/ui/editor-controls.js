import { FLOWER_SPECIES, TOOLS } from "@/js/config/garden-config.js";
import { encodeGardenToHash } from "@/js/state/share-codec.js";

const DEFAULT_HINT = "Type or draw, then send the link.";

function createSpeciesButton(species, index, onSelect) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-btn toolbar__species-btn";
  button.dataset.species = species.key;
  button.style.setProperty("--item-index", String(index));
  button.setAttribute("aria-pressed", "false");
  button.textContent = species.label;
  button.addEventListener("click", () => onSelect(species.key));
  return button;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const succeeded = document.execCommand("copy");
  document.body.removeChild(textarea);
  return succeeded;
}

export function createEditorControls({
  gardenState,
  meadowScene,
  soundscape = null,
}) {
  const wordInput = document.getElementById("garden-word-input");
  const cutButton = document.getElementById("tool-cut");
  const flowersButton = document.getElementById("tool-flowers");
  const paletteContainer = document.getElementById("flower-palette");
  const paletteInner =
    paletteContainer.querySelector(".toolbar__palette-inner") || paletteContainer;
  const undoButton = document.getElementById("action-undo");
  const clearButton = document.getElementById("action-clear");
  const rainButton = document.getElementById("action-rain");
  const soundButton = document.getElementById("action-sound");
  const saveButton = document.getElementById("action-save");
  const shareButton = document.getElementById("action-share");
  const hintLabel = document.getElementById("editor-hint");

  let hintTimer = null;

  function showTemporaryHint(message) {
    if (!hintLabel) {
      return;
    }
    hintLabel.textContent = message;
    if (hintTimer) {
      window.clearTimeout(hintTimer);
    }
    hintTimer = window.setTimeout(() => {
      hintLabel.textContent = DEFAULT_HINT;
      hintTimer = null;
    }, 2600);
  }

  const speciesButtons = new Map();
  paletteInner.replaceChildren();
  FLOWER_SPECIES.forEach((species, index) => {
    const button = createSpeciesButton(species, index, (key) => {
      gardenState.setSpecies(key);
    });
    speciesButtons.set(species.key, button);
    paletteInner.appendChild(button);
  });

  function renderControls(snapshot) {
    if (wordInput.value !== snapshot.text) {
      wordInput.value = snapshot.text;
    }

    const isCut = snapshot.activeTool === TOOLS.CUT;
    cutButton.classList.toggle("is-active", isCut);
    cutButton.setAttribute("aria-pressed", String(isCut));

    flowersButton.classList.toggle("is-active", !isCut);
    flowersButton.setAttribute("aria-pressed", String(!isCut));

    paletteContainer.classList.toggle("is-open", !isCut);
    paletteContainer.setAttribute("aria-hidden", String(isCut));
    paletteContainer.inert = isCut;
    for (const [key, button] of speciesButtons.entries()) {
      const isSelected = key === snapshot.activeSpecies;
      button.classList.toggle("is-active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    }

    if (undoButton) {
      undoButton.disabled = !snapshot.canUndo;
    }
    clearButton.disabled = !snapshot.canClear;
  }

  function handleClearField() {
    const didClear = gardenState.clearField();
    if (!didClear) {
      return;
    }
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }
    showTemporaryHint("Field cleared.");
  }

  function handleRainToggle() {
    const started = meadowScene.toggleRainShower();
    showTemporaryHint(started ? "Sun-shower falling — grass regrowing." : DEFAULT_HINT);
  }

  async function handleSoundToggle() {
    if (!soundscape) {
      return;
    }
    const active = await soundscape.toggle();
    showTemporaryHint(active ? "Garden sound on." : "Sound muted.");
  }

  function handleSavePicture() {
    const dataUrl = meadowScene.capturePicture();
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "garden-letter.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showTemporaryHint("Picture saved.");
  }

  async function handleShareLink() {
    const snapshot = gardenState.getSnapshot();
    const hash = encodeGardenToHash(snapshot);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);

    try {
      const copied = await copyTextToClipboard(shareUrl);
      showTemporaryHint(
        copied ? "Link copied — ready to send." : "Link updated in address bar."
      );
    } catch (error) {
      console.warn("Could not write share link to clipboard:", error?.message || error);
      showTemporaryHint("Link updated in address bar.");
    }
  }

  function handleKeyDown(event) {
    const isUndoShortcut =
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "z" &&
      !event.shiftKey;

    if (!isUndoShortcut) {
      return;
    }
    if (document.activeElement === wordInput) {
      return;
    }

    event.preventDefault();
    gardenState.undoLastStroke();
  }

  wordInput.addEventListener("input", (event) => {
    gardenState.setText(event.target.value);
  });

  cutButton.addEventListener("click", () => {
    gardenState.setTool(TOOLS.CUT);
  });

  flowersButton.addEventListener("click", () => {
    gardenState.setTool(TOOLS.FLOWERS);
  });

  if (undoButton) {
    undoButton.addEventListener("click", () => {
      gardenState.undoLastStroke();
    });
  }

  clearButton.addEventListener("click", handleClearField);
  if (rainButton) {
    rainButton.addEventListener("click", handleRainToggle);
  }
  if (soundButton) {
    soundButton.addEventListener("click", handleSoundToggle);
  }
  saveButton.addEventListener("click", handleSavePicture);
  shareButton.addEventListener("click", handleShareLink);
  window.addEventListener("keydown", handleKeyDown);

  const unsubscribeRain = meadowScene.subscribeRainState
    ? meadowScene.subscribeRainState((isRaining) => {
        if (!rainButton) {
          return;
        }
        rainButton.classList.toggle("is-active", isRaining);
        rainButton.setAttribute("aria-pressed", String(isRaining));
      })
    : () => {};

  const unsubscribeSound = soundscape
    ? soundscape.subscribe((isSoundOn) => {
        if (!soundButton) {
          return;
        }
        soundButton.classList.toggle("is-active", isSoundOn);
        soundButton.setAttribute("aria-pressed", String(isSoundOn));
      })
    : () => {};

  const unsubscribe = gardenState.subscribe((snapshot) => {
    renderControls(snapshot);
  });
  renderControls(gardenState.getSnapshot());

  return {
    destroy() {
      unsubscribe();
      unsubscribeRain();
      unsubscribeSound();
      window.removeEventListener("keydown", handleKeyDown);
      if (hintTimer) {
        window.clearTimeout(hintTimer);
      }
    },
  };
}
