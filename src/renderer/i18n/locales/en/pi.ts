export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP Management',
    },
    noEnvironment:
        'pi was not found. Install the pi coding agent and run it once so that ~/.pi/agent exists, then press Refresh.',
    dashboard: {
        group: 'pi (coding agent)',
        mcpDesc: 'Enable/disable/reorder the user-level MCP servers used by pi.',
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
};
