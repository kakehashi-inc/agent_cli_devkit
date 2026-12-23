# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.8.2] - 2026-12-23

### Added

- CLI Update screen: check for new versions of each agent's CLI and update the ones you choose, on your computer and in WSL.
- Git support: Push.
- Cleanup can delete much more of what each agent leaves behind, such as old versions, logs, caches, and temporary files.
- Cleanup can shrink the databases of Codex, Agy, Grok, and OpenCode.
- OpenCode Cleanup can delete sessions from older OpenCode versions.

### Changed

- Dev Tools is opened from the Dashboard or the menu instead of the title bar.
- The menu also lists agents that are not installed.
- Cleanup items have shorter names and show where the files are.
- Cleanup no longer hides items that are new or may be in use, so you can choose to delete them.
- Deleting a project or session also deletes the data that belongs to it, such as attachments, generated images, and temporary files.

### Fixed

- Grok Cleanup did not list sessions from current Grok versions.
- Codex Cleanup missed some temporary files and old versions.
- Agy Cleanup reported a failure even though the conversations were deleted.
- Some supplementary text, warnings, and errors were not shown in the right colors.
- Git support tables did not fit the window when names were long.

## [0.8.1] - 2026-12-10

### Added

- A Dev Tools menu with Git support tools for many repositories at once: Status, Pull, Discard changes, Branch cleanup, Commit history, Commit, Remote URLs, and Mirror.

### Changed

- The title bar shows only installed agents. The Dashboard lists the others last and marks them as not installed.

## [0.8.0] - 2026-12-06

### Added

- A pi group with MCP, Agent / Skill, Plugin, Settings, and Cleanup screens.
- pi screens mark items that pi does not load or connect to.
- Settings added for pi: 75 items.

### Fixed

- OpenCode screens no longer write to OpenCode's log file.
- On Windows, CLIs on the user PATH are detected even when the app is started from Explorer or the Start menu.
- Instruction files whose names differ only in letter case are handled correctly when saving and deleting.
- On Linux and WSL, the Codex Instructions tab no longer treats a file such as `Agents.md` as the one Codex uses.
- Cleanup in WSL reads sessions even when there are many or very large session files.

## [0.7.0] - 2026-11-06

### Added

- Settings screens have tabs for hooks, status lines, external commands, permissions, instructions, output styles, rules, and workflows, for the items each CLI supports.
- The Claude Code, Grok, and OpenCode Agent / Skill screens have a Commands tab.
- Hooks can be added, edited, and deleted one at a time from a list.
- Files in these tabs can be created, edited, deleted, and searched, and downloaded or uploaded as ZIP files.
- Cleanup can delete data by workspace path for every agent, with new rows for project records, memory, approvals, and trusted folders. Codex sessions can be deleted by date or by project.
- Agent and skill lists show symbolic links, nested skills, and more of the folders each CLI reads.
- Editors ask before discarding unsaved text.
- A notice names any commands the app needs that are missing from a WSL distribution.
- Settings added per agent: Claude +4, Codex +75, Agy +9, Grok +12, OpenCode +9.

### Changed

- Settings labels, descriptions, choices, and defaults follow the latest official references.
- Deleting a Claude Code project keeps its memory, which has its own Cleanup row.
- Cleanup shows Claude Code projects and Grok sessions by workspace path.
- Settings rows for items with their own tab link to that tab.
- Screen descriptions are shorter.
- Refresh keeps the selected tab, search text, and unsaved edits.
- Screens fit the window at its minimum size.
- Button and tab labels are no longer shown in capitals, long names wrap instead of being cut off, and scrollbars follow the dark theme.
- Settings file errors are shown in the app's language, with the line and position.

### Removed

- Settings removed per agent: Codex −4, Agy −1, Grok −10, OpenCode −1.

### Fixed

