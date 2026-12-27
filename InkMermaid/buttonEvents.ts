import {PluginManager} from 'sn-plugin-lib';

let pendingButton: number | null = null;
let listener: ((id: number) => void) | null = null;

export function initializeButtonEvents(): void {
  PluginManager.registerButtonListener({
    onButtonPress(event) {
      if (listener) {
        listener(event.id);
      } else {
        pendingButton = event.id;
      }
    },
  });
}

export function subscribeToButtons(callback: (id: number) => void): () => void {
  listener = callback;
  if (pendingButton !== null) {
    const id = pendingButton;
    pendingButton = null;
    callback(id);
  }
  return () => {
    if (listener === callback) {
      listener = null;
    }
  };
}
