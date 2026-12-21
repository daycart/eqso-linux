import assert from "node:assert/strict";
import test from "node:test";
import { buildDefaultPasswordUpdate, toServerInfo } from "../src/lib/server-password";

test("server response exposes password presence but never its value", () => {
  const response = toServerInfo({
    id: 4,
    label: "Radio Club",
    description: "",
    mode: "remote",
    host: "radio.example",
    port: 2171,
    defaultPassword: "x",
    rooms: "CB, GENERAL",
    isActive: true,
    sortOrder: 2,
  });

  assert.equal(response.hasPassword, true);
  assert.equal("defaultPassword" in response, false);
  assert.deepEqual(response.defaultRooms, ["CB", "GENERAL"]);
  assert.equal(response.host, "radio.example");
});

test("server response reports no configured password", () => {
  const response = toServerInfo({
    id: 5,
    label: "Local",
    description: "",
    mode: "local",
    host: null,
    port: null,
    defaultPassword: null,
    rooms: "",
    isActive: true,
    sortOrder: 0,
  });

  assert.equal(response.hasPassword, false);
  assert.equal("defaultPassword" in response, false);
});

test("blank or omitted password preserves the stored value on edit", () => {
  assert.deepEqual(buildDefaultPasswordUpdate(undefined, false), {});
  assert.deepEqual(buildDefaultPasswordUpdate(null, false), {});
  assert.deepEqual(buildDefaultPasswordUpdate("   ", false), {});
});

test("edit accepts a replacement password or an explicit clear action", () => {
  assert.deepEqual(buildDefaultPasswordUpdate("  new value  ", false), {
    defaultPassword: "new value", // secret-scan:ignore (synthetic test fixture)
  });
  assert.deepEqual(buildDefaultPasswordUpdate(undefined, true), {
    defaultPassword: null,
  });
  assert.deepEqual(buildDefaultPasswordUpdate("new value", true), {
    defaultPassword: "new value", // secret-scan:ignore (synthetic test fixture)
  });
});