- Files that could not be read are no longer overwritten, and a failed save leaves the file as it was.
- Saving no longer overwrites changes another program made after you opened the file.
- Editing keeps a file's byte order mark and line endings.
- Valid TOML is no longer misread, and very large integers no longer break the Settings screen.
- A broken settings file shows an error instead of every item as unset.
- Moving between agents through the title bar always shows the new agent's data.
- Moving or disabling an MCP server no longer damages the configuration file, and Codex, Grok, and OpenCode list all of their MCP servers.
- Cleanup reports the items it did not delete instead of reporting success.
- Deleting Codex sessions and Agy conversations also removes their related data.
- ZIP uploads ignore system files such as `.DS_Store`, and upload errors state the reason.
- All features work in WSL even when Windows cannot reach the distribution's files, and large configuration files can be read and saved.
- The burger menu submenu no longer stays on screen after the menu closes.
- Clearing a command field closes its suggestion list.

## [0.6.4] - 2026-10-27

### Added

- Cleanup asks before deleting items that may be in use: Claude Code projects with sessions registered as running or recently updated (including ended sessions that are still registered), and OpenCode sessions that were recently updated or have no update time. Each item is listed with the reason, and only the items you check are deleted.
- Cleanup deletes everything it can and then lists the files it could not delete (for example, files open in another program), with a button to copy the paths.

### Changed

- Claude Code Cleanup shows each project's full size and file count, including its temporary files outside `~/.claude`.
- The message after a cleanup mentions only items that could not be deleted.

### Fixed

- Cleanup lists folders that contain no files, such as empty Claude Code projects and Codex or Grok sessions, so they can be deleted.

## [0.6.3] - 2026-10-16

### Added

- Agent and skill lists show each entry's model and reasoning level, plus key settings such as allowed tools and permissions, below the description.
- Cleanup can remove temporary files that agents leave outside their own folders: Claude Code project working folders and MCP logs (deleted together with the project, and projects that only have temporary files are listed too), Codex temporary files and Windows sandbox logs, Grok temporary files, and old Agy executables left behind by updates. Items that may still be in use are shown but cannot be selected.
- OpenCode session history can be deleted per session from Cleanup without touching sign-in information. The row appears only when there are sessions to delete, and sessions that were updated in the last 5 minutes, or whose subagent sessions were, are kept.
- The OpenCode model setting can be edited in the settings table.
- Uninstalling a Grok plugin lists the other plugins from the same repository that will be removed with it.
- Settings editors for every agent were updated to the latest CLI references. Added per agent: Claude +39, Codex +19, Agy +6, Grok +141, OpenCode +24.

### Changed

- The OpenCode screens support OpenCode 2 only, verified with `opencode --version`.
- Deleting a Claude Code project in Cleanup removes it together with its memory. A project with a running session is kept as it is, including its memory; a session counts as running when Claude Code has registered it or its conversation was updated in the last 10 minutes.
- Cleanup covers newer data folders for every agent, including old Codex and Grok versions left behind by updates.
- Re-enabling an OpenCode plugin puts it back where it was in the plugin list.
- Refresh on the plugin screens and on the Agy and OpenCode screens finds newly installed CLIs and WSL distributions without restarting the app. On Windows itself, restart the app if an installer added a new folder to PATH.
- Plugin catalogs show 200 entries at a time with a button to show more, and the marketplace filter also lists built-in catalogs.

### Removed

- Removed the Grok "Import official skills" button, because xAI no longer publishes these skills separately; Grok now installs them itself.
- Removed settings that the CLIs no longer support or that are now edited as part of their parent setting. Removed per agent: Claude −14, Codex −15, Agy −0, Grok −15, OpenCode −60.

### Fixed

