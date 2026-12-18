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

import {getSwgTransactionId, getUuid, hash} from './string';

const allowedChars = '0123456789ABCDEF-'.split('');
const allowChar19 = '89AB'.split('');
/**
 * Returns true if the UUID has a valid format.
 * @param {string} uuid
 */
function isValidUuid(uuid) {
  expect(uuid).not.toBeUndefined();
  expect(uuid.length).toBe(36);
  for (let i = 0; i < uuid.length; i++) {
    expect(allowedChars).toContain(uuid[i]);
  }
  expect(uuid[14]).toBe('4');
  expect(allowChar19).toContain(uuid[19]);

  const uuidArray = uuid.split('-');
  expect(uuidArray.length).toBe(5);
  expect(uuidArray[0].length).toBe(8);
  expect(uuidArray[1].length).toBe(4);
  expect(uuidArray[2].length).toBe(4);
  expect(uuidArray[3].length).toBe(4);
  expect(uuidArray[4].length).toBe(12);
  //98C2426F-4138-4F14-9694-7E86FD958EBF
}

describe('uuid', () => {
  it('should generate a set of valid unique RFC 4122 V4 uuids', () => {
    // Flakiness warning: could randomly generate the same one every now and
    // then.
    const uuids = {};
    for (let i = 0; i < 100; i++) {
      const uuid = getUuid();
      isValidUuid(uuid);
      expect(uuids[uuid]).toBeUndefined();
      uuids[uuid] = 1;
    }
  });
});

describe('swgTransactionId', () => {
  it('should generate a valid SwG transaction ID on the form uuid.swg', () => {
    // Flakiness warning: could randomly generate the same one every now and
    // then.
    const swgTransactionIds = {};
    for (let i = 0; i < 100; i++) {
      const swgTransactionId = getSwgTransactionId();
      const deconstructedId = swgTransactionId.split('.');
      expect(deconstructedId.length).toBe(2);
      isValidUuid(deconstructedId[0]);
      expect(deconstructedId[1]).toBe('swg');
      expect(swgTransactionIds[swgTransactionId]).toBeUndefined();
      swgTransactionIds[swgTransactionId] = 1;
    }
  });
});

describes.realWin('hash', () => {
  it("should use a stable hashing algorithm so metering doesn't break", async () => {
    const expectedValue =
      '8b16b8443e811a5238616fa150eeae441444d5a7ffd7ff59d2f5ebcc455af1c545b3e96af77e12298d756848ac3d105360492db81e2723512bb7d2c6b0b7aedd';
    expect(await hash('string1')).toBe(expectedValue);
  });

  it('should create standard length hashes', async () => {
    expect(await hash('a').length).toBe(
      await hash('aMuchLongerStringToEncode').length
    );
  });

  it('should create hexadecimal hashes', async () => {
    const hasOnlyHexChars = RegExp(/[0-9a-f]+/, 'g');
    expect(hasOnlyHexChars.test(await hash('string1'))).toBe(true);
  });

  it('should create duplicatable hashes', async () => {
    const STRING = 'string1';
    expect(await hash(STRING)).toBe(await hash(STRING));
  });

  it('should create unique hashes', async () => {
    const hash1 = await hash('string1');
    const hash2 = await hash('string2');
    expect(hash1).not.toBe(hash2);
  });

  it('should throw if subtle crypto API is missing', async () => {
    // Spy on console.warn method.
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});

    // Temporarily remove the crypto APIs.
    const crypto = self.crypto;
    delete self.crypto;

    // Verify behavior.
    const message = 'Swgjs only works on secure (HTTPS or localhost) pages.';
    await expect(hash('string1')).rejects.toThrow(message);
    expect(self.console.warn).toHaveBeenCalledWith(message);

    // Restore the crypto APIs.
    self.crypto = crypto;

    // Restore console.warn method.
  });
});
