/**
 * Copyright 2024 The Subscribe with Google Authors. All Rights Reserved.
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

import {AvailableIntervention} from './available-intervention';
import {InterventionType} from './intervention-type';
import {MockDeps} from '../../test/mock-deps';
import {vi} from 'vitest';

const audienceActionFlow = vi.hoisted(() => ({}));
vi.mock('../runtime/audience-action-flow', async (importOriginal) => {
  const {createStubbableModule} = await import('../../test/stubbable-module');
  return createStubbableModule(await importOriginal(), audienceActionFlow);
});

describes.realWin('AvailableIntervention', (env) => {
  let deps;

  beforeEach(() => {
    deps = new MockDeps()
  });

  it('calls audience action flow', async () => {
    const resultHandler = () => {};
    const alternateActionHandler = () => {};
    const signInHandler = () => {};
    const startStub = sandbox.stub();
    const actionFlowStub = sandbox
      .stub(audienceActionFlow, 'AudienceActionIframeFlow')
      .returns({start: startStub});

    const availableIntervention = new AvailableIntervention({
        type: InterventionType.TYPE_NEWSLETTER_SIGNUP,
        configurationId: 'TEST_CONFIGURATION_ID',
        preference: 'TEST_PREFERENCE'
      },
      deps
    );

    await availableIntervention.show({
      isClosable: true,
      suppressToast: true,
      onResult: resultHandler,
      onAlternateAction: alternateActionHandler,
      onSignIn: signInHandler,
    });

    expect(actionFlowStub).to.have.been.calledWith(deps, {
      isClosable: true,
      action: InterventionType.TYPE_NEWSLETTER_SIGNUP,
      configurationId: 'TEST_CONFIGURATION_ID',
      onResult: resultHandler,
      calledManually: true,
      suppressToast: true,
      onAlternateAction: alternateActionHandler,
      onSignIn: signInHandler,
      preference: 'TEST_PREFERENCE',
    });
    expect(startStub).to.have.been.calledOnce;
  });

  it('throws for unsupported action', async () => {
    const availableIntervention = new AvailableIntervention({
        type: 'UNSUPPORTED_ACTION',
        configurationId: 'TEST_CONFIGURATION_ID',
      },
      deps
    );

    expect(availableIntervention.show({}))
      .to.eventually.be.rejectedWith("Can't show UNSUPPORTED_ACTION");
  });
});