- Skill lists no longer show folders that are not skills, such as the "synced" folder Claude Code uses for skills synced from claude.ai and the hidden folder it keeps for skills removed by that sync. Uploading a skill named "synced" is refused so the synced skills cannot be overwritten.
- Skill and agent descriptions written over several lines or with quotes and escapes display as intended, instead of showing symbols such as ">" or "|-".
- A failed agent or skill upload no longer removes the existing entries it was replacing, and ZIP archives containing unsafe file names are refused.
- Deleting folders in Cleanup and when removing agents, skills, or plugins never follows symbolic links or junctions.
- Number settings are no longer silently rounded or clamped. Values outside the accepted range are highlighted, and saving is refused with a message that shows the accepted range.
- Settings, MCP, and plugin files that start with a UTF-8 byte order mark are read and edited instead of being treated as invalid.
- Plugin managers show the real enabled state of Agy and Grok plugins, list only your own Claude Code plugins, and disable Uninstall or the enable toggle, with an explanation, where the CLI cannot do it.
- Enabling or disabling a Codex plugin works however its entry is written in the configuration file, and leaves the file unchanged if it cannot be edited safely.
- Commands run in WSL no longer depend on the distribution's default shell and find CLIs installed with bun or an official installer even when their folder is only added to PATH in .bashrc. Every CLI command runs from your home folder, and a command that times out is stopped together with the processes it started.

## [0.6.2] - 2026-08-13

### Changed

- Downloaded agent and skill archives are now named with the kind first — skills_claude.zip instead of claude_skills.zip — so they group together by kind in a file listing. When you download exactly one agent or skill, its name is appended (for example skills_claude_my-skill.zip), making single downloads easier to tell apart.

### Fixed

- Uploading an agent or skill no longer resets its last-modified date to the day of the upload. A ZIP is now expanded with the dates recorded inside it, and a single Markdown upload keeps the date of the file you picked, so the list shows when the agent or skill was actually last edited. ZIP archives downloaded from this app record local file times, so downloading and uploading again keeps the original dates (within the 2-second precision of the ZIP format).

## [0.6.1] - 2026-08-06

### Added

- Reconciled every agent's settings registry against its official reference (Claude settings docs, Codex config reference, Antigravity CLI docs, Grok settings docs and source, OpenCode JSON schema) and added the newly documented, user-facing settings. Added per agent: Claude +16, Codex +8, Grok +15, OpenCode +1, Agy +0. Enterprise/managed-only keys were intentionally excluded.
- The Claude Code default permission mode now offers `auto` and `manual` in addition to the existing choices, so a session can be started in auto mode.
- The Codex web search mode is now a form field with its four official choices instead of being direct-edit only.

### Changed

- Settings descriptions now say only what a setting does. Notes about which configuration file a value is honored in, and reminders to edit the file directly, have been dropped, and descriptions that merely restated the value type have been rewritten to describe the setting.
- The Codex reasoning-effort choices now match the official reference.

### Removed

- Removed the duplicate Claude Code entry for disabling auto mode, plus settings that are legacy aliases or no longer exist in the official references. Removed per agent: Claude −1, Codex −1, Grok −1.

## [0.6.0] - 2026-07-23

### Added

- Reconciled every agent's settings registry against its official reference (Claude settings docs, Codex config reference, Grok source/config docs, OpenCode JSON schema, Antigravity CLI docs) and added newly documented, user-facing settings. Added per agent: Claude +5, Codex +10, Grok +42, OpenCode +3, Agy +0. Enterprise/managed-only keys were intentionally excluded.

### Removed

- Removed settings that are managed-policy-only or no longer exist in the official reference. Removed per agent: Claude −1, Codex −3, Grok −4, OpenCode −2, Agy −0.

## [0.5.9] - 2026-07-22

### Added

- Settings editors for every agent (Claude / Codex / Grok / Agy / OpenCode) can now be filtered by keyword, matching the setting key, display name, or description with space-separated terms as an order-independent AND search. Matching groups expand automatically while filtering.
- Nested scalar settings can now be edited from the settings form instead of only through direct file editing. Any setting whose object keys lead to a single string, number, or boolean value (with no arrays or open-ended maps along the way) is now a first-class form field — for example Claude's `permissions.defaultMode`, `sandbox.*`, `statusLine.*`, and `attribution.*`; Codex's `otel.*`, `memories.*`, and `apps._default.*`; and OpenCode's `server.*`, `compaction.*`, and `permission.*`.

