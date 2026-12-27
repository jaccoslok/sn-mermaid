let mockButtonListener;

jest.mock('sn-plugin-lib', () => ({
  PluginManager: {
    registerButtonListener: listener => {
      mockButtonListener = listener;
    },
  },
}));

const {initializeButtonEvents, subscribeToButtons} = require('../buttonEvents');

test('delivers a lasso press before mount once and continues delivering live presses', () => {
  initializeButtonEvents();
  mockButtonListener.onButtonPress({id: 200});
  const callback = jest.fn();
  const unsubscribe = subscribeToButtons(callback);
  expect(callback.mock.calls).toEqual([[200]]);
  mockButtonListener.onButtonPress({id: 100});
  expect(callback.mock.calls).toEqual([[200], [100]]);
  unsubscribe();
  mockButtonListener.onButtonPress({id: 200});
  const next = jest.fn();
  const unsubscribeNext = subscribeToButtons(next);
  expect(next.mock.calls).toEqual([[200]]);
  unsubscribeNext();
});
