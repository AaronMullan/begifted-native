import { AuthApiError, AuthWeakPasswordError } from "@supabase/supabase-js";
import { isLeakedPasswordError, passwordSaveError } from "../password-errors";
import { StateCopy } from "../state-copy";

const SAVE_FAILED = StateCopy.saveFailed("your new password");

describe("passwordSaveError", () => {
  it("says why a leaked password was refused", () => {
    expect(
      passwordSaveError(new AuthWeakPasswordError("weak", 422, ["pwned"]))
    ).toBe(StateCopy.passwordLeaked);
  });

  it("does not call a password leaked when it is weak for another reason", () => {
    expect(
      passwordSaveError(new AuthWeakPasswordError("weak", 422, ["length"]))
    ).toBe(SAVE_FAILED);
  });

  it("keeps the save-failed line for every other error", () => {
    expect(
      passwordSaveError(new AuthApiError("same", 422, "same_password"))
    ).toBe(SAVE_FAILED);
    expect(passwordSaveError(new Error("Network request failed"))).toBe(
      SAVE_FAILED
    );
  });
});

describe("isLeakedPasswordError", () => {
  it("is true only for a password refused as breached", () => {
    expect(
      isLeakedPasswordError(new AuthWeakPasswordError("weak", 422, ["pwned"]))
    ).toBe(true);
    expect(
      isLeakedPasswordError(new AuthWeakPasswordError("weak", 422, ["length"]))
    ).toBe(false);
    expect(isLeakedPasswordError(new Error("Network request failed"))).toBe(
      false
    );
  });
});
