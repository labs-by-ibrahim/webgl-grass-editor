import { TOOLS } from "@/js/config/garden-config.js";
import { createGiftRevealPlayer } from "@/js/meadow/gift-reveal.js";

const SAVE_FLASH_DURATION_MS = 1900;

function prefersReducedMotion() {
  return Boolean(
    typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function createGiftControls({
  gardenState,
  meadowScene,
  onExitGiftMode = null,
}) {
  const editorSection = document.getElementById("editor-controls");
  const giftSection = document.getElementById("gift-controls");
  const makeOwnButton = document.getElementById("gift-make-own");
  const replayButton = document.getElementById("gift-replay");
  const saveButton = document.getElementById("gift-save");
  const wordInput = document.getElementById("garden-word-input");

  let activePlayer = null;
  let activePayload = null;
  let saveFlashTimer = null;
  const defaultSaveLabel = saveButton ? saveButton.textContent : "Save picture";

  function clearSaveFlash() {
    if (saveFlashTimer !== null) {
      window.clearTimeout(saveFlashTimer);
      saveFlashTimer = null;
    }
    if (saveButton) {
      saveButton.textContent = defaultSaveLabel;
      saveButton.classList.remove("is-confirmed");
    }
  }

  function hideGiftActions() {
    if (!giftSection) {
      return;
    }
    giftSection.classList.remove("is-visible");
    giftSection.inert = true;
  }

  function showGiftActions() {
    if (!giftSection) {
      return;
    }
    giftSection.hidden = false;
    giftSection.inert = false;
    window.requestAnimationFrame(() => {
      giftSection.classList.add("is-visible");
    });
  }

  function prepareInitialGiftUi() {
    if (editorSection) {
      editorSection.hidden = true;
      editorSection.inert = true;
    }
    if (giftSection) {
      giftSection.hidden = false;
      hideGiftActions();
    }
    meadowScene.setReadOnly(true);
  }

  function enterGiftMode(payload) {
    if (!payload) {
      return;
    }
    if (activePlayer) {
      activePlayer.cancel();
      activePlayer = null;
    }

    activePayload = payload;
    prepareInitialGiftUi();

    activePlayer = createGiftRevealPlayer({
      payload,
      gardenState,
      meadowScene,
      instant: prefersReducedMotion(),
      onComplete: () => {
        showGiftActions();
      },
    });
    activePlayer.start();
  }

  function exitToEditor() {
    if (activePlayer) {
      activePlayer.cancel();
      activePlayer = null;
    }
    activePayload = null;
    clearSaveFlash();

    if (giftSection) {
      hideGiftActions();
      giftSection.hidden = true;
    }
    if (editorSection) {
      editorSection.hidden = false;
      editorSection.inert = false;
    }

    meadowScene.setReadOnly(false);
    gardenState.clearField();
    gardenState.setTool(TOOLS.CUT);

    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }

    onExitGiftMode?.();

    if (wordInput) {
      wordInput.focus({ preventScroll: true });
    }
  }

  function handleReplay() {
    if (!activePayload) {
      return;
    }
    enterGiftMode(activePayload);
  }

  function handleSavePicture() {
    const dataUrl = meadowScene.capturePicture();
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "garden-letter.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (!saveButton) {
      return;
    }
    clearSaveFlash();
    saveButton.textContent = "Saved!";
    saveButton.classList.add("is-confirmed");
    saveFlashTimer = window.setTimeout(() => {
      clearSaveFlash();
    }, SAVE_FLASH_DURATION_MS);
  }

  if (makeOwnButton) {
    makeOwnButton.addEventListener("click", exitToEditor);
  }
  if (replayButton) {
    replayButton.addEventListener("click", handleReplay);
  }
  if (saveButton) {
    saveButton.addEventListener("click", handleSavePicture);
  }

  return {
    prepareInitialGiftUi,
    enterGiftMode,
    exitToEditor,
    destroy() {
      if (activePlayer) {
        activePlayer.cancel();
        activePlayer = null;
      }
      clearSaveFlash();
    },
  };
}
