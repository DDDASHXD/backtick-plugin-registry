import { createHash } from "node:crypto"
import { unzipSync, strFromU8 } from "fflate"
import { manifest } from "./manifest.mjs"
export const hash = (b) => createHash("sha256").update(b).digest("hex")
export function inspect(bytes) {
  let size = 0
  const names = new Set()
  const files = unzipSync(bytes, {
    filter: (f) => {
      size += f.originalSize
      if (
        size > 2097152 ||
        names.has(f.name) ||
        ![
          "main.js",
          "background.js",
          "manifest.json",
          "LICENSE",
          "README.md",
        ].includes(f.name)
      )
        throw Error("Invalid package")
      names.add(f.name)
      return true
    },
  })
  const m = manifest.parse(JSON.parse(strFromU8(files["manifest.json"])))
  if (
    !!files["main.js"]?.length !== !!m.view ||
    !!files["background.js"]?.length !== !!m.jobs
  )
    throw Error("Entry point mismatch")
  return { m, hash: hash(bytes) }
}
