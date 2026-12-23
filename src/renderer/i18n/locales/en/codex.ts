export default {
    codexMcp: {
        title: 'Codex MCP Management',
        wslSection: 'WSL: {{distro}}',
        notFound: '~/.codex/config.toml was not found in this environment',
        configPath: 'Config',
        disabledConfigPath: 'Disabled',
        enabledServers: 'Enabled MCP servers',
        disabledServers: 'Disabled MCP servers',
        noServers: 'No MCP servers registered',
        serverName: 'Server name',
        command: 'Command',
        args: 'Args',
        actions: 'Actions',
        enable: 'Enable',
        disable: 'Disable',
        dragToReorder: 'Drag to reorder',
    },
    cleanup: {
        title: 'Codex Cleanup',
        description:
            'Delete Codex sessions, history, caches, temporary files, and logs, plus old versions left behind by updates (locations are relative to ~/.codex). Besides reclaiming disk space, this can improve performance and clear stale state that makes Codex behave unexpectedly.',
        wslSection: 'WSL: {{distro}}',
        deleteSelected: 'Delete selected',
        cancel: 'Cancel',
        confirmTitle: 'Confirm cleanup',
        confirmBody: 'Delete the {{count}} selected item(s). This cannot be undone. Continue?',
        reclaimable: '{{count}} selected, reclaimable {{size}}',
        noCandidates: 'No cleanup targets found',
        deleteSuccess: 'Cleanup completed',
        deleteError: 'Failed to delete some items',
        columnName: 'Item',
        columnDescription: 'Description',
        columnFiles: 'Files',
        columnSize: 'Size',
        view: {
            label: 'View',
            date: 'Date',
            project: 'Project',
        },
        threadCount: 'Threads {{count}}',
        lastUpdated: 'Last updated {{date}}',
        confirmWarning: {
            sessions:
                'Deletes the selected sessions and the subagent and side chat sessions created from them. This removes session files, database rows, matching session names and input history, generated images, visualization output, hook output, shell snapshots, and work files.',
            sessionsNoDb:
                'Deletes the selected sessions and the subagent and side chat sessions created from them. This removes session files, matching session names and input history, generated images, visualization output, hook output, shell snapshots, and work files. In this environment the database rows remain.',
            sessionProjects:
                'Deletes the sessions in the selected paths and the subagent and side chat sessions created from them. This removes session files, database rows, matching session names and input history, generated images, visualization output, hook output, shell snapshots, and work files.',
            projectRecords:
                'Deletes the trust record. The trust prompt may appear again the next time you open the folder. Deleting an untrusted record also removes the explicit refusal, and the project AGENTS.md is read.',
        },
        dir: {
            sessions: 'Sessions',
            archivedSessions: 'Archived sessions',
            sessionProjects: 'Sessions',
            projectRecords: 'Project records',
            history: 'Input history',
            sessionIndex: 'Session names',
            shellSnapshots: 'Shell snapshots',
            generatedImages: 'Generated images',
            attachments: 'Session attachments',
            voiceHistory: 'Voice input history',
            usageCounts: 'Command usage counts',
            runRecords: 'Started process records',
            threadLeftovers: 'Unmatched session files',
            cache: 'Cache',
            modelsCache: 'Model information cache',
            skillCatalogCache: 'Skill list cache',
            curatedPlugins: 'Official plugin catalog',
            pluginsSyncTemp: 'Plugin sync leftovers',
            pluginInstallTemp: 'Plugin install leftovers',
            packageInstallTemp: 'Codex install leftovers',
            tmpArg0: 'Helper command folders',
            clipboardTemp: 'Pasted image leftovers',
            globalStateTemp: 'Unfinished state files',
            sandboxCwd: 'Sandbox work folder links',
            log: 'Logs',
            daemonLogs: 'Background server logs',
            sandboxLogs: 'Sandbox logs',
            feedback: 'Diagnostic data',
            dbBackups: 'Set-aside databases',
            standaloneOldReleases: 'Old Codex versions',
            daemonOldReleases: 'Old background server versions',
            runtimeOldReleases: 'Old bundled runtimes',
            sandboxBinOld: 'Old sandbox versions',
            databaseFreeSpace: 'Free space in databases',
        },
        desc: {
            sessions:
                'Records of past sessions. Once deleted, they cannot be resumed. Subagent and side chat sessions, generated images, and more are deleted too.',
            archivedSessions:
                'Records of sessions moved out of the list. Once deleted, they cannot be resumed. Subagent and side chat sessions, generated images, and more are deleted too.',
            sessionProjects:
                'Session records per workspace path, including archived ones. Once deleted, they cannot be resumed. Subagent and side chat sessions, generated images, and more are deleted too.',
            projectRecords:
                'Trust decisions for each folder. Once deleted, the trust prompt may appear again the next time you open the folder.',
            history: 'Messages you entered. Once deleted, the Up key no longer recalls them.',
            sessionIndex: 'Names given to sessions. Once deleted, named sessions may go back to their original titles.',
            shellSnapshots: 'Copies of shell settings used to run commands. Recreated when needed.',
            generatedImages: 'Images made by Codex. Once deleted, sessions can no longer open them.',
            attachments:
                'Long text pasted into sessions, approved plans, and similar. Once deleted, those sessions can no longer read them.',
            voiceHistory:
                'Recordings of voice input and the text made from them. Once deleted, past voice input can no longer be read back.',
            usageCounts: 'How often slash commands and mentions were used. Once deleted, counting starts over.',
            runRecords:
                'Records of processes started by the Codex desktop app. If you delete them while a process is running, Codex may no longer be able to stop it.',
            threadLeftovers:
                'Charts, hook output, locks, and more whose session is gone. They can belong to a session that has just started. Deleting them does not affect other sessions.',
            cache: 'Fetched data such as the plugin list and app information. Fetched again when needed.',
            modelsCache: 'The list of available models. Fetched again when needed.',
            skillCatalogCache: 'The list of skills that can be added. Fetched again when needed.',
            curatedPlugins:
                'Data fetched from the official marketplace. Installed plugins remain, and it is fetched again when needed.',
            pluginsSyncTemp: 'Left partway through a sync. Installed plugins are not affected.',
            pluginInstallTemp: 'Left partway through an install or update. Installed plugins are not affected.',
            packageInstallTemp: 'Left partway through an install or update. Installed versions are not affected.',
            tmpArg0:
                'Entry points for apply_patch and similar, created at each start. Deleting them while Codex is running may make them unavailable in sessions in progress.',
            clipboardTemp:
                'Copies of images pasted into the input box that were not removed. If an image has not been sent yet, paste it again.',
            globalStateTemp: 'Left partway through saving the app state. The current state is not affected.',
            sandboxCwd:
                'Links the Windows sandbox made to work folders. Only the links are removed; the folders they point to remain.',
            log: 'Records of what Codex did. Deleting them does not affect how it works.',
            daemonLogs:
                'Errors from the background server and its updater. Deleting them does not affect how they work.',
            sandboxLogs: 'Records of Windows sandbox activity and setup. Deleting them does not affect how it works.',
            feedback: 'ZIP files saved for reporting problems. Deleting them does not affect how Codex works.',
            dbBackups:
                'Original files kept when a damaged database was rebuilt. Once deleted, their contents cannot be recovered.',
            standaloneOldReleases: 'Left by updates. The current version and the latest version remain.',
            daemonOldReleases: 'Left by updates. The current version and the latest version remain.',
            runtimeOldReleases: 'Node.js and other runtimes used by plugins, left by updates. The current one remains.',
            sandboxBinOld: 'Executables for the Windows sandbox, left by updates. The latest one remains.',
            databaseFreeSpace:
                'Unused space that stays in database files after deletion. The files are compacted to make them smaller. Databases in use cannot be compacted.',
        },
        other: {
            sectionTitle: 'Other tools',
            registered: '{{count}} registered',
            columnMetric: 'Status',
            label: {
                serenaProjects: 'Serena projects',
                serenaLogs: 'Serena logs',
            },
            desc: {
                serenaProjects: 'Empties the list. Project files are not deleted.',
                serenaLogs: 'Records of its activity. Deleting them does not affect how it works.',
            },
        },
    },
    assetManager: {
        title: 'Codex Agent / Skill Management',
        description:
            'List your Codex custom agents and skills, download selected ones together as a ZIP, or upload a ZIP/file to import them.',
        wslSection: 'WSL: {{distro}}',
        tabAgents: 'Agents',
        tabSkills: 'Skills',
        col: {
            name: 'Name',
            description: 'Description',
            model: 'Model',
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
        deleteNestedNotice: 'Deleting a skill folder also deletes the skills nested inside it: {{names}}',
        deleteSuccess: 'Deleted {{count}} item(s)',
        deletePartial: 'Some items could not be deleted because they are in use',
        deleteError: 'Failed to delete the selected items',
        noEntries: 'No data available',
        unavailable: 'The files of this environment cannot be reached.',
        downloadSuccess: 'Archive saved',
        downloadError: 'Failed to create the archive',
        uploadSuccess: 'Imported {{count}} item(s)',
        uploadError: 'Upload failed',
        invalidArchive: 'This archive cannot be imported. It may be damaged or contain nothing to import.',
        overwriteConfirmTitle: 'Overwrite items with the same name?',
        overwriteConfirmBody:
            'The following {{count}} item(s) already exist and will be replaced: {{names}}. Continue?',
        importOfficial: 'Import official skills',
        importOfficialTitle: 'Import official skills',
        importOfficialDesc:
            'Skills from the official OpenAI repository (openai/skills). Existing skills with the same name will be replaced.',
        import: 'Import',
        gitRequired: 'This feature requires git to be installed',
        officialImportSuccess: 'Imported {{count}} official skill(s)',
        officialImportError: 'Failed to import official skills',
        officialListError: 'Failed to fetch official skills',
        repoUpdating: 'Updating the official repository...',
        mdNoName: 'Could not read the name from SKILL.md',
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
                'no-entry-file': 'Not loaded: no definition file or dot-prefixed name',
                'link-folder': 'Folder link',
                'link-loop': 'Not read: folder already listed',
                'refused-name': 'Cannot be managed: unsafe name',
            },
            statusHint: {
                'dangling-link':
                    'The link points to a path that does not exist, so the CLI does not load it. Deleting it removes only the link.',
                'no-entry-file':
                    'The CLI does not load this folder because it has no definition file or its name starts with a dot.',
                'link-folder': 'This link points to a folder. Deleting it removes only the link.',
                'link-loop':
                    'This link points to a folder that was already read, so its contents are not listed again. Deleting it removes only the link.',
                'refused-name':
                    'This name could point to a different location, so it cannot be viewed, downloaded, or deleted here. Rename it outside this app.',
            },
        },
        kindWarnTitle: 'The type may not match',
        kindWarnContinue: 'Import anyway',
        kindWarn: {
            'agents-into-skills':
                'This archive has .toml files but no SKILL.md, so it may be agents. Import it as skills?',
            'skillmd-into-agents': 'This file is a SKILL.md, so it may be a skill. Import it as an agent?',
        },
    },
    profile: {
        tab: {
            settings: 'Settings',
            hooks: 'Hooks',
            statusLine: 'Status Line',
            externalCommands: 'External commands',
            permissions: 'Permissions',
            instructions: 'Instructions',
        },
        hooks: {
            savedNote: 'Saved. It does not run until you trust it in Codex (see /hooks).',
        },
        externalCommands: {
            environmentsTitle: 'environments.toml',
        },
        permissions: {
            rulesTitle: 'Rule files',
        },
        instructions: {
            variants: '{{names}} also exist with only different letter case, but Codex does not read them.',
        },
    },
    settings: {
        title: 'Codex Settings',
        description:
            'Edit Codex settings, hooks, permissions, instruction files, and more. The main settings file is ~/.codex/config.toml.',
        wslSection: 'WSL: {{distro}}',
        colItem: 'Item',
        colValue: 'Value',
        directEdit: 'Direct edit',
        directEditTitle: 'Edit config.toml directly',
        directEditDesc: 'Saving overwrites the entire file with this content.',
        save: 'Save',
        cancel: 'Cancel',
        unset: 'Unset',
        unsetWithDefault: 'Unset (default: {{default}})',
        enabled: 'Enabled',
        disabled: 'Disabled',
        unknownValue: '{{value}} (saved value; not in current suggestions)',
        directEditValue: 'Edit the file directly',
        saveSuccess: 'Settings saved',
        saveError: 'Failed to save settings',
        readError: 'Failed to read settings',
        invalidToml: 'The TOML syntax is invalid',
        invalidExisting: 'The existing config.toml is broken and cannot be saved. Fix it via direct edit.',
        verifyFailed:
            'Verification of the edit result failed, so saving was aborted. The file is unchanged. Change this item via direct edit.',
        unavailable: 'The settings for this environment cannot be accessed.',
        group: {
            model: 'Model',
            security: 'Security & behavior',
            display: 'Display',
            data: 'Data',
            features: 'Agents & features',
        },
        field: {
            model: {
                label: 'Model (model)',
                desc: 'Model ID to use.',
            },
            reviewModel: {
                label: 'Review model (review_model)',
                desc: 'Model used by /review.',
            },
            modelProvider: {
                label: 'Model provider (model_provider)',
                desc: 'Provider used for model requests: a built-in ID or an ID defined in model_providers.',
            },
            modelReasoningEffort: {
                label: 'Reasoning effort (model_reasoning_effort)',
                desc: 'Reasoning level of the model. Higher levels reason more deeply and use more time and tokens.',
            },
            modelReasoningSummary: {
                label: 'Reasoning summary (model_reasoning_summary)',
                desc: 'Detail level of reasoning summaries. none turns them off.',
            },
            modelVerbosity: {
                label: 'Response verbosity (model_verbosity)',
                desc: 'Response length of GPT-5 models.',
            },
            modelContextWindow: {
                label: 'Context window (model_context_window)',
                desc: 'Context window size of the active model in tokens.',
            },
            planModeReasoningEffort: {
                label: 'Plan mode reasoning effort (plan_mode_reasoning_effort)',
                desc: 'Reasoning level used in Plan mode.',
            },
            modelAutoCompactTokenLimit: {
                label: 'Auto-compact token limit (model_auto_compact_token_limit)',
                desc: 'Token count that triggers automatic history compaction.',
            },
            modelAutoCompactTokenLimitScope: {
                label: 'Auto-compact token scope (model_auto_compact_token_limit_scope)',
                desc: 'What the limit counts: total is the full active context, body_after_prefix is the growth after the carried prefix.',
            },
            modelPostTurnCompactThresholdPercent: {
                label: 'Turn-end compaction threshold (model_post_turn_compact_threshold_percent)',
                desc: 'Percentage of the usable context window that triggers compaction after a final response. 0 turns it off.',
            },
            toolOutputTokenLimit: {
                label: 'Tool output token limit (tool_output_token_limit)',
                desc: 'Token budget for storing each tool output in history.',
            },
            modelCatalogJson: {
                label: 'Model catalog JSON (model_catalog_json)',
                desc: 'Path to a JSON model catalog loaded at startup.',
            },
            openAiBaseUrl: {
                label: 'OpenAI API URL (openai_base_url)',
                desc: 'Base URL of the built-in openai provider.',
            },
            ossProvider: {
                label: 'OSS provider (oss_provider)',
                desc: 'Local provider used for --oss sessions.',
            },
            serviceTier: {
                label: 'Service tier (service_tier)',
                desc: 'Service tier for new turns: default is Standard, fast is Fast mode, ultrafast is Ultrafast mode, and flex is the Flex tier.',
            },
            modelProviders: {
                label: 'Model provider definitions (model_providers.<id>)',
                desc: 'Endpoints, authentication, headers, and retry settings of custom model providers.',
            },
            modelProvidersBedrockAwsProfile: {
                label: 'Bedrock AWS profile (model_providers.amazon-bedrock.aws.profile)',
                desc: 'AWS profile name of the built-in amazon-bedrock provider.',
            },
            modelProvidersBedrockAwsRegion: {
                label: 'Bedrock AWS region (model_providers.amazon-bedrock.aws.region)',
                desc: 'AWS region of the built-in amazon-bedrock provider.',
            },
            modelProvidersGcpBaseUrl: {
                label: 'Vertex AI endpoint (model_providers.gcp.base_url)',
                desc: 'Google Cloud Vertex AI endpoint of the built-in gcp provider.',
            },
            modelProvidersGcpProjectId: {
                label: 'Vertex AI project (model_providers.gcp.project_id)',
                desc: 'Google Cloud project ID of the built-in gcp provider.',
            },
            modelProvidersGcpLocation: {
                label: 'Vertex AI location (model_providers.gcp.location)',
                desc: 'Google Cloud location of the built-in gcp provider.',
            },
            modelProvidersGcpCredentialFile: {
                label: 'Vertex AI credential file (model_providers.gcp.credential_file)',
                desc: 'Absolute path to the Application Default Credentials file of the built-in gcp provider.',
            },
            approvalPolicy: {
                label: 'Approval policy (approval_policy)',
                desc: 'When Codex pauses for approval before running commands: on-request, never, or a granular table per prompt category.',
            },
            sandboxMode: {
                label: 'Sandbox (sandbox_mode)',
                desc: 'Filesystem and network access of commands: read-only, workspace-write, or danger-full-access.',
            },
            webSearch: {
                label: 'Web search (web_search)',
                desc: 'Web search mode: disabled removes the tool, cached uses an OpenAI-maintained index, indexed gates external access through the index, and live retrieves live pages.',
            },
            allowLoginShell: {
                label: 'Allow login shell (allow_login_shell)',
                desc: 'Lets shell-based tools use a login shell.',
            },
            allowSymlinkedCodexHome: {
                label: 'Allow symlinks in CODEX_HOME (allow_symlinked_codex_home)',
                desc: 'Lets writable sandbox roots under $CODEX_HOME follow symlinks on macOS.',
            },
            approvalsReviewer: {
                label: 'Approval reviewer (approvals_reviewer)',
                desc: 'Who reviews eligible approval prompts: user is you, auto_review is the reviewer subagent.',
            },
            defaultPermissions: {
                label: 'Default permission profile (default_permissions)',
                desc: 'Permission profile applied to sandboxed tool calls: a built-in name or a name under [permissions].',
            },
            sandboxNetworkAccess: {
                label: 'Workspace network access (sandbox_workspace_write.network_access)',
                desc: 'Allows outbound network access inside the workspace-write sandbox.',
            },
            sandboxExcludeTmpdirEnvVar: {
                label: 'Exclude TMPDIR writes (sandbox_workspace_write.exclude_tmpdir_env_var)',
                desc: 'Excludes $TMPDIR from the writable roots of workspace-write mode.',
            },
            sandboxExcludeSlashTmp: {
                label: 'Exclude /tmp writes (sandbox_workspace_write.exclude_slash_tmp)',
                desc: 'Excludes /tmp from the writable roots of workspace-write mode.',
            },
            historyPersistence: {
                label: 'Session history (history.persistence)',
                desc: 'Whether transcripts are saved to history.jsonl: save-all saves them, none turns saving off.',
            },
            autoReviewTimeoutMs: {
                label: 'Auto-review timeout (auto_review.timeout_ms)',
                desc: 'Overall review budget in milliseconds, including setup and retries. 0 means no deadline.',
            },
            autoReviewConversationHistoryMaxOutputTokens: {
                label: 'Auto-review history output limit (auto_review.conversation_history_max_output_tokens)',
                desc: 'Maximum estimated tokens per response of the review history tools.',
            },
            autoReviewCircuitBreakAction: {
                label: 'Auto-review circuit-break action (auto_review.circuit_break_action)',
                desc: 'Form of circuit-breaker interruptions: default, or strict, which adds a structured error.',
            },
            autoReviewPolicy: {
                label: 'Auto-review policy (auto_review.policy)',
                desc: 'Local Markdown policy instructions for automatic review.',
            },
            autoReviewExtraPolicy: {
                label: 'Auto-review extra policy (auto_review.extra_policy)',
                desc: 'Additional local Markdown policy included alongside the main policy.',
            },
            autoReviewExperimentalPolicyTemplate: {
                label: 'Auto-review prompt template (auto_review.experimental_policy_template)',
                desc: 'Experimental full review prompt template containing the policy placeholder.',
            },
            autoReviewExperimentalConversationHistoryPrompt: {
                label: 'Auto-review history prompt (auto_review.experimental_conversation_history_prompt)',
                desc: 'Experimental replacement for the history-retrieval instructions.',
            },
            windowsSandbox: {
                label: 'Windows sandbox implementation (windows.sandbox)',
                desc: 'Native Windows sandbox implementation: mxc, elevated, or unelevated.',
            },
            windowsAllowMxc: {
                label: 'Allow MXC (windows.allow_mxc)',
                desc: 'Permits MXC on Windows, for both explicit and automatic selection.',
            },
            sandboxWritableRoots: {
                label: 'Additional writable roots (sandbox_workspace_write.writable_roots)',
                desc: 'Additional writable paths of workspace-write mode.',
            },
            permissionsProfiles: {
                label: 'Permission profiles (permissions.<name>)',
                desc: 'Filesystem, workspace-root, and network rules of named permission profiles.',
            },
            fileOpener: {
                label: 'File opener (file_opener)',
                desc: 'URI scheme used to open citations from Codex output.',
            },
            hideAgentReasoning: {
                label: 'Hide reasoning (hide_agent_reasoning)',
                desc: 'Hides reasoning events in the TUI and codex exec output.',
            },
            showRawAgentReasoning: {
                label: 'Show raw reasoning (show_raw_agent_reasoning)',
                desc: 'Shows raw reasoning content from the model.',
            },
            tuiAnimations: {
                label: 'TUI animations (tui.animations)',
                desc: 'Terminal animations such as the welcome screen, shimmer, and spinner.',
            },
            tuiEffectsEffort: {
                label: 'Effort animation (tui.effects.effort)',
                desc: 'Animates reasoning-effort changes in the composer and footer.',
            },
            tuiEffectsProgress: {
                label: 'Progress animation (tui.effects.progress)',
                desc: 'Animates activity bullets and loading spinners.',
            },
            tuiEffectsShimmer: {
                label: 'Shimmer effect (tui.effects.shimmer)',
                desc: 'Shimmers status and loading text.',
            },
            tuiEffectsStarfield: {
                label: 'Starfield animation (tui.effects.starfield)',
                desc: 'Animates the composer starfield.',
            },
            tuiEffectsTitle: {
                label: 'Title indicator (tui.effects.title)',
                desc: 'Blinks the terminal-title indicator for required user action.',
            },
            tuiEffectsWelcome: {
                label: 'Welcome animation (tui.effects.welcome)',
                desc: 'Animates the welcome artwork.',
            },
            tuiRenderingLists: {
                label: 'List rendering (tui.rendering.lists)',
                desc: 'Renders Markdown bullets and task-list markers as Unicode symbols.',
            },
            tuiRenderingMath: {
                label: 'Math rendering (tui.rendering.math)',
                desc: 'Renders math expressions in Unicode notation.',
            },
            tuiRenderingMermaid: {
                label: 'Mermaid rendering (tui.rendering.mermaid)',
                desc: 'Renders Mermaid code blocks as diagrams.',
            },
            tuiRenderingTables: {
                label: 'Table rendering (tui.rendering.tables)',
                desc: 'Renders pipe tables, including tables inside Markdown fences.',
            },
            tuiShowTooltips: {
                label: 'TUI tooltips (tui.show_tooltips)',
                desc: 'Shows onboarding tooltips on the welcome screen.',
            },
            tuiNotificationMethod: {
                label: 'Terminal notification method (tui.notification_method)',
                desc: 'How terminal notifications are sent: automatic, OSC 9, or the terminal bell.',
            },
            tuiNotificationCondition: {
                label: 'Terminal notification condition (tui.notification_condition)',
                desc: 'When notifications fire: only while the terminal is unfocused, or always.',
            },
            tuiAlternateScreen: {
                label: 'Alternate screen (tui.alternate_screen)',
                desc: 'TUI use of the alternate screen buffer: auto, always, or never.',
            },
            tuiFullscreenTranscript: {
                label: 'Fullscreen transcript (tui.fullscreen_transcript)',
                desc: 'Lets Codex own the fullscreen transcript, including scrolling, selection, and search.',
            },
            tuiRawOutputMode: {
                label: 'TUI raw output mode (tui.raw_output_mode)',
                desc: 'Starts the TUI in raw scrollback mode for copy-friendly terminal selection.',
            },
            tuiVimModeDefault: {
                label: 'TUI Vim mode default (tui.vim_mode_default)',
                desc: 'Starts the composer in Vim normal mode.',
            },
            tuiAutoRecap: {
                label: 'Automatic recaps (tui.auto_recap)',
                desc: 'Generates conversation recaps while the terminal is unfocused.',
            },
            tuiDisablePasteBurst: {
                label: 'Disable paste-burst detection (tui.disable_paste_burst)',
                desc: 'Turns off detection that treats a rapid burst of input as a paste.',
            },
            tuiShowServerVersionNotice: {
                label: 'Server version notices (tui.show_server_version_notice)',
                desc: 'Shows notices about version differences with the connected app server.',
            },
            tuiCopyOnSelect: {
                label: 'Copy on select (tui.copy_on_select)',
                desc: 'Copies selected text when the mouse button is released: auto follows the terminal, always copies every selection, and never leaves copying to an explicit action.',
            },
            tuiCopyOnSelectClearSelection: {
                label: 'Clear selection after copy (tui.copy_on_select_clear_selection)',
                desc: 'Deselects read-only transcript or footer text after Copy on select delivers it.',
            },
            tuiRightClickPaste: {
                label: 'Right-click paste (tui.right_click_paste)',
                desc: 'Right-click text paste in the fullscreen TUI: auto covers Windows, WSL, and Linux, on adds macOS, and off leaves it to the terminal.',
            },
            tuiMouseScrollSpeed: {
                label: 'Mouse scroll speed (tui.mouse_scroll_speed)',
                desc: 'Mouse wheel speed multiplier for transcript scrolling, based on one row per event.',
            },
            tuiQuestionEscBack: {
                label: 'Escape from questions (tui.question_esc_back)',
                desc: 'Returns from async questions to the composer with Escape, keeping the answer draft.',
            },
            tuiStatusLineUseColors: {
                label: 'Status line colors (tui.status_line_use_colors)',
                desc: 'Colors status line items with colors from the active syntax theme.',
            },
            tuiSessionPickerView: {
                label: 'Session picker layout (tui.session_picker_view)',
                desc: 'Layout of the resume and fork session picker: comfortable or dense.',
            },
            tuiTerminalResizeReflowMaxRows: {
                label: 'Resize replay row limit (tui.terminal_resize_reflow_max_rows)',
                desc: 'Most recent rendered rows kept when a terminal resize replays the transcript. 0 keeps all rows.',
            },
            tuiPet: {
                label: 'Terminal pet (tui.pet)',
                desc: 'Pet ID preselected in the terminal pet picker.',
            },
            tuiPetAnchor: {
                label: 'Terminal pet anchor (tui.pet_anchor)',
                desc: 'Vertical anchor of the pet: composer follows the composer, screen-bottom stays at the bottom of the terminal.',
            },
            noticeHideFullAccessWarning: {
                label: 'Hide full-access warning (notice.hide_full_access_warning)',
                desc: 'Hides the full-access warning prompt.',
            },
            noticeHideRateLimitModelNudge: {
                label: 'Hide rate-limit nudge (notice.hide_rate_limit_model_nudge)',
                desc: 'Hides the rate-limit reminder to switch models.',
            },
            noticeHideWorldWritableWarning: {
                label: 'Hide world-writable warning (notice.hide_world_writable_warning)',
                desc: 'Hides the Windows warning about world-writable directories.',
            },
            noticeHideGpt51MigrationPrompt: {
                label: 'Hide GPT-5.1 migration prompt (notice.hide_gpt5_1_migration_prompt)',
                desc: 'Hides the GPT-5.1 migration prompt.',
            },
            noticeModelMigrations: {
                label: 'Model migration state (notice.model_migrations)',
                desc: 'Acknowledged model migrations as old-to-new pairs.',
            },
            notify: {
                label: 'External notifier command (notify)',
                desc: 'Program and arguments invoked for notifications, with a JSON payload from Codex.',
            },
            tuiNotifications: {
                label: 'TUI notification events (tui.notifications)',
                desc: 'Desktop notifications from the TUI: on, off, or a list of event types.',
            },
            tuiStatusLine: {
                label: 'TUI status line (tui.status_line)',
                desc: 'Ordered item IDs shown in the footer status line.',
            },
            tuiTerminalTitle: {
                label: 'Terminal title (tui.terminal_title)',
                desc: 'Ordered item IDs shown in the terminal window or tab title.',
            },
            tuiPresets: {
                label: 'Presets (tui.presets.<digit>)',
                desc: 'Saved prompts or slash commands in the slots 0 through 9 of /presets.',
            },
            tuiResumeCwd: {
                label: 'Resume working directory (tui.resume_cwd)',
                desc: 'Working directory of resumed or forked sessions: current is your current directory, session is the one saved with the session.',
            },
            tuiTheme: {
                label: 'TUI theme (tui.theme)',
                desc: 'Syntax-highlighting theme: a built-in name or a custom theme in $CODEX_HOME/themes.',
            },
            projectDocMaxBytes: {
                label: 'Project instructions read limit (project_doc_max_bytes)',
                desc: 'Maximum total bytes of project instructions. 0 turns reading off.',
            },
            historyMaxBytes: {
                label: 'History size limit (history.max_bytes)',
                desc: 'Maximum history-file size in bytes. The oldest entries are dropped first.',
            },
            checkForUpdateOnStartup: {
                label: 'Check updates at startup (check_for_update_on_startup)',
                desc: 'Checks for Codex updates at startup.',
            },
            modelInstructionsFile: {
                label: 'Base instructions file (model_instructions_file)',
                desc: 'Path to a file that replaces the built-in base instructions.',
            },
            includePermissionsInstructions: {
                label: 'Permissions instructions (include_permissions_instructions)',
                desc: 'Injects the permissions instructions developer block.',
            },
            includeAppsInstructions: {
                label: 'Apps instructions (include_apps_instructions)',
                desc: 'Injects the apps instructions developer block.',
            },
            includeCollaborationModeInstructions: {
                label: 'Collaboration mode instructions (include_collaboration_mode_instructions)',
                desc: 'Injects the collaboration mode developer block.',
            },
            includeEnvironmentContext: {
                label: 'Environment context (include_environment_context)',
                desc: 'Injects the environment context user block.',
            },
            includeEnvironmentContextTime: {
                label: 'Environment context time (include_environment_context_time)',
                desc: 'Includes the current date and timezone in the environment context.',
            },
            developerInstructions: {
                label: 'Additional developer instructions (developer_instructions)',
                desc: 'Additional developer instructions injected into the session.',
            },
            compactPrompt: {
                label: 'Compact prompt (compact_prompt)',
                desc: 'Inline override of the history compaction prompt.',
            },
            experimentalCompactPromptFile: {
                label: 'Compact prompt file (experimental_compact_prompt_file)',
                desc: 'Path to a file with an experimental override of the compaction prompt.',
            },
            logDir: {
                label: 'Log directory (log_dir)',
                desc: 'Directory for log files and the plaintext TUI log, codex-tui.log.',
            },
            sqliteHome: {
                label: 'SQLite state directory (sqlite_home)',
                desc: 'Directory of the SQLite state database.',
            },
            backgroundTerminalMaxTimeout: {
                label: 'Background terminal wait limit (background_terminal_max_timeout)',
                desc: 'Maximum poll window in milliseconds for empty write_stdin polls.',
            },
            threadUnloadDelaySecs: {
                label: 'Thread unload delay (thread_unload_delay_secs)',
                desc: 'Seconds the app server waits before unloading an inactive thread with no subscribers. 0 unloads it immediately.',
            },
            analyticsEnabled: {
                label: 'Analytics (analytics.enabled)',
                desc: 'Analytics of this machine or profile, including the built-in Statsig metrics exporter.',
            },
            feedbackEnabled: {
                label: 'Feedback (feedback.enabled)',
                desc: 'Feedback submission through /feedback.',
            },
            cliAuthCredentialsStore: {
                label: 'Login credential store (cli_auth_credentials_store)',
                desc: 'Where CLI login credentials are kept: file, keyring, auto, or ephemeral, which is memory for the current process.',
            },
            chatgptBaseUrl: {
                label: 'ChatGPT login URL (chatgpt_base_url)',
                desc: 'Base URL of the ChatGPT login flow.',
            },
            forcedChatgptWorkspaceId: {
                label: 'Forced ChatGPT workspace (forced_chatgpt_workspace_id)',
                desc: 'Workspace IDs that ChatGPT login is limited to: one ID or an array.',
            },
            forcedLoginMethod: {
                label: 'Forced login method (forced_login_method)',
                desc: 'Authentication method Codex is limited to: chatgpt or api.',
            },
            mcpOauthCredentialsStore: {
                label: 'MCP OAuth credential store (mcp_oauth_credentials_store)',
                desc: 'Where MCP OAuth credentials are kept: auto, file, or keyring.',
            },
            mcpOauthCallbackPort: {
                label: 'MCP OAuth callback port (mcp_oauth_callback_port)',
                desc: 'Fixed port of the local callback server for MCP OAuth login.',
            },
            mcpOauthCallbackUrl: {
                label: 'MCP OAuth callback URL (mcp_oauth_callback_url)',
                desc: 'Base callback URL for MCP OAuth login, such as a devbox ingress URL.',
            },
            mcpOptionalStartupGraceMs: {
                label: 'Optional MCP startup wait (mcp_optional_startup_grace_ms)',
                desc: 'Shared wait in milliseconds for optional MCP servers while building the initial tool catalog. 0 waits for the startup_timeout_sec of each server.',
            },
            suppressUnstableFeaturesWarning: {
                label: 'Hide unstable-feature warning (suppress_unstable_features_warning)',
                desc: 'Hides the warning about under-development feature flags.',
            },
            shellEnvironmentInherit: {
                label: 'Shell environment inheritance (shell_environment_policy.inherit)',
                desc: 'Baseline of variables passed to subprocesses: all, core, or none.',
            },
            shellEnvironmentIgnoreDefaultExcludes: {
                label: 'Ignore automatic secret-name exclusions (shell_environment_policy.ignore_default_excludes)',
                desc: 'Keeps variables containing KEY, SECRET, or TOKEN before other filters run.',
            },
            shellEnvironmentExperimentalUseProfile: {
                label: 'Use shell profile (shell_environment_policy.experimental_use_profile)',
                desc: 'Uses the user shell profile when spawning subprocesses.',
            },
            otelEnvironment: {
                label: 'OpenTelemetry environment (otel.environment)',
                desc: 'Environment tag applied to emitted telemetry events.',
            },
            otelLogUserPrompt: {
                label: 'Export raw prompts (otel.log_user_prompt)',
                desc: 'Exports raw user prompts with OpenTelemetry logs.',
            },
            otelLogAgentResponses: {
                label: 'Export final responses (otel.log_agent_responses)',
                desc: 'Exports the final response text of the main agent and spawned subagents to the OTLP log exporter.',
            },
            otelLogGuardianAssessments: {
                label: 'Export approval reviews (otel.log_guardian_assessments)',
                desc: 'Exports completed automatic approval reviews to the OTLP log exporter.',
            },
            otelLogSseDeltas: {
                label: 'Log SSE deltas (otel.log_sse_deltas)',
                desc: 'Logs successful SSE events whose kind ends in .delta.',
            },
            otelToolResultMaxBytes: {
                label: 'Logged tool result limit (otel.tool_result.max_bytes)',
                desc: 'Maximum UTF-8 bytes of each tool result in logs.',
            },
            otelExporter: {
                label: 'Log exporter (otel.exporter)',
                desc: 'Destination of log events: none, or an OTLP/HTTP or OTLP/gRPC endpoint.',
            },
            otelTraceExporter: {
                label: 'Trace exporter (otel.trace_exporter)',
                desc: 'Destination of traces: none, or an OTLP/HTTP or OTLP/gRPC endpoint.',
            },
            otelMetricsExporter: {
                label: 'Metrics exporter (otel.metrics_exporter)',
                desc: 'Destination of metrics: none, statsig, or an OTLP/HTTP or OTLP/gRPC endpoint. statsig follows analytics.enabled.',
            },
            otelSpanAttributes: {
                label: 'Span attributes (otel.span_attributes)',
                desc: 'String attributes added to every exported trace span.',
            },
            otelTracestate: {
                label: 'Tracestate fields (otel.tracestate)',
                desc: 'Fields set on W3C tracestate members when propagating trace context.',
            },
            projectDocFallbackFilenames: {
                label: 'Instruction fallback filenames (project_doc_fallback_filenames)',
                desc: 'Ordered filenames tried in place of a missing AGENTS.md.',
            },
            projectRootMarkers: {
                label: 'Project root markers (project_root_markers)',
                desc: 'Filenames used to find the project root in parent directories.',
            },
            shellEnvironmentFilters: {
                label: 'Environment filters (shell_environment_policy.filters)',
                desc: 'Case-insensitive variable-name patterns mapped to include (allowlist) or exclude.',
            },
            shellEnvironmentSet: {
                label: 'Environment overrides (shell_environment_policy.set)',
                desc: 'Explicit variable values injected into subprocesses.',
            },
            projects: {
                label: 'Project trust settings (projects)',
                desc: 'Trust level of each project path: trusted or untrusted.',
            },
            agentsMaxConcurrentThreadsPerSession: {
                label: 'Concurrent agents (agents.max_concurrent_threads_per_session)',
                desc: 'Maximum spawned-agent threads open at once, excluding the primary thread.',
            },
            agentsMaxDepth: {
                label: 'Agent nesting depth (agents.max_depth)',
                desc: 'Maximum nesting depth of V1 agent threads.',
            },
            agentsInterruptMessage: {
                label: 'Record interrupt message (agents.interrupt_message)',
                desc: 'Records a model-visible message for an interrupted agent turn.',
            },
            agentsEnabled: {
                label: 'Enable multi-agent (agents.enabled)',
                desc: 'Enables the multi-agent tools.',
            },
            agentsDefaultSubagentModel: {
                label: 'Default subagent model (agents.default_subagent_model)',
                desc: 'Default model of spawned subagents.',
            },
            agentsDefaultSubagentReasoningEffort: {
                label: 'Default subagent effort (agents.default_subagent_reasoning_effort)',
                desc: 'Default reasoning effort of spawned subagents.',
            },
            featuresGoals: {
                label: 'Goals (features.goals)',
                desc: 'Enables persisted goals and automatic continuation.',
            },
            goalsMaxGoalTokenBudget: {
                label: 'Goal token budget limit (goals.max_goal_token_budget)',
                desc: 'Default token budget of new goals and the maximum budget of a goal.',
            },
            featuresHooks: {
                label: 'Lifecycle hooks (features.hooks)',
                desc: 'Loads lifecycle hooks from hooks.json or inline [hooks].',
            },
            featuresFastMode: {
                label: 'Fast mode (features.fast_mode)',
                desc: 'Enables Fast mode controls advertised by the active model.',
            },
            featuresUltrafastMode: {
                label: 'Ultrafast mode (features.ultrafast_mode)',
                desc: 'Enables Ultrafast mode controls.',
            },
            featuresMemories: {
                label: 'Memories (features.memories)',
                desc: 'Enables Memories, which carry useful context across chats.',
            },
            memoriesGenerate: {
                label: 'Generate memories (memories.generate_memories)',
                desc: 'Stores newly created threads as memory-generation inputs.',
            },
            memoriesUse: {
                label: 'Use memories (memories.use_memories)',
                desc: 'Injects existing memories into future sessions.',
            },
            memoriesVersion: {
                label: 'Memory store (memories.version)',
                desc: 'Local memory store: v1 or v2.',
            },
            memoriesDualWrite: {
                label: 'Memory dual write (memories.dual_write)',
                desc: 'Generates both stores while reading v1.',
            },
            memoriesDisableOnExternalContext: {
                label: 'Skip external-context memories (memories.disable_on_external_context)',
                desc: 'Keeps threads that used external context, such as MCP, web search, or tool search, out of memory generation.',
            },
            memoriesDedicatedTools: {
                label: 'Dedicated memory tools (memories.dedicated_tools)',
                desc: 'Exposes dedicated memory tools through the extension tool surface.',
            },
            memoriesMinRateLimitRemainingPercent: {
                label: 'Memory rate-limit threshold (memories.min_rate_limit_remaining_percent)',
                desc: 'Minimum remaining percentage of Codex rate-limit windows for memory generation to start.',
            },
            memoriesExtractModel: {
                label: 'Memory extraction model (memories.extract_model)',
                desc: 'Model for per-thread memory extraction.',
            },
            memoriesConsolidationModel: {
                label: 'Memory consolidation model (memories.consolidation_model)',
                desc: 'Model for global memory consolidation.',
            },
            memoriesConsolidationServiceTier: {
                label: 'Memory consolidation service tier (memories.consolidation_service_tier)',
                desc: 'Service tier for global memory consolidation. default is Standard.',
            },
            featuresMultiAgent: {
                label: 'Multi-agent (features.multi_agent)',
                desc: 'Enables subagent collaboration tools such as spawn_agent and wait_agent.',
            },
            featuresRemotePlugin: {
                label: 'Remote plugins (features.remote_plugin)',
                desc: 'Enables the remote plugin catalog.',
            },
            featuresPlugins: {
                label: 'Plugins (features.plugins)',
                desc: 'Enables plugins.',
            },
            featuresShellSnapshot: {
                label: 'Shell environment snapshot (features.shell_snapshot)',
                desc: 'Snapshots the shell environment to speed up repeated commands.',
            },
            featuresShellTool: {
                label: 'Shell tool (features.shell_tool)',
                desc: 'Enables command execution tools.',
            },
            featuresApps: {
                label: 'App connectors (features.apps)',
                desc: 'Enables app and connector integrations.',
            },
            featuresNetworkProxy: {
                label: 'Sandbox network proxy (features.network_proxy)',
                desc: 'Network proxy for sandboxed commands: on, off, or a table with policy options such as domains.',
            },
            featuresRespectSystemProxy: {
                label: 'System proxy (features.respect_system_proxy)',
                desc: 'Uses macOS or Windows system proxy settings for Codex requests.',
            },
            featuresSystemProxyFallback: {
                label: 'System proxy fallback (features.system_proxy_fallback)',
                desc: 'Retries sign-in and cloud-configuration requests through the system proxy after a connection failure.',
            },
            featuresEnableRequestCompression: {
                label: 'Request compression (features.enable_request_compression)',
                desc: 'Compresses streaming request bodies with zstd.',
            },
            featuresSkillMcpDependencyInstall: {
                label: 'Install skill MCP dependencies (features.skill_mcp_dependency_install)',
                desc: 'Prompts for and installs missing MCP dependencies of skills.',
            },
            featuresPreventIdleSleep: {
                label: 'Prevent sleep while running (features.prevent_idle_sleep)',
                desc: 'Keeps the machine awake while a turn is running.',
            },
            featuresPreferMxc: {
                label: 'Prefer MXC (features.prefer_mxc)',
                desc: 'Prefers MXC for local Windows execution, with windows.sandbox as the fallback.',
            },
            featuresViewImage: {
                label: 'Image viewing tool (features.view_image)',
                desc: 'Enables the built-in view_image tool for opening local images.',
            },
            featuresRequestPermissionsTool: {
                label: 'Request permissions tool (features.request_permissions_tool)',
                desc: 'Exposes the built-in request_permissions tool.',
            },
            featuresGcpSetupWizard: {
                label: 'Vertex AI setup (features.gcp_setup_wizard)',
                desc: 'Offers Google Cloud Vertex AI setup during TUI sign-in.',
            },
            featuresApiKeyModelDiscovery: {
                label: 'API-key model discovery (features.api_key_model_discovery)',
                desc: 'Discovers model catalogs for OpenAI API-key authentication.',
            },
            featuresLoginShellPackagePath: {
                label: 'Bundled tools in login shells (features.login_shell_package_path)',
                desc: 'Keeps bundled tools such as ripgrep on PATH after login shell startup resets it.',
            },
            featuresAnalyticsPlanHistory: {
                label: 'Analytics plan history (features.analytics_plan_history)',
                desc: 'Shows five-hour and weekly allowance history for consumer accounts in /analytics.',
            },
            featuresDaemonAutoStart: {
                label: 'Daemon auto start (features.daemon_auto_start)',
                desc: 'Starts the background server of the CLI automatically.',
            },
            featuresCliDaybreak: {
                label: 'Daybreak in the CLI (features.cli_daybreak)',
                desc: 'Enables Daybreak controls and automatic access-program selection in CLI clients.',
            },
            daybreak: {
                label: 'Daybreak (daybreak)',
                desc: 'Default Daybreak preference for new threads and non-interactive turns.',
            },
            featuresToolRegistryErrorOnToolCollisions: {
                label: 'Fail on tool name collisions (features.tool_registry.error_on_tool_collisions)',
                desc: 'Fails the turn when multiple tools share the same effective name.',
            },
            featuresToolRegistryTurnMetadataIncludesToolInfo: {
                label: 'Tool info in turn metadata (features.tool_registry.turn_metadata_includes_tool_info)',
                desc: 'Includes authoritative tool information in per-turn request metadata.',
            },
            toolsUpdatePlanEnabled: {
                label: 'Update plan tool (tools.update_plan.enabled)',
                desc: 'Registers the update_plan tool.',
            },
            toolsExperimentalRequestUserInputEnabled: {
                label: 'Request user input tool (tools.experimental_request_user_input.enabled)',
                desc: 'Registers the experimental request_user_input tool.',
            },
            cloudSkillsEnabled: {
                label: 'Cloud skills (cloud.skills.enabled)',
                desc: 'Permits cloud skills supplied by the host.',
            },
            orchestratorMcpEnabled: {
                label: 'Orchestrator MCP tools (orchestrator.mcp.enabled)',
                desc: 'Exposes orchestrator-owned MCP tools to the model.',
            },
            skillsMaxContextTokens: {
                label: 'Skill catalog token budget (skills.max_context_tokens)',
                desc: 'Token budget of the available-skills catalog, up to 10000 tokens.',
            },
            skillsBundledEnabled: {
                label: 'Load bundled skills (skills.bundled.enabled)',
                desc: 'Loads the system skills bundled with Codex.',
            },
            skillsIncludeInstructions: {
                label: 'Automatic skills instructions (skills.include_instructions)',
                desc: 'Includes the automatic skills instructions in the model context.',
            },
            browserUseAllowHistoryAccess: {
                label: 'Browser history access (browser_use.allow_history_access)',
                desc: 'Allows Browser Use to access browser history.',
            },
            computerUseDefaultAppAccess: {
                label: 'Computer Use default app access (computer_use.default_app_access)',
                desc: 'Fallback Computer Use access for native apps: allow or deny.',
            },
            memoriesMaxRawMemoriesForConsolidation: {
                label: 'Consolidation input limit (memories.max_raw_memories_for_consolidation)',
                desc: 'Maximum recent raw memories retained for global consolidation.',
            },
            memoriesMaxRolloutAgeDays: {
                label: 'Max thread age for memories (memories.max_rollout_age_days)',
                desc: 'Maximum age in days of threads considered for memory generation.',
            },
            memoriesMaxRolloutsPerStartup: {
                label: 'Rollouts per startup (memories.max_rollouts_per_startup)',
                desc: 'Maximum rollout candidates processed per startup pass.',
            },
            memoriesMaxUnusedDays: {
                label: 'Max unused days (memories.max_unused_days)',
                desc: 'Maximum days since last use for a memory to stay eligible for consolidation.',
            },
            memoriesMinRolloutIdleHours: {
                label: 'Memory idle time (memories.min_rollout_idle_hours)',
                desc: 'Minimum idle hours before a thread is considered for memory generation.',
            },
            appsDefaultEnabled: {
                label: 'Default app enablement (apps._default.enabled)',
                desc: 'Default enabled state of all apps.',
            },
            appsDefaultDestructiveEnabled: {
                label: 'Default destructive app tools (apps._default.destructive_enabled)',
                desc: 'Default allow or deny of app tools with destructive_hint = true.',
            },
            appsDefaultOpenWorldEnabled: {
                label: 'Default open-world app tools (apps._default.open_world_enabled)',
                desc: 'Default allow or deny of app tools with open_world_hint = true.',
            },
            appsDefaultDefaultToolsApprovalMode: {
                label: 'Default app tools approval mode (apps._default.default_tools_approval_mode)',
                desc: 'Default approval behavior of app tools: auto, prompt, writes, or approve.',
            },
            appsDefaultApprovalsReviewer: {
                label: 'Default app approvals reviewer (apps._default.approvals_reviewer)',
                desc: 'Default reviewer of app tool approval prompts.',
            },
            agentsDefinitions: {
                label: 'Agent definitions (agents.<name>)',
                desc: 'Custom agent roles, each with a description and a config file.',
            },
            skillsConfig: {
                label: 'Per-skill configuration (skills.config)',
                desc: 'Rules that enable or disable skills by name or SKILL.md path.',
            },
            hooks: {
                label: 'Lifecycle hooks (hooks)',
                desc: 'Command and MCP tool hooks for events such as before and after tool use.',
            },
            mcpServers: {
                label: 'MCP server definitions (mcp_servers.<id>)',
                desc: 'Connection, authentication, timeouts, and tool controls of each MCP server.',
            },
            mcpEnterpriseManagedAuth: {
                label: 'Enterprise MCP authorization (mcp_enterprise_managed_auth)',
                desc: 'Trusted enterprise identity provider shared by enterprise-authorized MCP servers and plugins.',
            },
            marketplaces: {
                label: 'Plugin marketplaces (marketplaces.<name>)',
                desc: 'Source, ref, and sparse checkout paths of configured plugin marketplaces.',
            },
            pluginsDefaultEnabled: {
                label: 'Default plugin enablement (plugins._default.enabled)',
                desc: 'Default activation state of installed plugins.',
            },
            pluginsEnabled: {
                label: 'Plugin enabled state (plugins.<plugin>.enabled)',
                desc: 'Enabled state of each local-marketplace plugin, keyed as plugin-name@marketplace-name.',
            },
            pluginsMcpServers: {
                label: 'Plugin-bundled MCP (plugins.<plugin>.mcp_servers)',
                desc: 'Enabled state, approval mode, and tool lists of MCP servers bundled by a plugin.',
            },
            pluginsApps: {
                label: 'Plugin apps (plugins.<plugin>.apps)',
                desc: 'Connector-wide app settings of a plugin, keyed by connector ID.',
            },
            apps: {
                label: 'Per-app configuration (apps.<id>)',
                desc: 'Enabled state, destructive and open-world tools, approvals, and individual tools of each app.',
            },
            toolSuggest: {
                label: 'Tool suggestions (tool_suggest)',
                desc: 'Allow and disable lists of connectors and plugins for installation suggestions.',
            },
            toolsWebSearch: {
                label: 'Web search tool (tools.web_search)',
                desc: 'Search context size, allowed domains, and approximate user location of the web search tool.',
            },
            featuresCodeMode: {
                label: 'Code mode (features.code_mode)',
                desc: 'Code mode configuration: enabled state and tool namespaces.',
            },
            featuresRolloutBudget: {
                label: 'Rollout budget (features.rollout_budget)',
                desc: 'Rollout budget tracking: enabled state, token limit, reminders, and token weights.',
            },
            browserUseDefaultOriginPolicy: {
                label: 'Default browser origin policy (browser_use.default_origin_policy)',
                desc: 'Fallback allow or deny rules for access, uploads, downloads, and full CDP access.',
            },
            browserUseOrigins: {
                label: 'Per-origin browser policy (browser_use.origins.<origin>)',
                desc: 'Per-origin allow or deny rules for access, uploads, downloads, and full CDP access.',
            },
            computerUseMacosBundleIds: {
                label: 'Computer Use macOS apps (computer_use.macos.bundle_ids)',
                desc: 'Computer Use access per macOS bundle ID: allow or deny.',
            },
            computerUseWindowsAllowedAppIds: {
                label: 'Computer Use allowed apps (computer_use.windows.always_allowed_app_ids)',
                desc: 'Windows app IDs that Computer Use opens without prompting.',
            },
            computerUseWindowsAumids: {
                label: 'Computer Use Windows packaged apps (computer_use.windows.aumids)',
                desc: 'Computer Use access per packaged Windows app AUMID: allow or deny.',
            },
            computerUseWindowsExes: {
                label: 'Computer Use Windows executables (computer_use.windows.exes)',
                desc: 'Computer Use access rules for Windows executables by publisher, product name, and optional binary name.',
            },
            desktopCustomFileHandlers: {
                label: 'Desktop custom handlers (desktop.custom_file_handlers)',
                desc: 'Custom Open in targets of the ChatGPT desktop app.',
            },
        },
    },
    pluginManager: {
        title: 'Codex Plugin Manager',
        description: 'List, install, and uninstall Codex plugins and manage marketplaces.',
    },
    nav: {
        group: 'Codex',
        codexMcp: 'Codex MCP Management',
        codexAgentSkill: 'Codex Agent / Skill Management',
        pluginManager: 'Codex Plugin Manager',
        codexCleanup: 'Codex Cleanup',
        codexSettings: 'Codex Settings',
    },
    dashboard: {
        codexMcpDesc: 'Enable/disable/reorder MCP servers for Codex (CLI).',
        codexAgentSkillDesc: 'Manage Codex agents and skills.',
        pluginManagerDesc: 'Manage Codex plugins and marketplaces.',
        codexCleanupDesc: 'Clean up directories under ~/.codex to reclaim space.',
        codexSettingsDesc: 'Edit configuration items in ~/.codex/config.toml.',
    },
};
