import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeProfiles,
  encryptProfile,
  toToken,
  validPlaintext,
} from "../app/group-profile-codec.ts";

test("one corrupt encrypted record cannot hide valid profiles", async () => {
  const reference = {
    roomId: "abcdefghijklmnop",
    key: toToken(crypto.getRandomValues(new Uint8Array(32))),
  };
  const valid = {
    profileId: "abcdefghijklmn",
    ...await encryptProfile(reference, "abcdefghijklmn", "Lena", [1, 2, 3, 4, 5, 6, 7]),
  };
  const corrupt = {
    ...valid,
    profileId: "nopqrstuvwxyza",
    ciphertext: `${valid.ciphertext[0] === "A" ? "B" : "A"}${valid.ciphertext.slice(1)}`,
  };

  const decoded = await decodeProfiles(reference, [valid, corrupt]);
  assert.deepEqual(decoded.profiles, [{ profileId: valid.profileId, nickname: "Lena", values: [1, 2, 3, 4, 5, 6, 7] }]);
  assert.deepEqual(decoded.invalidProfileIds, [corrupt.profileId]);
});

test("plaintext profiles have a strict shape", () => {
  assert.equal(validPlaintext({ nickname: "Lena", values: [1, 2, 3, 4, 5, 6, 7] }), true);
  assert.equal(validPlaintext({ nickname: " Lena ", values: [1, 2, 3, 4, 5, 6, 7] }), false);
  assert.equal(validPlaintext({ nickname: "Lena", values: [1, 2, 3] }), false);
  assert.equal(validPlaintext({ nickname: "Lena", values: [1, 2, 3, 4, 5, 6, 8] }), false);
  assert.equal(validPlaintext({ nickname: "Lena", values: [1, 2, 3, 4, 5, 6, 6.5] }), false);
});