### Fixed

- Saving settings from the form no longer discards comments, blank lines, or formatting elsewhere in the settings file. Only the changed values are rewritten, so the rest of the file — including hand-written comments — is left intact.

## [0.5.8] - 2026-07-18

### Added

- Added an Agy group that manages Agy CLI (Antigravity CLI) development environments. Data from the separate Agy product and Antigravity IDE is excluded.
- Added an OpenCode group that manages OpenCode development environments. Only OpenCode-owned global locations are managed.
- Added an App Settings screen for theme (light/dark) and language (Japanese/English). Edits take effect only when Save is pressed and are persisted for the next launch; until first saved, the OS theme and language are inherited as before.

### Changed

- The dashboard now shows each agent group as an exclusive accordion (opening one closes the others), and the last expanded group is restored on the next launch.
- The burger menu is now grouped by agent as a two-level cascading menu whose submenus open on hover, the per-feature tool buttons in the title bar are slightly smaller, and theme/language switching moved from the title bar to the App Settings screen.
- All MCP management screens now use a unified table layout: column widths are derived from the window width with the arguments column widest, long values wrap instead of being truncated, and the enable/disable toggle sits right after the server name.

## [0.5.7] - 2026-07-17

### Added

- Agent and skill lists for Claude, Codex, and Grok can now be filtered by name or description, with space-separated terms matched as an order-independent AND search.
- Agent and skill names now include a shortcut that reveals the corresponding file or opens its directory in the operating system's default file manager, including WSL items through Windows Explorer.

## [0.5.6] - 2026-07-16

### Changed

- Refreshed the Claude, Codex, and Grok settings editors against current CLI references: added newly supported scalar and structured settings, updated model/reasoning/provider suggestions while retaining custom-value support, and gave every field a readable title with its exact key and a specific description. Structured settings now identify direct-file editing in their own value rows instead of using a global notice.
- Improved unset handling across all settings editors: documented defaults are shown where confirmed, fields without a fixed default remain simply unset, text and number inputs no longer use unset placeholders, and clearing a saved input removes its configuration key.

### Fixed

- Saved values outside the current suggestions remain visible and preserved, while saving another field no longer removes untouched structured or future settings; invalid existing TOML is also rejected before changes are written.

## [0.5.5] - 2026-07-13

### Added

- Plugin Manager for every agent group (Claude / Codex / Grok): manage plugins and marketplaces from the GUI — install, uninstall, and enable/disable plugins, from marketplace catalogs or individual repositories — on both the host OS and WSL.

## [0.5.4] - 2026-07-13

### Changed

- Merged Claude Developer Tool and Codex Developer Tool into a single application: Agent CLI DevKit. All features of both tools are now available in one app, with the dashboard and title-bar navigation grouped by agent.
- The title bar now shows one button per agent group. Clicking a group expands its feature icons; opening another group collapses the previous one.
- Dashboard cards are more compact: smaller icons placed to the left of the text, so more features fit on screen.
- Settings editing (settings.json / config.toml) moved from a tab inside each Agent / Skill manager to its own dedicated page per agent.
- The direct-edit dialog for settings files no longer shows nested scrollbars; the dialog has a fixed height and only the text editor scrolls.
- Settings editors updated to the latest official options for each CLI.
- Default file names for downloaded agent / skill archives now include the CLI name (e.g. claude_skills.zip).
- The Grok agents tab rejects ZIP archives that contain files inside subdirectories, because Grok only recognizes agent definitions placed directly in its agents folder.

### Added

- Grok group: manage Grok CLI (Grok Build) alongside Claude and Codex — MCP server management, agent / skill management with official xAI skill import and settings editing, and cleanup that also reclaims old executable versions left behind by updates.
- "Full" view in Agent / Skill lists: each row now offers both "Header" (frontmatter only) and "Full" (entire file content) views.

### Fixed

- Codex official skill import showed an empty list because the official openai/skills repository moved its catalog to a new location. The importer now finds the official skills again.
