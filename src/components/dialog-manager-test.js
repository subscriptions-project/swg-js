/**
 * Copyright 2018 The Subscribe with Google Authors. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS-IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {Dialog} from './dialog';
import {DialogManager} from './dialog-manager';
import {GlobalDoc} from '../model/doc';

describes.realWin('DialogManager', (env) => {
  let win;
  let dialogManager;
  let dialogIfc;
  let currentView;
  let initView;
  let graypaneStubs;
  let clientConfigManager;

  beforeEach(() => {
    vi.useFakeTimers();
    win = env.win;
    clientConfigManager = {getLanguage: () => 'en'};
    dialogManager = new DialogManager(new GlobalDoc(win), clientConfigManager);
    currentView = null;
    initView = {
      whenComplete: () => Promise.resolve(true),
    };
    dialogIfc = {
      open: vi.spyOn(Dialog.prototype, 'open').mockImplementation(function () {
        return Promise.resolve(this);
      }),
      close: vi.spyOn(Dialog.prototype, 'close').mockImplementation(() => {}),
      openView: vi
        .spyOn(Dialog.prototype, 'openView')
        .mockImplementation((view) => {
          currentView = view;
          return Promise.resolve();
        }),
      getCurrentView: vi
        .spyOn(Dialog.prototype, 'getCurrentView')
        .mockImplementation(() => currentView),
    };
    let graypaneAttached;
    const graypane = dialogManager.popupGraypane_;
    graypaneStubs = {
      isAttached: vi
        .spyOn(graypane, 'isAttached')
        .mockImplementation(() => graypaneAttached),
      attach: vi.spyOn(graypane, 'attach').mockImplementation(() => {
        graypaneAttached = true;
      }),
      destroy: vi.spyOn(graypane, 'destroy').mockImplementation(() => {
        graypaneAttached = false;
      }),
      show: vi.spyOn(graypane, 'show').mockImplementation(() => {}),
      hide: vi.spyOn(graypane, 'hide').mockImplementation(() => {}),
    };
  });

  it('should open dialog for the first time', async () => {
    expect(dialogManager.dialog_).toBeNull();
    const dialog = await dialogManager.openDialog();
    expect(dialog).toBeTruthy();
    expect(dialogManager.dialog_).toBe(dialog);
    expect(dialogIfc.open).toHaveBeenCalledTimes(1);
  });

  it('should open dialog as hidden', async () => {
    expect(dialogManager.dialog_).toBeNull();
    const dialog = await dialogManager.openDialog(/* hidden */ true);
    expect(dialog).toBeTruthy();
    expect(dialogManager.dialog_).toBe(dialog);
    expect(dialogIfc.open).toHaveBeenCalledWith(true);
  });

  it('opens dialog with configuration options on openDialog()', async () => {
    expect(dialogManager.dialog_).toBeNull();
    const dialog = await dialogManager.openDialog(/* hidden */ false, {
      desktopConfig: {isCenterPositioned: true},
    });
    expect(dialog).toBeTruthy();
    expect(dialog.isPositionCenterOnDesktop()).toBe(true);
    expect(dialogManager.dialog_).toBe(dialog);
  });

  it('should pass experiment as false to Dialog', async () => {
    await dialogManager.openDialog();

    const experimentValue =
      dialogManager.dialog_.enableBackgroundClickExperiment_;
    expect(experimentValue).toBe(false);
  });

  it('should pass experiment as true to Dialog', async () => {
    // Open dialog twice.
    dialogManager = new DialogManager(new GlobalDoc(win), clientConfigManager);
    dialogManager.setEnableBackgroundClickExperiment(true);

    await dialogManager.openDialog();

    const experimentValue =
      dialogManager.dialog_.enableBackgroundClickExperiment_;
    expect(experimentValue).toBe(true);
  });

  it('should re-open the same dialog', async () => {
    // Open dialog twice.
    const dialog1 = await dialogManager.openDialog();
    const dialog2 = await dialogManager.openDialog();
    expect(dialog2).toBe(dialog1);
    // `Dialog.open` is only called once.
    expect(dialogIfc.open).toHaveBeenCalledTimes(1);
  });

  it('should open view', async () => {
    await dialogManager.openView(initView);
    expect(dialogIfc.open).toHaveBeenCalledTimes(1);
    expect(dialogIfc.openView).toHaveBeenCalledTimes(1);
    expect(dialogIfc.openView).toHaveBeenCalledWith(initView);
  });

  it('should open view as hidden', async () => {
    await dialogManager.openView(initView, false);
    expect(dialogIfc.open).toHaveBeenCalledWith(false);
    expect(dialogIfc.openView).toHaveBeenCalledTimes(1);
    expect(dialogIfc.openView).toHaveBeenCalledWith(initView);
  });

  it('opens dialog with configuration options on openView()', async () => {
    await dialogManager.openView(initView, false, {
      maxAllowedHeightRatio: 1,
      desktopConfig: {isCenterPositioned: true},
    });
    const dialog = dialogManager.getDialog();
    expect(dialog).toBeTruthy();
    expect(dialog.getMaxAllowedHeightRatio()).toBe(1);
    expect(dialog.isPositionCenterOnDesktop()).toBe(true);
  });

  it('should complete view and close dialog', async () => {
    await dialogManager.openView(initView);
    expect(currentView).toBe(initView);

    dialogManager.completeView(initView);
    expect(dialogIfc.close).not.toHaveBeenCalled();
    expect(dialogManager.dialog_).toBeTruthy();

    vi.advanceTimersByTime(10);
    expect(dialogIfc.close).not.toHaveBeenCalled();
    expect(dialogManager.dialog_).toBeTruthy();

    vi.advanceTimersByTime(100);
    expect(dialogIfc.close).toHaveBeenCalledTimes(1);
    expect(dialogManager.dialog_).toBeFalsy();
  });

  it('should complete all and close dialog', async () => {
    await dialogManager.openView(initView);
    dialogManager.completeAll();
    expect(dialogIfc.close).toHaveBeenCalledTimes(1);
    expect(dialogManager.dialog_).toBeFalsy();
    expect(graypaneStubs.destroy).not.toHaveBeenCalled();
  });

  it('should catch view error', async () => {
    const view = {
      whenComplete: () =>
        Promise.reject(new DOMException('cancel', 'AbortError')),
    };
    await expect(dialogManager.handleCancellations(view)).rejects.toThrow(
      'cancel'
    );
  });

  it('should complete view and continue dialog', async () => {
    const view2 = Object.assign({}, initView);
    await dialogManager.openView(initView);
    expect(currentView).toBe(initView);

    dialogManager.completeView(initView);
    vi.advanceTimersByTime(10);
    expect(dialogIfc.close).not.toHaveBeenCalled();
    expect(dialogManager.dialog_).toBeTruthy();

    const oldDialog = dialogManager.dialog_;
    // New open view.
    await dialogManager.openView(view2);
    vi.advanceTimersByTime(100);
    expect(dialogIfc.close).not.toHaveBeenCalled();
    expect(dialogManager.dialog_).toBe(oldDialog);
    expect(dialogIfc.open).toHaveBeenCalledTimes(1);
  });

  it('should ignore close for the different view', async () => {
    const view2 = Object.assign({}, initView);
    await dialogManager.openView(initView);
    expect(currentView).toBe(initView);

    dialogManager.completeView(view2);
    vi.advanceTimersByTime(110);
    expect(dialogIfc.close).not.toHaveBeenCalled();
    expect(dialogManager.dialog_).toBeTruthy();
  });

  it('should complete view and reopen dialog', async () => {
    const view2 = Object.assign({}, initView);
    await dialogManager.openView(initView);
    expect(currentView).toBe(initView);

    dialogManager.completeView(initView);
    const oldDialog = dialogManager.dialog_;
    vi.advanceTimersByTime(110);
    expect(dialogIfc.close).toHaveBeenCalledTimes(1);
    expect(dialogManager.dialog_).toBeFalsy();

    // New open view.
    await dialogManager.openView(view2);
    vi.advanceTimersByTime(100);
    expect(dialogManager.dialog_).toBeTruthy();
    expect(dialogManager.dialog_).not.toBe(oldDialog);
    expect(dialogIfc.open).toHaveBeenCalledTimes(2);
  });

  it('should open graypane w/o popup window', () => {
    dialogManager.popupOpened();
    expect(graypaneStubs.isAttached()).toBe(true);
    expect(graypaneStubs.show).toHaveBeenCalledTimes(1);

    // Clicking graypane when popupWin_ is null should be a no-op.
    dialogManager.popupGraypane_.getElement().click();

    // Opening a second time while already attached should not re-attach.
    dialogManager.popupOpened();
    expect(graypaneStubs.attach).toHaveBeenCalledTimes(1);
    expect(graypaneStubs.show).toHaveBeenCalledTimes(2);
  });

  it('should open graypane w/popup window and handle click', () => {
    const popup = {
      focus: vi.fn(),
    };
    dialogManager.popupOpened(popup);
    expect(graypaneStubs.isAttached()).toBe(true);
    expect(graypaneStubs.show).toHaveBeenCalledTimes(1);

    dialogManager.popupGraypane_.getElement().click();
    expect(popup.focus).toHaveBeenCalledTimes(1);
  });

  it('should close graypane', () => {
    dialogManager.popupOpened();
    expect(graypaneStubs.isAttached()).toBe(true);

    dialogManager.popupClosed();
    expect(graypaneStubs.hide).toHaveBeenCalledTimes(1);
  });

  it('should complete all and close graypane when attached', () => {
    dialogManager.popupOpened();
    dialogManager.completeAll();
    expect(graypaneStubs.destroy).toHaveBeenCalledTimes(1);
  });
});
