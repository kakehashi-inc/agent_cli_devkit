export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP Management',
        assets: 'pi Agent / Skill Management',
    },
    noEnvironment:
        'pi was not found. Install the pi coding agent and run it once so that ~/.pi/agent exists, then press Refresh.',
    dashboard: {
        group: 'pi (coding agent)',
        mcpDesc: 'Enable/disable/reorder the user-level MCP servers used by pi.',
        assetsDesc: 'Manage pi skills and prompt templates (commands).',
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
                'pi\'s MCP support is turned off because "extensions" in ~/.pi/agent/settings.json contains "-builtin:mcp". pi does not connect to the servers listed here.',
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
    profile: {
        tab: {
            commands: 'Commands',
        },
    },
};
