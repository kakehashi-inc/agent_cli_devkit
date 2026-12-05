export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP 管理',
        assets: 'pi Agent・Skill 管理',
    },
    noEnvironment:
        'pi が見つかりません。pi coding agent を導入して一度起動し、~/.pi/agent を作成してから、「再取得」を押してください。',
    dashboard: {
        group: 'pi（コーディングエージェント）',
        mcpDesc: 'pi が使うユーザー単位の MCP サーバーを有効化/無効化/並べ替えします。',
        assetsDesc: 'pi のスキルとプロンプトテンプレート（コマンド）を管理します。',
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
    assets: {
        title: 'pi Agent・Skill 管理',
        descriptionText:
            'pi のスキルとプロンプトテンプレート（コマンド）を一覧表示し、選択したものを ZIP でまとめてダウンロード、または ZIP／md をアップロードして取り込みます。pi の実行中のセッションには /reload で反映されます。',
        wslSection: 'WSL: {{distro}}',
        tabSkills: 'スキル',
        col: {
            name: '名前',
            description: '説明',
        },
        columnFiles: 'ファイル数',
        columnLastModified: '最終更新日時',
        columnView: '参照',
        newBadge: 'NEW',
        relative: {
            today: '今日',
            yesterday: '昨日',
            daysAgo: '{{count}}日前',
            monthAgo: '1ヵ月前',
            monthsAgo: '{{count}}ヵ月前',
            yearAgo: '1年前',
            yearsAgo: '{{count}}年前',
        },
        download: 'ダウンロード',
        upload: 'アップロード',
        delete: '削除',
        viewHeader: 'ヘッダ',
        viewFull: '全体',
        viewTitle: 'ヘッダー: {{name}}',
        viewFullTitle: '全体: {{name}}',
        viewFullError: '内容の読み込みに失敗しました',
        close: '閉じる',
        cancel: 'キャンセル',
        overwrite: '上書き',
        deleteConfirmTitle: '選択した項目を削除しますか？',
        deleteConfirmBody: '選択した {{count}} 件を削除します。元に戻せません。よろしいですか？',
        deleteSuccess: '{{count}} 件を削除しました',
        deletePartial: '使用中のため一部を削除できませんでした',
        deleteError: '選択した項目の削除に失敗しました',
        noEntries: '対象のデータはありません',
        unavailable: 'この環境のファイルに届きません。',
        downloadSuccess: 'アーカイブを保存しました',
        downloadError: 'アーカイブの作成に失敗しました',
        uploadSuccess: '{{count}} 件を取り込みました',
        uploadError: '取り込みに失敗しました',
        mdNoName: 'ファイルから name を取得できませんでした',
        invalidArchive: 'このアーカイブは取り込めません。壊れているか、取り込む対象が含まれていません。',
        noEntryFile:
            'このアーカイブには取り込む対象がありません。各フォルダーに SKILL.md（大文字小文字まで一致する名前）が必要です。',
        kindWarnTitle: '取り込まれないフォルダーがあります',
        kindWarnContinue: '残りを取り込む',
        kindWarnNoEntryFile:
            '次のフォルダーには SKILL.md がないため取り込みません: {{names}}。他の項目を取り込みますか？',
        listTruncated: '{{depth}} 階層より深いフォルダーは一覧に表示していません。',
        listIncomplete: '読み取れないフォルダーがあるため、一覧が欠けている可能性があります。',
        entryMark: {
            link: {
                self: 'リンク',
                via: 'リンクされたフォルダー内',
            },
            linkHint: {
                self: 'シンボリックリンクです。削除するとリンクだけを外します。',
                via: 'リンクされたフォルダーを通して読んでいるため、ここからは削除できません。削除するにはフォルダーのリンクを削除してください。',
            },
            status: {
                'dangling-link': '読み込まれません（リンク先がありません）',
                'no-entry-file': '読み込まれません（SKILL.md がありません）',
                'link-folder': 'フォルダーへのリンク',
                'link-loop': '読み取りません（一覧済みのフォルダーです）',
                'refused-name': '管理できません（安全でない名前です）',
            },
            statusHint: {
                'dangling-link':
                    'リンク先のパスが存在しないため、pi に読み込まれません。削除するとリンクだけを外します。',
                'no-entry-file': 'このフォルダーとその下に SKILL.md がないため、pi に読み込まれません。',
                'link-folder': 'フォルダーを指すリンクです。削除するとリンクだけを外します。',
                'link-loop':
                    '読み取り済みのフォルダーを指すリンクのため、中身をもう一度は表示しません。削除するとリンクだけを外します。',
                'refused-name':
                    '別の場所を指す可能性がある名前のため、ここでは参照、ダウンロード、削除ができません。このアプリの外で名前を変更してください。',
            },
            notLoaded: {
                'file-name-case': '読み込まれません（名前の大文字小文字が違います）',
                'hidden-name': '読み込まれません（名前が「.」で始まります）',
                'node-modules': '読み込まれません（node_modules の中です）',
                'invalid-frontmatter': '読み込まれません（frontmatter が YAML として読めません）',
                'no-description': '読み込まれません（description がありません）',
                'disabled-in-settings': '読み込まれません（settings.json で止めています）',
                'root-entry-file': '読み込まれません（skills の直下に SKILL.md があります）',
            },
            notLoadedHint: {
                'file-name-case':
                    'pi は SKILL.md と、skills の直下の .md を、大文字小文字まで一致する名前のときだけ読み込みます。',
                'hidden-name': 'pi は名前が「.」で始まるファイルとフォルダーを読み込みません。',
                'node-modules': 'pi は node_modules フォルダーとその中を読み込みません。',
                'invalid-frontmatter':
                    'frontmatter が YAML として正しくないため、pi はこのスキルを読み込みません。値に「: 」を含むときは引用符で囲んでください。',
                'no-description':
                    'pi は description が無いスキル（空のもの、文字列でないものを含む）を読み込みません。',
                'disabled-in-settings':
                    '~/.pi/agent/settings.json の skills の指定（-path、!pattern）で読み込みが止められています。pi config で切り替えられます。',
                'root-entry-file':
                    '~/.pi/agent/skills の直下に SKILL.md があるため、pi は skills フォルダー全体を 1 つのスキルとして読み、ほかのスキルを読み込みません。',
            },
            duplicateName: '名前 {{name}} が重複',
            duplicateNameHint:
                'pi が使う名前 {{name}}（frontmatter の name、無ければフォルダーの名前）がほかの行と同じです。pi はそのうち 1 件だけを読み込みます。',
        },
        overwriteTitle: '同名の項目を上書きしますか？',
        overwriteBody: '次の {{count}} 件は既に存在します。削除して置き換えます: {{names}}。続行しますか？',
    },
    profile: {
        tab: {
            commands: 'コマンド',
        },
    },
};
