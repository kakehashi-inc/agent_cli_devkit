# Agent CLI DevKit

## 1. System Overview

Agent CLI DevKit is an Electron desktop tool that manages the development environments of AI agent CLIs (Claude Code / Codex CLI / Antigravity CLI / Grok CLI / OpenCode 2 / pi coding agent) in a single application. It presents each CLI's tools in the fixed order Claude / Codex / Agy / Grok / OpenCode / pi.

### Features

**Claude group**

- **Claude Desktop MCP Manager** — Enable, disable, and reorder Claude Desktop MCP servers.
- **Claude Code MCP Manager** — Manage Claude Code MCP servers.
- **Claude Code Agent / Skill Manager** — Manage agents, skills, and commands, download and upload them as ZIP files, and import official Anthropic skills.
- **Claude Code Plugin Manager** — Manage plugins and marketplaces.
- **Claude Code Settings** — Edit settings, hooks, status lines, external commands, permissions, instructions, output styles, rules, and workflows.
- **Claude Code Cleanup** — Delete history, caches, temporary files, logs, old versions, and per-project data.

**Codex group**

- **Codex MCP Manager** — Enable, disable, and reorder Codex MCP servers.
- **Codex Agent / Skill Manager** — Manage custom agents and skills, and import official OpenAI skills.
- **Codex Plugin Manager** — Manage plugins and marketplaces.
- **Codex Settings** — Edit settings, hooks, status lines, external commands, permissions, and instructions.
- **Codex Cleanup** — Delete history, caches, temporary files, logs, sessions, and old versions. Sessions can be selected by date or by project.

**Agy group (Antigravity CLI only)**

- **Agy CLI MCP Manager** — Enable, disable, and reorder global MCP servers.
- **Agy CLI Agent / Skill Manager** — Manage custom agents and skills.
- **Agy CLI Plugin Manager** — Install, uninstall, enable, and disable plugins.
- **Agy CLI Settings** — Edit settings, hooks, status lines, external commands, permissions, instructions, and rules.
- **Agy CLI Cleanup** — Delete caches, logs, history, conversation data, temporary files, per-project data, and old versions.

**Grok group**

- **Grok MCP Manager** — Enable, disable, and reorder Grok MCP servers.
- **Grok Agent / Skill Manager** — Manage custom agents, skills, and commands.
- **Grok Plugin Manager** — Manage plugins and marketplace sources.
- **Grok Settings** — Edit settings, hooks, status lines, external commands, permissions, instructions, rules, and workflows.
- **Grok Cleanup** — Delete history, memory, logs, caches, temporary files, per-project data, and old versions.

**OpenCode group (OpenCode 2)**

- **OpenCode MCP Manager** — Enable, disable, and reorder OpenCode MCP servers.
- **OpenCode Agent / Skill Manager** — Manage custom agents, skills, and commands.
- **OpenCode Plugin Manager** — Install, uninstall, enable, and disable plugins.
- **OpenCode Settings** — Edit settings, external commands, permissions, and instructions.
- **OpenCode Cleanup** — Delete caches, logs, snapshots, input history, plans, temporary files, session history (including OpenCode 1.x), and per-project data.

**pi group (pi coding agent)**

- **pi MCP Manager** — Enable, disable, and reorder pi MCP servers.
- **pi Agent / Skill Manager** — Manage skills and prompt templates (commands), and see which ones pi does not load.
- **pi Plugin Manager** — Install, uninstall, enable, and disable pi packages and local extensions, and see which extensions pi does not load.
- **pi Settings** — Edit settings, external commands (including custom models in models.json), and instructions.
- **pi Cleanup** — Delete sessions by working folder (asking first for ones that may be in use), project trust records, the temporary package cache, saved model lists, logs, crash records, temporary files, and old versions.

**CLI Update** (opened from the Dashboard, Dev Tools, or the menu)

- Check the installed and latest versions of each agent's CLI, and update the ones you choose with the CLI's own update command. CLIs that have an update, or whose version could not be checked, are selected by default.

**Dev Tools — Git support** (opened from the title bar, the Dashboard, or the menu)

- **Target folders** — Register, per environment (the native OS and each WSL distribution), the folders whose git repositories the tools work on. Open it next to "Git support" in the Dev Tools list. Each screen lists the search paths first and lets you edit them before running.
- **Status** — List uncommitted, unpushed, and unpulled changes and submodule drift.
- **Pull** — Check what can be pulled, then pull the repositories you choose and move submodules to their recorded commits.
- **Discard changes (reset)** — Check, then discard uncommitted changes (optionally untracked files too) in the repositories you choose.
- **Branch cleanup (branch)** — Find local branches whose remote branch is gone or that no remote has, see whether each is merged into the remote default branch, and delete the ones you choose.
- **Commit history (log)** — List commits in a date range by project or as one timeline, filter them, and save them as a CSV file.
- **Commit** — Commit changes with a message per repository, submodules first and then their parent.
- **Push** — List the commits that are not on the remote yet, then push the repositories you choose, submodules first and then their parent.
- **Remote URLs (remote)** — Find the remote and submodule URLs that contain a search string, then enter how to replace them, check each new URL, and replace the ones you choose.
- **Mirror** — Copy a repository with all its branches and tags to an existing remote or a new GitHub repository (native OS only).

