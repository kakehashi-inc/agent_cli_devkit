export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP 管理',
    },
    noEnvironment:
        'pi が見つかりません。pi coding agent を導入して一度起動し、~/.pi/agent を作成してから、「再取得」を押してください。',
    dashboard: {
        group: 'pi（コーディングエージェント）',
        mcpDesc: 'pi が使うユーザー単位の MCP サーバーを有効化/無効化/並べ替えします。',
    },
    mcp: {
        title: 'pi MCP 管理',
        wslSection: 'WSL: {{distro}}',
        notFound: '~/.pi/agent/mcp.json がありません。',
        configPath: '設定',
        disabledConfigPath: '無効',
        enabledServers: '有効なMCPサーバー',
        disabledServers: '無効なMCPサーバー',
        noServers: 'MCPサーバーはありません',
        dragToReorder: 'ドラッグして並べ替え',
        serverName: 'サーバー名',
        command: 'コマンド・URL',
        args: '引数',
        actions: '操作',
        enable: '有効化',
        disable: '無効化',
        disabledInEntry:
            'pi の設定で無効（"enabled": false）です。この画面で有効にしても pi は接続しません（pi の /mcp で切り替えられます）。',
        notices: {
            'feature-disabled':
                '~/.pi/agent/settings.json の extensions に "-builtin:mcp" があるため、pi の MCP 機能が止まっています。pi はここに表示されたサーバーに接続しません。',
        },
    },
};
