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

import {ErrorUtils} from '../utils/errors';
import {
  getOnExperiments,
  isExperimentOn,
  setExperiment,
  setExperimentsStringForTesting,
} from './experiments';

describes.realWin('experiments', (env) => {
  let win;
  let sessionStorage;
  let errorCount, throwAsyncStub;
  let randomResults, randomCall;

  beforeEach(() => {
    win = env.win;
    sessionStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
    };
    Object.defineProperty(win, 'sessionStorage', {value: sessionStorage});
    errorCount = 0;
    throwAsyncStub = vi
      .spyOn(ErrorUtils, 'throwAsync')
      .mockImplementation(() => {});
    randomResults = [];
    randomCall = 0;
    vi.spyOn(Math, 'random').mockImplementation(
      () => randomResults[randomCall++]
    );
  });

  afterEach(() => {
    setExperimentsStringForTesting('');
    if (throwAsyncStub.mock.calls.length == 0) {
      expect(errorCount).toBe(0);
    } else {
      expect(errorCount, 'ERROR:' + throwAsyncStub.mock.calls[0][0]).toBe(
        throwAsyncStub.mock.calls.length
      );
    }
  });

  describe('simple on/off', () => {
    afterEach(() => {
      expect(sessionStorage.getItem).not.toHaveBeenCalled();
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should default experiments to "off"', () => {
      setExperimentsStringForTesting('');
      expect(isExperimentOn(win, 'experiment-A')).toBe(false);
      expect(isExperimentOn(win, 'experiment-B')).toBe(false);
      expect(getOnExperiments(win)).toEqual([]);
    });

    it('should parse a single experiment', () => {
      setExperimentsStringForTesting('experiment-A');
      expect(isExperimentOn(win, 'experiment-A')).toBe(true);
      expect(isExperimentOn(win, 'experiment-B')).toBe(false);
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
    });

    it('should parse a set of experiments', () => {
      setExperimentsStringForTesting('experiment-A,experiment-B,');
      expect(isExperimentOn(win, 'experiment-A')).toBe(true);
      expect(isExperimentOn(win, 'experiment-B')).toBe(true);
      expect(getOnExperiments(win)).toEqual(['experiment-A', 'experiment-B']);
    });

    it('should update an experiment', () => {
      setExperimentsStringForTesting('experiment-A,experiment-B,');
      setExperiment(win, 'experiment-C', true);
      setExperiment(win, 'experiment-A', false);
      expect(isExperimentOn(win, 'experiment-A')).toBe(false);
      expect(isExperimentOn(win, 'experiment-B')).toBe(true);
      expect(isExperimentOn(win, 'experiment-C')).toBe(true);
      expect(getOnExperiments(win)).toEqual(['experiment-B', 'experiment-C']);
    });

    it('should parse duplicate experiments', () => {
      setExperimentsStringForTesting('experiment-A,experiment-A,');
      expect(isExperimentOn(win, 'experiment-A')).toBe(true);
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
      setExperiment(win, 'experiment-A', false);
      expect(isExperimentOn(win, 'experiment-A')).toBe(false);
      expect(getOnExperiments(win)).toEqual([]);
    });

    it('should parse a single experiment as "on"', () => {
      setExperimentsStringForTesting('experiment-A:100,experiment-B:0');
      expect(isExperimentOn(win, 'experiment-A')).toBe(true);
      expect(isExperimentOn(win, 'experiment-B')).toBe(false);
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
    });

    it('should parse a single experiment as "off"', () => {
      setExperimentsStringForTesting('experiment-A:0,experiment-B');
      expect(isExperimentOn(win, 'experiment-A')).toBe(false);
      expect(isExperimentOn(win, 'experiment-B')).toBe(true);
      expect(getOnExperiments(win)).toEqual(['experiment-B']);
    });

    it('should set experiments in hash', () => {
      setExperimentsStringForTesting('');
      win = {
        location: {
          hash:
            '#swg.experiments=' +
            encodeURIComponent('experiment-A,experiment-B'),
        },
      };
      expect(getOnExperiments(win)).toEqual(['experiment-A', 'experiment-B']);
    });

    it('should override experiments in hash', () => {
      setExperimentsStringForTesting('experiment-A:100');
      win = {
        location: {
          hash:
            '#swg.experiments=' +
            encodeURIComponent('experiment-A:0,experiment-B'),
        },
      };
      expect(getOnExperiments(win)).toEqual(['experiment-B']);
    });

    it('should tolerate broken hash', () => {
      errorCount = 1;
      setExperimentsStringForTesting('experiment-A');
      win = {location: {}};
      Object.defineProperty(win.location, 'hash', {
        get: () => {
          throw new Error('intentional');
        },
      });
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
    });

    it('should tolerate whitespace', () => {
      setExperimentsStringForTesting(
        ' experiment-A : 100 ,, experiment-B : 0 '
      );
      expect(isExperimentOn(win, 'experiment-A')).toBe(true);
      expect(isExperimentOn(win, 'experiment-B')).toBe(false);
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
    });
  });

  describe('fractional experiments', () => {
    it('should select a non-control experiment', () => {
      setExperimentsStringForTesting('experiment-A:1');
      randomResults = [0.01];
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:1',
        'e'
      );
    });

    it('should unselect a non-control experiment', () => {
      setExperimentsStringForTesting('experiment-A:1');
      randomResults = [0.011];
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should select an experiment', () => {
      setExperimentsStringForTesting('experiment-A:1c');
      randomResults = [0.02, 0.5];
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:1c',
        'e'
      );
    });

    it('should unselect a control', () => {
      setExperimentsStringForTesting('experiment-A:1c');
      randomResults = [0.02, 0.51];
      expect(getOnExperiments(win)).toEqual(['c-experiment-A']);
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:1c',
        'c'
      );
    });

    it('should unselect an experiment', () => {
      setExperimentsStringForTesting('experiment-A:1c');
      randomResults = [0.021];
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should NOT select an experiment w/o storage', () => {
      setExperimentsStringForTesting('experiment-A:1');
      Object.defineProperty(win, 'sessionStorage', {value: null});
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should tolerate storage failure on read', () => {
      setExperimentsStringForTesting('experiment-A:1');
      errorCount = 1;
      sessionStorage.getItem.mockImplementation(() => {
        throw new Error('intentional');
      });
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should tolerate storage failure on write', () => {
      setExperimentsStringForTesting('experiment-A:1');
      randomResults = [0.01];
      errorCount = 1;
      sessionStorage.setItem.mockImplementation(() => {
        throw new Error('intentional');
      });
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
    });

    it('should disable control when fraction is too high', () => {
      setExperimentsStringForTesting('experiment-A:40c');
      randomResults = [0.02];
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
      expect(sessionStorage.setItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.setItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:40',
        'e'
      );
    });

    it('should select a persisted experiment', () => {
      setExperimentsStringForTesting('experiment-A:1');
      sessionStorage.getItem.mockReturnValue('e');
      expect(getOnExperiments(win)).toEqual(['experiment-A']);
      expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:1'
      );
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should select a persisted control', () => {
      setExperimentsStringForTesting('experiment-A:1');
      sessionStorage.getItem.mockReturnValue('c');
      expect(getOnExperiments(win)).toEqual(['c-experiment-A']);
      expect(sessionStorage.getItem).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem).toHaveBeenCalledWith(
        'subscribe.google.com:e:experiment-A:1'
      );
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });

    it('should tolerate an invalid fraction', () => {
      errorCount = 1;
      setExperimentsStringForTesting('experiment-A:NaN');
      expect(getOnExperiments(win)).toEqual([]);
      expect(sessionStorage.getItem).not.toHaveBeenCalled();
      expect(sessionStorage.setItem).not.toHaveBeenCalled();
    });
  });
});
