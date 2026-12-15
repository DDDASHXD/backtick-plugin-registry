# Backtick plugin registry

This service hosts a searchable public catalog, package downloads, a submission queue, moderation and signed releases. MongoDB holds both metadata and immutable ZIPs. Run behind HTTPS with request limits. The bundled Compose project listens on localhost port 8300.

## Start

Generate different random tokens and a signing key once. Keep the environment file out of Git and back it up separately.

```sh
umask 077
test ! -f .env && (
  echo "ADMIN_TOKEN=$(openssl rand -hex 32)"
  echo "PUBLISHER_TOKEN=$(openssl rand -hex 32)"
  echo "SIGNING_KEY=$(openssl genpkey -algorithm ED25519 -outform DER | openssl base64 -A)"
) >.env
docker compose up -d --build
curl http://localhost:8300/api/key
```

Distribute the Ed25519 public key through a trusted channel. Configure each instance with the registry URL and that key. Connection requires an explicit admin choice. A self-hosted registry can use its own signing key. Keep moderator access separate from publisher access.

## Publish and moderate

The initial publisher controls the backtick namespace. A moderator may POST a JSON object with namespace, name and a random token of at least 32 characters to /api/publishers. Use Authorization Bearer with the admin token. Assign a unique namespace per publisher. Additional tokens for an existing namespace grant full publishing rights for that namespace.

1. With the publisher bearer token POST a raw ZIP to /api/submissions?category=Views&changes=Initial. The response includes the package hash. Each ID and version may be submitted once.
2. With the admin bearer token GET /api/moderation. Download the pending archive from /packages/HASH.zip with the same authorization. Inspect the package, its source, permission changes and publisher before publishing.
3. POST JSON containing hash and publish set to true to /api/moderation with the admin bearer token. This signs the exact package bytes. Use false to withdraw the package. Withdrawal prevents future registry downloads. Installed copies remain local.
4. The public /api/releases endpoint lists published manifests and signatures. Send a JSON object containing hash to /api/report to flag an issue. Rate limit this endpoint at the reverse proxy.

Run npm ci and npm test for local checks. The manifest module is generated from the Backtick plugin SDK API 1. This is a small self-hosted registry. Before opening public submissions, review moderation procedures, token rotation, backup and restore, and apply traffic limits.
