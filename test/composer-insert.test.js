import assert from "node:assert/strict";
import test from "node:test";

import { createApi } from "../index.js";

// /stt-record must land the normalized transcript in the prompt composer
// (duck-typed focused OpenTUI renderable), not in the review dialog. The dialog
// stays as a fallback when the composer is unreachable.
function fakeContext({
  mode = "base",
  focused = null,
  route = { type: "session", sessionID: "s1" },
  dialogResult,
} = {}) {
  const state = {
    inserted: [],
    prompts: [],
    dialogs: [],
    toasts: [],
  };
  const context = {
    client: {
      session: {
        async prompt(input) {
          state.prompts.push(input);
        },
      },
    },
    ui: {
      router: { current: () => route },
      toast: {
        show(options) {
          state.toasts.push(options);
        },
      },
      dialog: {
        async prompt(options) {
          state.dialogs.push(options);
          return dialogResult;
        },
      },
    },
    keymap: { mode: { current: () => mode } },
    renderer: { currentFocusedRenderable: focused },
  };
  return { context, state };
}

function fakeTextarea(state) {
  return {
    focused: true,
    isDestroyed: false,
    plainText: "",
    insertText(text) {
      state.inserted.push(text);
    },
  };
}

test("record inserts the transcript into the composer instead of opening a dialog", async () => {
  const { context, state } = fakeContext();
  const textarea = fakeTextarea(state);
  context.renderer.currentFocusedRenderable = textarea;
  const api = createApi(context, null);

  await api.session.deliverTranscription("Hallo Welt", false);

  assert.deepEqual(state.inserted, ["Hallo Welt"]);
  assert.deepEqual(state.dialogs, []);
  assert.deepEqual(state.prompts, []);
  assert.equal(state.toasts.length, 1);
  assert.match(state.toasts[0].message, /inserted/i);
});

test("record falls back to the review dialog outside base mode", async () => {
  const { context, state } = fakeContext({ mode: "shell", dialogResult: "editiert" });
  context.renderer.currentFocusedRenderable = fakeTextarea(state);
  const api = createApi(context, null);

  await api.session.deliverTranscription("Rohtext", false);

  assert.deepEqual(state.inserted, []);
  assert.equal(state.dialogs.length, 1);
  assert.equal(state.dialogs[0].value, "Rohtext");
  // The edited dialog text is what gets sent.
  assert.deepEqual(state.prompts, [{ sessionID: "s1", text: "editiert" }]);
});

test("record falls back to the review dialog when no renderable is focused", async () => {
  const { context, state } = fakeContext({ dialogResult: undefined });
  const api = createApi(context, null);

  await api.session.deliverTranscription("Rohtext", false);

  assert.equal(state.dialogs.length, 1);
  assert.deepEqual(state.prompts, []);
});

test("submit sends directly without touching the composer or a dialog", async () => {
  const { context, state } = fakeContext();
  context.renderer.currentFocusedRenderable = fakeTextarea(state);
  const api = createApi(context, null);

  await api.session.deliverTranscription("Direkt senden", true);

  assert.deepEqual(state.inserted, []);
  assert.deepEqual(state.dialogs, []);
  assert.deepEqual(state.prompts, [{ sessionID: "s1", text: "Direkt senden" }]);
});

test("record outside a session warns and does nothing", async () => {
  const { context, state } = fakeContext({ route: { type: "home" } });
  const api = createApi(context, null);

  await api.session.deliverTranscription("Hallo", false);

  assert.deepEqual(state.inserted, []);
  assert.deepEqual(state.prompts, []);
  assert.equal(state.toasts.length, 1);
  assert.match(state.toasts[0].message, /open a session/i);
});
