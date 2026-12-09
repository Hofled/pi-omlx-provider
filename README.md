<div align="center">

# 🐧 pi-omlx-provider

**A [Pi](https://github.com/earendil-works/pi) extension that connects Pi to an [oMLX](https://github.com/jUndee/oMLX) inference server - discovering, configuring, and registering its models automatically.**

[![Pi Extension](https://img.shields.io/badge/pi-extension-8A2BE2)](https://github.com/earendil-works/pi)
[![oMLX](https://img.shields.io/badge/backend-oMLX-orange)](https://github.com/jUndee/oMLX)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

</div>

---

## ✨ What it does

`pi-omlx-provider` registers an **oMLX** model provider inside [Pi](https://github.com/earendil-works/pi), the minimalist coding agent. On startup it:

- 🔍 **Discovers** every model exposed by your oMLX server via its `/models/status` endpoint
- ⚙️ **Converts** each model's capabilities (reasoning, vision, context window, max tokens) into Pi model configurations
- 🔌 **Registers** the `omlx` provider so its models appear alongside your other providers
- 🔄 **Refreshes** the model list on every session start

## 📦 Installation

```bash
pi install extension:github:Hofled/pi-omlx-provider
```

Or install from a local clone:

```bash
git clone https://github.com/Hofled/pi-omlx-provider
cd pi-omlx-provider
npm install
```

## 🚀 Getting started

Configure the provider from within Pi:

```
/omlx setup
```

The setup wizard walks you through:

1. Entering your **oMLX server URL** (default: `http://localhost:8080`)
2. Entering an optional **API token**
3. Fetching and saving the available models

> 💡 The configuration is stored at `~/.pi/omlx-config.json` and your models are refreshed automatically on each session start.

## 🧰 Commands

| Command                  | Description                                        |
| ------------------------ | -------------------------------------------------- |
| `/omlx` or `/omlx status` | Show the current oMLX configuration               |
| `/omlx setup`             | Interactive setup: server URL, token, model import |
| `/omlx list`              | List configured models as JSON                   |
| `/omlx reload`            | Re-fetch models from the server and update config |
| `/omlx ca`                | Show or set the CA bundle used for TLS           |
| `/omlx ca <path\|off>`    | Set a custom CA bundle, or disable verification  |

## 🗂️ Project structure

```
pi-omlx-provider/
├── index.ts              # Extension entry point
├── src/
│   ├── index.ts            # Registers the /omlx command and the provider
│   ├── omlx/
│   │   ├── api.ts          # HTTP client for the oMLX /models/status API
│   │   └── config.ts       # Config load/save + provider config builder
│   └── pi/
│       ├── command.ts      # /omlx command handlers
│       ├── convert.ts      # oMLX model → Pi model config conversion
│       └── types.ts        # Shared types
```

## 🔐 TLS & security

- By default the extension uses the **system trust store** when talking to your oMLX server.
- For self-signed certificates, point the extension at your CA bundle:

  ```
  /omlx ca /path/to/ca-bundle.pem
  ```

- For local development servers with invalid certificates, verification can be disabled explicitly:

  ```
  /omlx ca off
  ```

  > ⚠️ Only do this on trusted local networks - never for remote servers.

## 🛠️ Requirements

| Requirement       | Version      |
| ----------------- | ------------ |
| Pi                | ≥ v1.8.0    |
| Node.js           | ≥ v24.18.0  |
| oMLX server       | with `/models/status` endpoint |

## 🤝 Contributing

Contributions are welcome! Please open an issue or submit a pull request on GitHub.

## 📄 License

MIT © [Hofled](https://github.com/Hofled)
