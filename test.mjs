import { inspect } from "./package.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { zipSync, strToU8 } from "fflate"
test("rejects undeclared files", () =>
  assert.throws(() => inspect(zipSync({ "other.js": strToU8("other") }))))
test("valid manifest", () =>
  assert.equal(
    inspect(
      zipSync({
        "manifest.json": strToU8(
          JSON.stringify({
            id: "local.starter",
            name: "Example",
            apiVersion: 1,
            author: "Local",
            description: "Starter",
            version: "0.1.0",
            license: "UNLICENSED",
          }),
        ),
      }),
    ).m.name,
    "Example",
  ))