Every feature except Mirror works on the native OS and in WSL distributions. Cleanup that uses a CLI's database in WSL needs sqlite3 (3.33 or newer) in the distribution. Git support needs git in each environment, and mirroring to a new GitHub repository needs the GitHub CLI (gh) signed in on the native OS.

See `Documents/システム仕様.md` for detailed behavior.

### Naming / Distribution

- Project name: `agent_cli_devkit`
- Configuration directory: `~/.agent_cli_devkit`
- Executable: `agent_cli_devkit`
- Distribution file name: `agent-cli-devkit-<version>-<os>-<arch>`

## 2. Supported OS

- Windows 10/11
- macOS 10.15+
- Linux (Debian-based / RHEL-based)

Note: This project does not code-sign Windows builds. If SmartScreen shows a warning, choose "More info" → "Run anyway".

## 3. Developer Reference

### Requirements

- Node.js 22.x or later
- yarn 4
- Git

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd <repository-name>

# Install dependencies
yarn install

# Start in development mode
yarn dev
```

DevTools during development:

- DevTools opens automatically in detached mode
- Toggle with F12 or Ctrl+Shift+I (Cmd+Option+I on macOS)

### Build / Distribution

- Windows: `yarn dist:win`
- macOS: `yarn dist:mac`
- Linux: `yarn dist:linux`

Development uses BrowserRouter with `<http://localhost:3001>`; distribution builds use HashRouter and load `dist/renderer/index.html`.

### Releasing directly to GitHub (for auto-update)

These commands upload build artifacts and `latest*.yml` (auto-update metadata) directly to the GitHub repository configured under `publish:` in `electron-builder.yml`. Because of the `releaseType: draft` setting, every command accumulates into the **same draft release for the version** on GitHub. Once all platforms are uploaded, press "Publish release" in the GitHub UI to deliver it to users.

- Windows: `yarn release:win`
- macOS: `yarn release:mac`
- Linux: `yarn release:linux`

Before running, set a GitHub Personal Access Token (`public_repo` scope) in the `GH_TOKEN` environment variable.

```bash
export GH_TOKEN="ghp_xxxxxxxxxxxxxxxxxxxx"
```

When building each platform on separate machines, make sure `version` in `package.json` matches on all machines, then run the corresponding `release:*` on each machine.

### macOS prerequisite: environment variables for signing / notarization

To build with signing and notarization for macOS, set the following environment variables before running `yarn dist:mac`.

```bash
export APPLE_ID="your-apple-id@example.com"
export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export APPLE_TEAM_ID="XXXXXXXXXX"
```

### Windows prerequisite: Developer Mode

To run and test unsigned local builds / distributables on Windows, enable the OS Developer Mode.

1. Settings → Privacy & security → For developers
2. Turn on "Developer Mode"
3. Restart the OS

### Project Structure (excerpt)

```text
src/
├── main/                    # Electron main: IPC / managers
│   ├── index.ts             # Startup, window creation, service initialization
│   ├── ipc/                 # IPC handlers
│   │   ├── claude/          #   Claude handlers
│   │   ├── codex/           #   Codex handlers
│   │   ├── agy/             #   Antigravity CLI handlers
│   │   ├── grok/            #   Grok handlers
│   │   ├── opencode/        #   OpenCode handlers
│   │   ├── pi/              #   pi handlers
│   │   └── tools/           #   Dev tools handlers
│   ├── services/            # Services
│   │   ├── claude/          #   Claude managers
│   │   ├── codex/           #   Codex managers
│   │   ├── agy/             #   Antigravity CLI managers
│   │   ├── grok/            #   Grok managers
│   │   ├── opencode/        #   OpenCode managers
│   │   ├── pi/              #   pi managers
│   │   ├── tools/           #   Dev tools (Git support)
│   │   ├── cliUpdate/       #   CLI Update
│   │   └── common/          #   Agent-agnostic shared implementations (WSL / CLI runner / cleanup / assets / profile tabs / files / JSON / TOML / SQLite / git)
│   └── utils/               # Utilities
├── preload/                 # Safely bridges APIs to the renderer
│   ├── agents/              #   Per-agent bridges
│   └── tools/               #   Dev tools bridges
├── renderer/                # React + MUI UI
│   ├── agents/              #   Per-agent screens and registry
│   ├── tools/               #   Dev tools screens and registry
│   ├── components/          #   Shared components (TitleBar/Dashboard/ToolsHome/CliUpdate/AppSettings and agent-agnostic views)
│   └── i18n/locales/        #   Locales (ja/ en/ × app and every agent)
├── shared/                  # Type definitions / constants
│   ├── agents/              #   Agent-common types and per-agent constants/types
│   ├── tools/               #   Dev tools types and constants
│   └── cliUpdate/           #   CLI Update types and version comparison
└── public/                  # Icons, etc.
```

See the "agent 追加ガイド" (agent addition guide) section in `Documents/システム仕様.md` for how to add a new agent CLI.

### Technologies

- **Electron**
- **React (MUI v9)**
- **TypeScript**
- **Zustand**
- **i18next**
- **Vite**

### Creating the Windows icon

```exec
magick public/icon.png -define icon:auto-resize=256,128,96,64,48,32,24,16 public/icon.ico
```
