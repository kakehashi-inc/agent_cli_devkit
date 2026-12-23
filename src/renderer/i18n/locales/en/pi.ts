export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP Management',
        assets: 'pi Agent / Skill Management',
        plugins: 'pi Plugin Manager',
        settings: 'pi Settings',
        cleanup: 'pi Cleanup',
    },
    noEnvironment:
        'No pi environment was found. An environment (this computer or WSL) is used when the pi command is available and the home folder has a .pi/agent folder. When ready, press Refresh.',
    dashboard: {
        group: 'pi (coding agent)',
        mcpDesc: 'Enable/disable/reorder the user-level MCP servers used by pi.',
        assetsDesc: 'Manage pi skills and prompt templates (commands).',
        pluginsDesc: 'Manage npm, Git, and local pi packages, and the local extensions in ~/.pi/agent/extensions.',
        settingsDesc: 'Edit pi settings, external commands, and instruction files.',
        cleanupDesc:
            'Remove selected pi sessions, trust records, temporary package cache, saved model lists, logs, and crash records.',
    },
    mcp: {
        title: 'pi MCP Management',
        wslSection: 'WSL: {{distro}}',
        notFound: '~/.pi/agent/mcp.json was not found.',
        configPath: 'Config',
        disabledConfigPath: 'Disabled',
        enabledServers: 'Enabled MCP servers',
        disabledServers: 'Disabled MCP servers',
        noServers: 'No MCP servers',
        dragToReorder: 'Drag to reorder',
        serverName: 'Server name',
        command: 'Command / URL',
        args: 'Args',
        actions: 'Actions',
        enable: 'Enable',
        disable: 'Disable',
        disabledInEntry:
            'Disabled in pi\'s own settings ("enabled": false). pi does not connect to it even when it is enabled here (switch it with /mcp in pi).',
        notices: {
            'feature-disabled':
                'pi\'s MCP support is turned off because "extensions" in ~/.pi/agent/settings.json turns off "builtin:mcp". pi does not connect to the servers listed here.',
        },
    },
    assets: {
        title: 'pi Agent / Skill Management',
        descriptionText:
            'List your pi skills and prompt templates (commands), download selected ones together as a ZIP, or upload a ZIP/md file to import them. A running pi session picks up changes with /reload.',
        wslSection: 'WSL: {{distro}}',
        tabSkills: 'Skills',
        col: {
            name: 'Name',
            description: 'Description',
        },
        columnFiles: 'Files',
        columnLastModified: 'Last modified',
        columnView: 'View',
        newBadge: 'NEW',
        relative: {
            today: 'today',
            yesterday: 'yesterday',
            daysAgo: '{{count}} days ago',
            monthAgo: '1 month ago',
            monthsAgo: '{{count}} months ago',
            yearAgo: '1 year ago',
            yearsAgo: '{{count}} years ago',
        },
        download: 'Download',
        upload: 'Upload',
        delete: 'Delete',
        viewHeader: 'Header',
        viewFull: 'Full',
        viewTitle: 'Header: {{name}}',
        viewFullTitle: 'Full: {{name}}',
        viewFullError: 'Failed to load the content',
        close: 'Close',
        cancel: 'Cancel',
        overwrite: 'Overwrite',
        deleteConfirmTitle: 'Delete the selected items?',
        deleteConfirmBody: 'Delete the {{count}} selected item(s). This cannot be undone. Continue?',
        deleteSuccess: 'Deleted {{count}} item(s)',
        deletePartial: 'Some items could not be deleted because they are in use',
        deleteError: 'Failed to delete the selected items',
        noEntries: 'No data available',
        unavailable: 'The files of this environment cannot be reached.',
        downloadSuccess: 'Archive saved',
        downloadError: 'Failed to create the archive',
        uploadSuccess: 'Imported {{count}} item(s)',
        uploadError: 'Import failed',
        mdNoName: 'Could not read the name from the file',
        invalidArchive: 'This archive cannot be imported. It may be damaged or contain nothing to import.',
        noEntryFile:
            'This archive has nothing to import. Each folder needs a SKILL.md (the name must match exactly, including case).',
        kindWarnTitle: 'Some folders will not be imported',
        kindWarnContinue: 'Import the rest',
        kindWarnNoEntryFile:
            'These folders have no SKILL.md and will not be imported: {{names}}. Import the other items?',
        listTruncated: 'Folders deeper than {{depth}} levels are not listed.',
        listIncomplete: 'Some folders could not be read, so this list may be incomplete.',
        entryMark: {
            link: {
                self: 'Link',
                via: 'In a linked folder',
            },
            linkHint: {
                self: 'This is a symbolic link. Deleting removes only the link.',
                via: 'This is read through a linked folder, so it cannot be deleted here. To remove it, delete the folder link.',
            },
            status: {
                'dangling-link': 'Not loaded: link target is missing',
                'no-entry-file': 'Not loaded: no SKILL.md',
                'link-folder': 'Folder link',
                'link-loop': 'Not read: folder already listed',
                'refused-name': 'Cannot be managed: unsafe name',
            },
            statusHint: {
                'dangling-link':
                    'The link points to a path that does not exist, so pi does not load it. Deleting it removes only the link.',
                'no-entry-file': 'pi does not load this folder because neither it nor its subfolders have a SKILL.md.',
                'link-folder': 'This link points to a folder. Deleting it removes only the link.',
                'link-loop':
                    'This link points to a folder that was already read, so its contents are not listed again. Deleting it removes only the link.',
                'refused-name':
                    'This name could point to a different location, so it cannot be viewed, downloaded, or deleted here. Rename it outside this app.',
            },
            notLoaded: {
                'file-name-case': 'Not loaded: name case differs',
                'hidden-name': 'Not loaded: dot-prefixed name',
                'node-modules': 'Not loaded: inside node_modules',
                'invalid-frontmatter': 'Not loaded: frontmatter is not valid YAML',
                'no-description': 'Not loaded: no description',
                'disabled-in-settings': 'Not loaded: turned off in settings.json',
                'root-entry-file': 'Not loaded: SKILL.md directly in skills',
            },
            notLoadedHint: {
                'file-name-case':
                    'pi loads SKILL.md, and .md files directly in skills, only when the name matches exactly, including case.',
                'hidden-name': 'pi does not load files and folders whose names start with a dot.',
                'node-modules': 'pi does not load node_modules folders or anything inside them.',
                'invalid-frontmatter':
                    'The frontmatter is not valid YAML, so pi does not load this skill. Quote values that contain ": ".',
                'no-description':
                    'pi does not load a skill without a description (including an empty one or one that is not a string).',
                'disabled-in-settings':
                    'Loading is turned off by an entry (-path or !pattern) in "skills" of ~/.pi/agent/settings.json. You can switch it with pi config.',
                'root-entry-file':
                    'Because ~/.pi/agent/skills itself contains a SKILL.md, pi loads the whole skills folder as one skill and loads no other skills.',
            },
            duplicateName: 'Duplicate name {{name}}',
            duplicateNameHint:
                'The name pi uses, {{name}} (the frontmatter name, or the folder name when there is none), is the same as on another row. pi loads only one of them.',
        },
        overwriteTitle: 'Overwrite items with the same name?',
        overwriteBody:
            'The following {{count}} item(s) already exist and will be deleted and replaced: {{names}}. Continue?',
    },
    plugins: {
        title: 'pi Plugin Manager',
        description:
            'List, add, and remove pi packages (packages in settings.json) and local extensions (~/.pi/agent/extensions), and turn them on and off. Packages are added and removed with pi install / pi remove (removing a local-path package only unregisters it and leaves the folder in place). Removing a local extension deletes its file or folder. Running pi sessions pick up the changes with /reload.',
        disabledFileInvalid:
            'Disabled packages cannot be shown because the file that keeps them (~/.pi/agent/settings-disabled-packages.json) is malformed. Until you fix or delete this file, packages cannot be enabled, disabled, removed, or installed.',
        filteredNote:
            'settings.json limits which resources are loaded from this package. The limits are kept when you disable and re-enable it.',
        registrationOnlyRemoved:
            'pi would pass this source to npm or git as an option, so only the registration was removed, without running pi. Any installed files were not deleted.',
        sourceHelp:
            'Installs a package with pi install and adds it to packages in settings.json. Prefix npm packages with npm: and Git repositories with git:, or give an https:// or ssh:// URL; add @ to pick a version, branch, or tag. Give local folders as absolute paths.',
        sourceFormats:
            'npm:<package>[@<version>] / git:<host>/<path>[@<ref>] / https:// or ssh:// Git URL / absolute local path',
        notLoaded: {
            'disabled-in-settings':
                'pi does not load this because the extensions setting in settings.json turns it off.',
            'root-entry':
                'pi does not load this because ~/.pi/agent/extensions itself has an entry point (pi.extensions in package.json, index.ts, or index.js), and pi loads only that entry point.',
            'no-entry':
                'pi does not load this because it has no entry point (pi.extensions in package.json, index.ts, or index.js).',
            'file-name-case': 'pi does not load this because its extension is not a lowercase .ts or .js.',
        },
    },
    profile: {
        tab: {
            settings: 'Settings',
            externalCommands: 'External commands',
            instructions: 'Instructions',
            commands: 'Commands',
        },
        externalCommands: {
            commandsTitle: 'Commands',
            commandLinesTitle: 'Commands and arguments',
            modelsTitle: 'models.json (custom providers and models)',
        },
        instructions: {
            contextTitle: 'Context files',
            systemTitle: 'System prompt',
            variants: '{{names}} also exist with only different letter case, but pi does not read them.',
        },
    },
    settings: {
        title: 'pi Settings',
        description:
            'Edit pi settings, external commands, and instruction files. The settings file is ~/.pi/agent/settings.json, handled like pi as JSON without comments or trailing commas.',
        wslSection: 'WSL: {{distro}}',
        item: 'Item',
        value: 'Value',
        directEdit: 'Direct edit',
        directTitle: 'Edit the pi settings file directly',
        directDesc: 'Saving replaces the file contents.',
        directEditValue: 'Edit the file directly',
        unknownValue: '{{value}} (saved value; not in current suggestions)',
        save: 'Save',
        cancel: 'Cancel',
        unset: 'Unset',
        unsetDefault: 'Unset (default: {{default}})',
        enabled: 'Enabled',
        disabled: 'Disabled',
        saveSuccess: 'Settings saved',
        saveError: 'Failed to save settings',
        readError: 'Failed to read settings',
        invalidJson: 'The JSON syntax is invalid (comments and trailing commas are not allowed)',
        invalidExisting: 'The existing JSON is invalid. Fix it with direct edit first.',
        verifyFailed:
            'Verification of the edit result failed, so saving was aborted. The file is unchanged. Change this item via direct edit.',
        unavailable: 'These settings cannot be accessed.',
        notice: {
            timeoutText:
                'Written as a string. The value pi uses is shown. Saving from the table writes it as a number.',
            timeoutInvalid:
                'pi cannot read this value (use a number of 0 or more, or "disabled"). As it is, pi fails at startup.',
            sessionDirNotFollowed:
                'pi saves sessions in this location. This app does not follow it and handles only the contents of ~/.pi/agent.',
        },
        group: {
            model: 'Model and thinking',
            interaction: 'Interaction',
            tools: 'Tools',
            sessions: 'Sessions',
            compaction: 'Compaction',
            branchSummary: 'Branch summaries',
            display: 'Terminal and display',
            network: 'Network and retries',
            shell: 'Shell and external commands',
            resources: 'Resources',
            updates: 'Updates and warnings',
        },
        field: {
            defaultProvider: {
                label: 'Provider (defaultProvider)',
                desc: 'AI provider used at startup. When unset, it is chosen automatically.',
            },
            defaultModel: {
                label: 'Model (defaultModel)',
                desc: 'Model ID used at startup. When unset, it is chosen automatically.',
            },
            defaultThinkingLevel: {
                label: 'Thinking level (defaultThinkingLevel)',
                desc: 'Thinking level at startup.',
            },
            modelThinkingLevels: {
                label: 'Per-model thinking levels (modelThinkingLevels)',
                desc: 'Startup thinking levels per model, keyed by provider/modelId.',
            },
            thinkingBudgets: {
                label: 'Thinking budgets (thinkingBudgets)',
                desc: 'Token budgets for the minimal, low, medium, and high thinking levels. When unset, the built-in budgets are used.',
            },
            enabledModels: {
                label: 'Enabled models (enabledModels)',
                desc: 'Model patterns used for startup selection and model cycling (same format as --models). When unset, all available models are used.',
            },
            hideThinkingBlock: {
                label: 'Hide thinking blocks (hideThinkingBlock)',
                desc: 'Hides thinking blocks in the transcript.',
            },
            noticesCacheMisses: {
                label: 'Cache miss notices (notices.cacheMisses)',
                desc: 'Shows a notice when a response re-bills a significant part of the prompt cache, such as after a model switch or an idle gap.',
            },
            noticesCacheWarming: {
                label: 'Cache warming costs (notices.cacheWarming)',
                desc: 'Shows the cost of cache warming requests.',
            },
            noticesCompactionCosts: {
                label: 'Compaction costs (notices.compactionCosts)',
                desc: 'Shows the cost of compactions and branch summaries.',
            },
            noticesReasoningDrops: {
                label: 'Reasoning drop notices (notices.reasoningDrops)',
                desc: 'Shows a notice when a provider drops reasoning items from a request.',
            },
            cacheWarming: {
                label: 'Cache warming (cacheWarming)',
                desc: 'Keeps eligible provider prompt caches warm. streaming warms only during active runs, idle also keeps them warm for up to 30 minutes between runs, and off disables it.',
            },
            steeringMode: {
                label: 'Steering delivery (steeringMode)',
                desc: 'Delivers queued steering messages all at once (all) or one at a time (one-at-a-time).',
            },
            followUpMode: {
                label: 'Follow-up delivery (followUpMode)',
                desc: 'Delivers queued follow-up messages all at once (all) or one at a time (one-at-a-time).',
            },
            externalEditor: {
                label: 'External editor (externalEditor)',
                desc: 'Command opened by the external-editor key binding. When unset, $VISUAL, $EDITOR, then the platform default is used.',
            },
            doubleEscapeAction: {
                label: 'Double Escape action (doubleEscapeAction)',
                desc: 'Action for pressing Escape twice with an empty editor. tree opens the tree, fork forks, and none does nothing.',
            },
            treeFilterMode: {
                label: 'Initial tree filter (treeFilterMode)',
                desc: 'Initial filter used by /tree.',
            },
            defaultProjectTrust: {
                label: 'Default project trust (defaultProjectTrust)',
                desc: 'Behavior for projects whose trust is not decided. ask asks, always trusts, and never does not trust.',
            },
            defaultTools: {
                label: 'Default tools (defaultTools)',
                desc: 'Tools enabled at startup. Plain names replace the defaults (read, bash, edit, write), +name adds a tool, and -name removes one. An empty array disables all built-in tools.',
            },
            codemodeMode: {
                label: 'codemode presentation (codemode.mode)',
                desc: 'How tools are presented while the codemode tool is active. on adds a note on calling declared tools from scripts, and only makes tools reachable only through codemode.',
            },
            codemodeInlineBudget: {
                label: 'codemode declaration budget (codemode.inlineBudget)',
                desc: 'Estimated tokens (characters / 4) the codemode tool description may spend on tool declarations. Tools that do not fit are found with searchTools(). 0 lists only namespaces.',
            },
            sessionDir: {
                label: 'Session directory (sessionDir)',
                desc: 'Folder where sessions are stored. Relative paths resolve from the working folder, and PI_CODING_AGENT_SESSION_DIR and --session-dir take precedence. This app does not follow this setting.',
            },
            sessionShareDestination: {
                label: '/share destination (sessionShareDestination)',
                desc: 'Destination used by /share. auto uses Radius when authenticated and otherwise a GitHub gist, gist always uses a gist, and radius uses only Radius.',
            },
            compactionEnabled: {
                label: 'Automatic compaction (compaction.enabled)',
                desc: 'Compacts the conversation automatically.',
            },
            compactionReserveTokens: {
                label: 'Compaction threshold (compaction.reserveTokens)',
                desc: 'Automatic compaction starts when free context tokens fall below this number.',
            },
            compactionKeepRecentTokens: {
                label: 'Recent tokens kept (compaction.keepRecentTokens)',
                desc: 'Number of recent tokens kept without summarization.',
            },
            compactionModelOverrides: {
                label: 'Per-model compaction settings (compaction.modelOverrides)',
                desc: 'Compaction token settings per model, keyed by provider/modelId.',
            },
            branchSummaryReserveTokens: {
                label: 'Summary reserve tokens (branchSummary.reserveTokens)',
                desc: 'Tokens reserved when summarizing branch history.',
            },
            branchSummarySkipPrompt: {
                label: 'Skip summary prompt (branchSummary.skipPrompt)',
                desc: 'Skips the branch-summary prompt and defaults to no summary.',
            },
            theme: {
                label: 'Theme (theme)',
                desc: 'Built-in theme (system derives colors from the terminal theme) or the name of a custom theme.',
            },
            quietStartup: {
                label: 'Quiet startup (quietStartup)',
                desc: 'Startup header and loaded-resource listing. When unset, they are shown.',
                choice: {
                    false: 'Show (false)',
                    header: 'Show only the header ("header")',
                    true: 'Hide (true)',
                },
            },
            tuiMode: {
                label: 'Screen mode (tuiMode)',
                desc: 'Interactive terminal UI mode. regular is the normal view and fullscreen is the full-screen view.',
            },
            fullscreenExitOutput: {
                label: 'Fullscreen exit output (fullscreenExitOutput)',
                desc: 'Output printed when fullscreen mode exits. transcript prints the conversation and resume-hint prints a hint for resuming.',
            },
            fullscreenScrollbar: {
                label: 'Fullscreen scrollbar (fullscreenScrollbar)',
                desc: 'Scrollbar behavior for the transcript in fullscreen mode.',
            },
            fullscreenCopyOnSelect: {
                label: 'Copy on select (fullscreenCopyOnSelect)',
                desc: 'Copies selected text automatically in fullscreen mode.',
            },
            fullscreenWheelScrollLines: {
                label: 'Wheel scroll lines (fullscreenWheelScrollLines)',
                desc: 'Lines per mouse-wheel event in fullscreen mode, a number from 1 to 100 or "auto".',
            },
            editorPaddingX: {
                label: 'Editor horizontal padding (editorPaddingX)',
                desc: 'Horizontal editor padding (0 to 3 cells).',
            },
            outputPad: {
                label: 'Transcript horizontal padding (outputPad)',
                desc: 'Horizontal padding for messages, tool output, ! command output, and summary blocks.',
                choice: {
                    zero: '0',
                    one: '1',
                },
            },
            autocompleteMaxVisible: {
                label: 'Visible autocomplete entries (autocompleteMaxVisible)',
                desc: 'Number of autocomplete entries shown (3 to 20).',
            },
            showHardwareCursor: {
                label: 'Terminal cursor (showHardwareCursor)',
                desc: "Uses the terminal cursor instead of pi's drawn cursor. When unset, PI_HARDWARE_CURSOR=1 enables it.",
            },
            terminalShowImages: {
                label: 'Show images (terminal.showImages)',
                desc: 'Displays inline images when the terminal supports them.',
            },
            terminalImageWidthCells: {
                label: 'Image width (terminal.imageWidthCells)',
                desc: 'Preferred inline image width in terminal cells.',
            },
            terminalClearOnShrink: {
                label: 'Clear on shrink (terminal.clearOnShrink)',
                desc: 'Clears empty rows when rendered content shrinks. When unset, PI_CLEAR_ON_SHRINK=1 enables it.',
            },
            terminalShowTerminalProgress: {
                label: 'Tab progress (terminal.showTerminalProgress)',
                desc: 'Shows OSC 9;4 progress in the terminal tab.',
            },
            terminalHyperlinks: {
                label: 'Hyperlinks (terminal.hyperlinks)',
                desc: 'Overrides OSC 8 hyperlink detection.',
                choice: {
                    auto: 'Detect automatically ("auto")',
                    true: 'Use (true)',
                    false: 'Do not use (false)',
                },
            },
            terminalImages: {
                label: 'Image protocol (terminal.images)',
                desc: 'Overrides inline-image protocol detection.',
                choice: {
                    auto: 'Detect automatically ("auto")',
                    kitty: 'kitty ("kitty")',
                    iterm2: 'iTerm2 ("iterm2")',
                    false: 'Do not use (false)',
                },
            },
            terminalTrueColor: {
                label: 'True color (terminal.trueColor)',
                desc: 'Overrides true-color detection.',
                choice: {
                    auto: 'Detect automatically ("auto")',
                    true: 'Use (true)',
                    false: 'Do not use (false)',
                },
            },
            imagesAutoResize: {
                label: 'Resize images (images.autoResize)',
                desc: 'Resizes images to at most 2000 by 2000 pixels before sending them to a model.',
            },
            imagesBlockImages: {
                label: 'Block images (images.blockImages)',
                desc: 'Prevents images from being sent to models.',
            },
            markdownCodeBlockIndent: {
                label: 'Code block indent (markdown.codeBlockIndent)',
                desc: 'Prefix used to indent rendered code blocks. When unset, two spaces are used.',
            },
            markdownMermaid: {
                label: 'Mermaid rendering (markdown.mermaid)',
                desc: 'Mermaid diagram rendering. streaming renders while the response streams, final renders after it completes, and off disables rendering.',
            },
            transport: {
                label: 'Transport (transport)',
                desc: 'Preferred transport for AI providers that support multiple transports.',
            },
            httpProxy: {
                label: 'HTTP proxy (httpProxy)',
                desc: 'Proxy URL applied as HTTP_PROXY and HTTPS_PROXY for HTTP clients managed by pi.',
            },
            httpIdleTimeoutMs: {
                label: 'HTTP idle timeout (httpIdleTimeoutMs)',
                desc: 'HTTP header and body idle timeout in milliseconds. 0 disables it.',
            },
            websocketConnectTimeoutMs: {
                label: 'WebSocket connect timeout (websocketConnectTimeoutMs)',
                desc: 'WebSocket connection timeout in milliseconds. 0 disables it.',
            },
            retryEnabled: {
                label: 'Automatic retry (retry.enabled)',
                desc: 'Retries transient failures automatically at the agent level.',
            },
            retryMaxRetries: {
                label: 'Retry attempts (retry.maxRetries)',
                desc: 'Maximum agent-level retry attempts.',
            },
            retryBaseDelayMs: {
                label: 'Initial retry delay (retry.baseDelayMs)',
                desc: 'Initial exponential-backoff delay in milliseconds.',
            },
            retryMaxAgentDelayMs: {
                label: 'Maximum retry delay (retry.maxAgentDelayMs)',
                desc: 'Maximum agent-level retry delay in milliseconds.',
            },
            retryProviderTimeoutMs: {
                label: 'Provider timeout (retry.provider.timeoutMs)',
                desc: 'Provider request timeout in milliseconds. When unset, the httpIdleTimeoutMs value is used.',
            },
            retryProviderMaxRetries: {
                label: 'Provider retry attempts (retry.provider.maxRetries)',
                desc: 'Provider-level retry attempts. Increase it only when needed, because provider retries delay how pi handles quota and usage-limit errors.',
            },
            retryProviderMaxRetryDelayMs: {
                label: 'Server-requested delay limit (retry.provider.maxRetryDelayMs)',
                desc: 'Maximum server-requested retry delay in milliseconds. 0 removes the limit.',
            },
            shellPath: {
                label: 'Shell (shellPath)',
                desc: 'Path of the shell executable used to run commands. A leading ~ is supported. When unset, the platform default is used.',
            },
            shellCommandPrefix: {
                label: 'Command prefix (shellCommandPrefix)',
                desc: 'Prefix prepended to every shell command.',
            },
            npmCommand: {
                label: 'npm command (npmCommand)',
                desc: 'Command and arguments used for npm package lookup and installation. When unset, npm is used.',
            },
            selfUpdateCommand: {
                label: 'pi update command (selfUpdateCommand)',
                desc: 'Command and arguments pi update runs to update pi itself, with {packageName}, {version}, and {installSpec} placeholders. PI_SELF_UPDATE_COMMAND takes precedence.',
            },
            packages: {
                label: 'Packages (packages)',
                desc: 'npm, git, or local pi package sources. Change them in the Plugin Manager or by direct edit.',
            },
            extensions: {
                label: 'Extensions (extensions)',
                desc: 'Extension files or folders to load, and entries that stop loading.',
            },
            skills: {
                label: 'Skills (skills)',
                desc: 'Skill files or folders to load, and entries that stop loading.',
            },
            prompts: {
                label: 'Prompt templates (prompts)',
                desc: 'Prompt-template files or folders to load, and entries that stop loading.',
            },
            themes: {
                label: 'Theme files (themes)',
                desc: 'Theme files or folders to load.',
            },
            enableSkillCommands: {
                label: 'Skill commands (enableSkillCommands)',
                desc: 'Registers skills as /skill:name commands.',
            },
            collapseChangelog: {
                label: 'Condensed changelog (collapseChangelog)',
                desc: 'Shows a condensed changelog after an update, with one line per extension package.',
            },
            enableAnalytics: {
                label: 'Analytics sharing (enableAnalytics)',
                desc: 'Opts in to analytics data sharing. Currently used only by the experimental first-run setup.',
            },
            warningsAnthropicExtraUsage: {
                label: 'Anthropic extra usage warning (warnings.anthropicExtraUsage)',
                desc: 'Warns when Anthropic subscription authentication may use paid extra usage.',
            },
        },
    },
    cleanup: {
        title: 'pi Cleanup',
        description:
            'Delete pi sessions, trust records, caches, logs, crash records, old versions, and temporary files. Sessions are handled only in the default location ~/.pi/agent/sessions; another location set with sessionDir in settings.json or elsewhere is not handled. Log contents are not shown.',
        wslSection: 'WSL: {{distro}}',
        noCandidates: 'No cleanup targets found',
        name: 'Item',
        descriptionColumn: 'Description',
        files: 'Files',
        size: 'Size',
        deleteSelected: 'Delete selected',
        confirmTitle: 'Confirm cleanup',
        confirmBody: 'Delete {{count}} selected item(s). This cannot be undone.',
        cancel: 'Cancel',
        deleteSuccess: 'Cleanup completed',
        deleteError: 'Cleanup failed',
        confirmWarning: {
            sessions:
                'Deletes the sessions of the selected paths. They can no longer be opened with /resume or --continue, and sessions forked from them lose their link to the original. If you delete the session of a running pi, pi cannot save the rest of the conversation or writes it to a file that cannot be opened.',
            trustRecords:
                'For a folder whose record is deleted, pi decides trust from the record of the nearest parent folder. If a parent folder is trusted, deleting a "do not trust" record makes the folder trusted without asking. If no parent folder has a record either, pi follows defaultProjectTrust in settings.json; by default, it asks again next time in folders that have project settings or resources.',
        },
        notice: {
            sessionDir:
                'sessionDir in settings.json ({{path}}) makes pi save new sessions in that location. This row handles only the sessions in the default location ~/.pi/agent/sessions.',
        },
        item: {
            sessions: {
                label: 'Sessions',
                desc: 'Session records per working directory path. Once deleted, they cannot be resumed. Files whose path cannot be read and empty folders are grouped into path-unknown rows.',
            },
            'trust-records': {
                label: 'Trust records',
                desc: 'Your answers on whether to trust project folders. Once deleted, trust follows the record of a parent folder or the default setting.',
            },
            'tmp-extensions': {
                label: 'Temporary packages',
                desc: 'Cache of packages given with -e. Fetched again when needed.',
            },
            'models-store': {
                label: 'Model lists',
                desc: 'Model lists fetched from providers. Until the next fetch, pi uses the lists bundled with it.',
            },
            'mcp-log': {
                label: 'MCP log',
                desc: 'Records sent by MCP servers. Deleting them does not affect how pi works.',
            },
            'mcp-log-old': {
                label: 'Old MCP log',
                desc: 'The previous records, switched out when the log grew large. Deleting them does not affect how pi works.',
            },
            'debug-log': {
                label: 'Debug output',
                desc: 'Screen contents and all messages of the conversation, written by /debug. Deleting it does not affect how pi works.',
            },
            'tui-crash-log': {
                label: 'Rendering error record',
                desc: 'Record of the screen when rendering stopped. It includes conversation content. Deleting it does not affect how pi works.',
            },
            'tui-debug-log': {
                label: 'Redraw records',
                desc: 'Records written when PI_TUI_DEBUG_REDRAW=1 is set. Deleting them does not affect how pi works.',
            },
            crashes: {
                label: 'Crash records',
                desc: 'The last 5 crash records. Once deleted, pi does not report the crashes at the next start.',
            },
            'old-releases': {
                label: 'Old pi versions',
                desc: 'Left over after updates. The current version is kept.',
            },
            'update-staging': {
                label: 'Update temporary files',
                desc: 'Left over from updates that stopped partway. Installed versions are not affected.',
            },
            'temp-files': {
                label: 'Temporary files',
                desc: 'Full output of long commands, pasted images, files from sharing or editing in progress, and more. Once deleted, past sessions can no longer open them.',
            },
        },
    },
};
