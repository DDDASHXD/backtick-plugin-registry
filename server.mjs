import { createServer } from "node:http"
import {
  createPrivateKey,
  createPublicKey,
  sign,
  timingSafeEqual,
} from "node:crypto"
import { MongoClient } from "mongodb"
import { inspect, hash } from "./package.mjs"
const { MONGODB_URI, ADMIN_TOKEN, PUBLISHER_TOKEN, SIGNING_KEY } = process.env
if (
  !MONGODB_URI ||
  !ADMIN_TOKEN ||
  ADMIN_TOKEN.length < 32 ||
  !PUBLISHER_TOKEN ||
  PUBLISHER_TOKEN.length < 32 ||
  PUBLISHER_TOKEN === ADMIN_TOKEN
)
  throw Error("Configure distinct credentials")
const key = createPrivateKey({
  key: Buffer.from(SIGNING_KEY, "base64"),
  format: "der",
  type: "pkcs8",
})
if (key.asymmetricKeyType !== "ed25519") throw Error("Expected Ed25519")
const pub = createPublicKey(key)
  .export({ format: "der", type: "spki" })
  .toString("base64")
const db = (await new MongoClient(MONGODB_URI).connect()).db()
const releases = db.collection("releases"),
  publishers = db.collection("publishers")
await releases.createIndex({ "m.id": 1, "m.version": 1 }, { unique: true })
await releases.createIndex({ hash: 1 }, { unique: true })
await publishers.updateOne(
  { _id: hash(PUBLISHER_TOKEN) },
  { $set: { name: "Registry publisher", namespace: "backtick" } },
  { upsert: true },
)
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
const projection = {
  _id: 0,
  m: 1,
  hash: 1,
  changes: 1,
  category: 1,
  publisher: 1,
  signature: 1,
}
const html = (
  items,
  query,
) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Backtick Community</title>
<style>body{max-width:780px;margin:6vh auto;padding:0 20px;font:16px/1.5 system-ui;color:#222825;background:#f7f8f6}input{box-sizing:border-box;width:100%;font:inherit;padding:12px;border:1px solid #ccc;border-radius:12px}article{margin:18px 0;background:white;padding:22px;border-radius:16px;border:1px solid #e6e8e4}h2{margin:4px 0}a{color:#176247}small{color:#506158}code{overflow-wrap:anywhere}</style>
<h1>Backtick Community</h1><form><input name="q" value="${esc(query)}" placeholder="Search extensions, themes or publishers"></form>
${items.map((r) => `<article><small>${esc(r.category)} · ${esc(r.publisher)} · API ${r.m.apiVersion}</small><h2><a href="/plugins/${r.m.id}">${esc(r.m.name)}</a> <small>v${r.m.version}</small></h2><p>${esc(r.m.description)}</p><p>Permissions · ${esc(r.m.permissions.join(", ") || "None")}</p><p>${esc(r.changes)}</p><a href="/packages/${r.hash}.zip">Download ZIP</a> ${r.m.repository ? ` · <a rel="noreferrer" href="${esc(r.m.repository)}">Source</a>` : ""}<p><code>${r.hash}</code></p></article>`).join("") || "<p>No matching releases.</p>"}<details><summary>Registry key</summary><code>${pub}</code></details>`
createServer(async (req, res) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  )
  res.setHeader("X-Content-Type-Options", "nosniff")
  const send = (code, data, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type })
    res.end(type === "application/json" ? JSON.stringify(data) : data)
  }
  try {
    const u = new URL(req.url, "http://registry"),
      path = u.pathname
    const admin = timingSafeEqual(
      Buffer.from(hash(req.headers.authorization || "")),
      Buffer.from(hash("Bearer " + ADMIN_TOKEN)),
    )
    const token = (req.headers.authorization || "").replace(/^Bearer /, "")
    console.log(req.method, path)
    if (req.method === "GET") {
      if (path === "/api/key") return send(200, { key: pub })
      if (path === "/api/moderation" && admin)
        return send(
          200,
          await releases
            .find(
              { $or: [{ status: "pending" }, { reports: { $gt: 0 } }] },
              { projection: { ...projection, status: 1, reports: 1 } },
            )
            .toArray(),
        )
      const match = path.match(/^\/packages\/([a-f0-9]{64})\.zip$/)
      if (match) {
        const doc = await releases.findOne({
          hash: match[1],
          ...(admin ? {} : { status: "published" }),
        })
        if (doc)
          return send(200, Buffer.from(doc.bytes.buffer), "application/zip")
      }
      if (
        path === "/" ||
        path === "/api/releases" ||
        path.startsWith("/plugins/")
      ) {
        const query = (u.searchParams.get("q") || "").slice(0, 120)
        const rows = await releases
          .find(
            {
              status: "published",
              ...(path.startsWith("/plugins/")
                ? { "m.id": path.slice(9) }
                : {}),
            },
            { projection },
          )
          .sort({ published: -1 })
          .toArray()
        const items = rows.filter((r) =>
          [r.m.name, r.m.id, r.publisher, r.category, r.m.description]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
        )
        return path === "/api/releases"
          ? send(200, items)
          : send(200, html(items, query), "text/html; charset=utf-8")
      }
    }
    if (req.method === "POST") {
      const chunks = []
      let n = 0
      for await (const b of req) {
        n += b.length
        if (n > 2097152) return send(413, {})
        chunks.push(b)
      }
      const bytes = Buffer.concat(chunks)
      if (path === "/api/submissions") {
        const publisher = await publishers.findOne({ _id: hash(token) })
        if (!publisher) return send(403, {})
        const release = inspect(bytes)
        if (!release.m.id.startsWith(publisher.namespace + "."))
          return send(403, {})
        await releases.insertOne({
          ...release,
          publisher: publisher.name,
          category: (u.searchParams.get("category") || "Other").slice(0, 60),
          changes: (u.searchParams.get("changes") || "Initial release").slice(
            0,
            2000,
          ),
          bytes,
          status: "pending",
        })
        return send(201, { hash: release.hash })
      }
      const data = JSON.parse(bytes.toString())
      if (
        path === "/api/publishers" &&
        admin &&
        typeof data.token === "string" &&
        data.token.length >= 32 &&
        typeof data.name === "string" &&
        typeof data.namespace === "string" &&
        /^[a-z][a-z0-9-]{0,25}$/.test(data.namespace)
      ) {
        await publishers.insertOne({
          _id: hash(data.token),
          namespace: data.namespace,
          name: data.name.slice(0, 80),
        })
        return send(201, { ok: true })
      }
      if (typeof data.hash !== "string" || !/^[a-f0-9]{64}$/.test(data.hash))
        return send(400, {})
      const filter = { hash: data.hash }
      if (path === "/api/report") {
        await releases.updateOne(
          { ...filter, status: "published" },
          { $inc: { reports: 1 } },
        )
        return send(200, { ok: true })
      }
      if (path === "/api/moderation" && admin) {
        const doc = await releases.findOne(filter)
        if (!doc) return send(404, {})
        const changes =
          data.publish === true
            ? {
                status: "published",
                signature: sign(null, doc.bytes.buffer, key).toString("base64"),
                published: new Date(),
                reports: 0,
              }
            : { status: "withdrawn" }
        await releases.updateOne(filter, { $set: changes })
        return send(200, { ok: true })
      }
    }
    return send(404, {})
  } catch (e) {
    return send(e.code === 11000 ? 409 : 400, { error: "Rejected request" })
  }
}).listen(8300)
