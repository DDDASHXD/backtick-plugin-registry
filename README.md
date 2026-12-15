# Backtick community plugins

Backtick reads [plugins.json](plugins.json) directly from the default branch. Connect this repository in Admin settings → Plugin store → Settings. Fork it to curate your own list. No catalog service or database is required.

| Plugin | GitHub repository |
| --- | --- |
| Calendar | [backtick-plugin-calendar](https://github.com/DDDASHXD/backtick-plugin-calendar) |
| Chat | [backtick-plugin-chat](https://github.com/DDDASHXD/backtick-plugin-chat) |
| Kanban | [backtick-plugin-kanban](https://github.com/DDDASHXD/backtick-plugin-kanban) |
| Nord | [backtick-plugin-nord](https://github.com/DDDASHXD/backtick-plugin-nord) |
| Enhanced Todos | [backtick-plugin-todos](https://github.com/DDDASHXD/backtick-plugin-todos) |

## Submit a plugin or update

1. Build with `@backticknotes/plugin-sdk`. Attach `plugin.zip` to a public GitHub release tagged `v<version>`, such as `v1.0.0`.
2. Open a pull request adding or updating one entry per plugin ID. Set `repository` to the HTTPS GitHub repository URL, `category` to a short label, and optionally `changes` to release notes.
3. Copy the released ZIP’s `manifest.json` into `m` and the lowercase SHA-256 of that same ZIP into `hash`. Use `unzip -p plugin.zip manifest.json` and `shasum -a 256 plugin.zip`. Never replace a release in place.
4. Reviewers should check ownership, permissions, source and the actual archive before merging. Report problems through GitHub Issues.

The instance downloads the tagged asset during review and installation and checks its digest and manifest. Anyone who can change this catalog can change those pins. Protect the default branch and review updates before enabling them.
