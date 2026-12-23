import { FLOWER_SPECIES, TOOLS } from "@/js/config/garden-config.js";
import { LIGHT_MOODS } from "@/js/config/light-moods.js";
import { encodeGardenToHash } from "@/js/state/share-codec.js";

const DEFAULT_HINT = "Type or draw, then send the link.";
const DRAWER_FLOWERS = "flowers";
const DRAWER_ATMOSPHERE = "atmosphere";
const DRAWER_ACTIONS = "actions";

function createDrawerOptionButton({ label, index, datasetKey, datasetValue, onSelect }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-btn toolbar__drawer-btn";
  button.dataset[datasetKey] = datasetValue;
  button.style.setProperty("--item-index", String(index));
  button.setAttribute("aria-pressed", "false");
  button.textContent = label;
  button.addEventListener("click", () => onSelect(datasetValue));
  return button;
}

function createInkIndicator(container) {
  if (!container) {
    return { moveTo() {}, sync() {} };
  }

  container.classList.add("has-ink-indicator");
  const bar = document.createElement("span");
  bar.className = "ink-indicator";
  bar.setAttribute("aria-hidden", "true");
  container.appendChild(bar);

  let currentTarget = null;

  function applyBounds(target) {
    if (!target || target.offsetWidth === 0) {
      return;
    }
    bar.style.setProperty("--ink-x", `${target.offsetLeft}px`);
    bar.style.setProperty("--ink-w", `${target.offsetWidth}px`);
    bar.classList.add("is-ready");
  }

  function moveTo(target) {
    currentTarget = target;
    applyBounds(target);
  }

  function sync() {
    if (currentTarget) {
      applyBounds(currentTarget);
    }
  }

  return { moveTo, sync };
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
  const editorSection = document.getElementById("editor-controls");
  const wordInput = document.getElementById("garden-word-input");
  const modesContainer = document.querySelector(".toolbar__modes");
  const cutButton = document.getElementById("tool-cut");
  const flowersButton = document.getElementById("tool-flowers");
  const atmosphereButton = document.getElementById("tool-atmosphere");
  const actionsButton = document.getElementById("tool-actions");

  const paletteDrawer = document.getElementById("flower-palette");
  const paletteInner =
    paletteDrawer.querySelector(".toolbar__palette-inner") || paletteDrawer;

  const atmosphereDrawer = document.getElementById("atmosphere-drawer");
  const atmosphereInner = atmosphereDrawer
    ? atmosphereDrawer.querySelector(".toolbar__atmosphere-inner") || atmosphereDrawer
    : null;

  const actionsDrawer = document.getElementById("actions-drawer");
  const actionsInner = actionsDrawer
    ? actionsDrawer.querySelector(".toolbar__actions-inner") || actionsDrawer
    : null;

  const undoButton = document.getElementById("action-undo");
  const clearButton = document.getElementById("action-clear");
  const rainButton = document.getElementById("action-rain");
  const soundButton = document.getElementById("action-sound");
  const saveButton = document.getElementById("action-save");
  const shareButton = document.getElementById("action-share");
  const hintLabel = document.getElementById("editor-hint");

  const buttonTimers = new Map();
  let hintTimer = null;
  let openDrawer = null;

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

  function flashButtonLabel(button, tempLabel, durationMs = 1900) {
    if (!button) {
      return;
    }
    const existing = buttonTimers.get(button);
    const defaultLabel = existing ? existing.defaultLabel : button.textContent;
    if (existing) {
      window.clearTimeout(existing.timerId);
    }

    button.textContent = tempLabel;
    button.classList.add("is-confirmed");

    const timerId = window.setTimeout(() => {
      button.textContent = defaultLabel;
      button.classList.remove("is-confirmed");
      buttonTimers.delete(button);
    }, durationMs);

    buttonTimers.set(button, { timerId, defaultLabel });
  }

  const speciesButtons = new Map();
  paletteInner.replaceChildren();
  FLOWER_SPECIES.forEach((species, index) => {
    const button = createDrawerOptionButton({
      label: species.label,
      index,
      datasetKey: "species",
      datasetValue: species.key,
      onSelect: (key) => gardenState.setSpecies(key),
    });
    speciesButtons.set(species.key, button);
    paletteInner.appendChild(button);
  });

  const moodButtons = new Map();
  if (atmosphereInner) {
    atmosphereInner.replaceChildren();
    LIGHT_MOODS.forEach((mood, index) => {
      const button = createDrawerOptionButton({
        label: mood.label,
        index,
        datasetKey: "mood",
        datasetValue: mood.key,
        onSelect: (key) => gardenState.setLightMood(key),
      });
      moodButtons.set(mood.key, button);
      atmosphereInner.appendChild(button);
    });
  }

  if (actionsInner) {
    const actionItems = actionsInner.querySelectorAll(".toolbar__drawer-btn");
    actionItems.forEach((button, index) => {
      button.style.setProperty("--item-index", String(index));
    });
  }

  const modesInk = createInkIndicator(modesContainer);
  const speciesInk = createInkIndicator(paletteInner);
  const moodInk = createInkIndicator(atmosphereInner);

  function setDrawerOpen(drawerEl, isOpen) {
    if (!drawerEl) {
      return;
    }
    drawerEl.classList.toggle("is-open", isOpen);
    drawerEl.setAttribute("aria-hidden", String(!isOpen));
    drawerEl.inert = !isOpen;
  }

  function syncAllIndicators() {
    modesInk.sync();
    speciesInk.sync();
    moodInk.sync();
  }

  function renderControls(snapshot) {
    if (wordInput.value !== snapshot.text) {
      wordInput.value = snapshot.text;
    }

    const isCut = snapshot.activeTool === TOOLS.CUT;
    const isFlowersOpen = openDrawer === DRAWER_FLOWERS;
    const isAtmosphereOpen = openDrawer === DRAWER_ATMOSPHERE;
    const isActionsOpen = openDrawer === DRAWER_ACTIONS;
    const isPanelDrawerOpen = isAtmosphereOpen || isActionsOpen;

    cutButton.classList.toggle("is-active", isCut && !isPanelDrawerOpen);
    cutButton.setAttribute("aria-pressed", String(isCut));

    flowersButton.classList.toggle("is-active", !isCut && !isPanelDrawerOpen);
    flowersButton.setAttribute("aria-pressed", String(!isCut));

    if (atmosphereButton) {
      atmosphereButton.classList.toggle("is-active", isAtmosphereOpen);
      atmosphereButton.setAttribute("aria-expanded", String(isAtmosphereOpen));
    }

    if (actionsButton) {
      actionsButton.classList.toggle("is-active", isActionsOpen);
      actionsButton.setAttribute("aria-expanded", String(isActionsOpen));
    }

    setDrawerOpen(paletteDrawer, isFlowersOpen);
    setDrawerOpen(atmosphereDrawer, isAtmosphereOpen);
    setDrawerOpen(actionsDrawer, isActionsOpen);

    let activeSpeciesBtn = null;
    for (const [key, button] of speciesButtons.entries()) {
      const isSelected = key === snapshot.activeSpecies;
      button.classList.toggle("is-active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
      if (isSelected) {
        activeSpeciesBtn = button;
      }
    }

    let activeMoodBtn = null;
    for (const [key, button] of moodButtons.entries()) {
      const isSelected = key === snapshot.lightMood;
      button.classList.toggle("is-active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
      if (isSelected) {
        activeMoodBtn = button;
      }
    }

    const activeModeBtn = isActionsOpen
      ? actionsButton
      : isAtmosphereOpen
        ? atmosphereButton
        : isCut
          ? cutButton
          : flowersButton;

    modesInk.moveTo(activeModeBtn);
    if (activeSpeciesBtn) {
      speciesInk.moveTo(activeSpeciesBtn);
    }
    if (activeMoodBtn) {
      moodInk.moveTo(activeMoodBtn);
    }

    // Re-measure drawer ink bar after grid expansion begins on the next frame.
    window.requestAnimationFrame(syncAllIndicators);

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
    flashButtonLabel(saveButton, "Saved!");
    showTemporaryHint("Picture saved.");
  }

  async function handleShareLink() {
    const snapshot = gardenState.getSnapshot();
    const hash = encodeGardenToHash(snapshot);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);

    try {
      const copied = await copyTextToClipboard(shareUrl);
      flashButtonLabel(shareButton, copied ? "Link copied!" : "Link ready!");
      showTemporaryHint(
        copied ? "Link copied — ready to send." : "Link updated in address bar."
      );
    } catch (error) {
      console.warn("Could not write share link to clipboard:", error?.message || error);
      flashButtonLabel(shareButton, "Link ready!");
      showTemporaryHint("Link updated in address bar.");
    }
  }

  function handleKeyDown(event) {
    if (editorSection && editorSection.hidden) {
      return;
    }
    if (event.key === "Escape" && openDrawer) {
      openDrawer = null;
      renderControls(gardenState.getSnapshot());
      return;
    }

    const isUndoShortcut =
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === "z" &&
      !event.shiftKey;

    if (!isUndoShortcut || document.activeElement === wordInput) {
      return;
    }

    event.preventDefault();
    gardenState.undoLastStroke();
  }

  wordInput.addEventListener("input", (event) => {
    gardenState.setText(event.target.value);
  });

  cutButton.addEventListener("click", () => {
    openDrawer = null;
    if (gardenState.getSnapshot().activeTool === TOOLS.CUT) {
      renderControls(gardenState.getSnapshot());
      return;
    }
    gardenState.setTool(TOOLS.CUT);
  });

  flowersButton.addEventListener("click", () => {
    const alreadyFlowers = gardenState.getSnapshot().activeTool === TOOLS.FLOWERS;
    if (alreadyFlowers && openDrawer === DRAWER_FLOWERS) {
      openDrawer = null;
      renderControls(gardenState.getSnapshot());
      return;
    }
    openDrawer = DRAWER_FLOWERS;
    if (alreadyFlowers) {
      renderControls(gardenState.getSnapshot());
      return;
    }
    gardenState.setTool(TOOLS.FLOWERS);
  });

  if (atmosphereButton) {
    atmosphereButton.addEventListener("click", () => {
      openDrawer = openDrawer === DRAWER_ATMOSPHERE ? null : DRAWER_ATMOSPHERE;
      renderControls(gardenState.getSnapshot());
    });
  }

  if (actionsButton) {
    actionsButton.addEventListener("click", () => {
      openDrawer = openDrawer === DRAWER_ACTIONS ? null : DRAWER_ACTIONS;
      renderControls(gardenState.getSnapshot());
    });
  }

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
  window.addEventListener("resize", syncAllIndicators);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncAllIndicators);
  }

  const unsubscribeRain = meadowScene.subscribeRainState
    ? meadowScene.subscribeRainState((isRaining) => {
        if (!rainButton) {
          return;
        }
        rainButton.classList.toggle("is-active", isRaining);
        rainButton.classList.toggle("is-live-rain", isRaining);
        rainButton.setAttribute("aria-pressed", String(isRaining));
      })
    : () => {};

  const unsubscribeSound = soundscape
    ? soundscape.subscribe((isSoundOn) => {
        if (!soundButton) {
          return;
        }
        soundButton.classList.toggle("is-active", isSoundOn);
        soundButton.classList.toggle("is-live-sound", isSoundOn);
        soundButton.setAttribute("aria-pressed", String(isSoundOn));
      })
    : () => {};

  const unsubscribe = gardenState.subscribe((snapshot, reason) => {
    if (reason === "restore" && snapshot.activeTool === TOOLS.FLOWERS) {
      openDrawer = DRAWER_FLOWERS;
    }
    renderControls(snapshot);
  });
  renderControls(gardenState.getSnapshot());

  return {
    syncLayout() {
      openDrawer = null;
      renderControls(gardenState.getSnapshot());
    },
    destroy() {
      unsubscribe();
      unsubscribeRain();
      unsubscribeSound();
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", syncAllIndicators);
      if (hintTimer) {
        window.clearTimeout(hintTimer);
      }
      for (const entry of buttonTimers.values()) {
        window.clearTimeout(entry.timerId);
      }
      buttonTimers.clear();
    },
  };
}
