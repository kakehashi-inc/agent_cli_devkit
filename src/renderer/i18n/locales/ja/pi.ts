export default {
    nav: {
        group: 'pi',
        mcp: 'pi MCP 管理',
        assets: 'pi Agent・Skill 管理',
        plugins: 'pi プラグイン管理',
        settings: 'pi 設定',
        cleanup: 'pi クリーンアップ',
    },
    noEnvironment:
        'pi の環境が見つかりません。pi コマンドが使え、かつホームに .pi/agent フォルダーがある環境（この端末または WSL）を対象にします。準備ができたら「再取得」を押してください。',
    dashboard: {
        group: 'pi（coding agent）',
        mcpDesc: 'pi が使うユーザー単位の MCP サーバーを有効化/無効化/並べ替えします。',
        assetsDesc: 'pi のスキルとプロンプトテンプレート（コマンド）を管理します。',
        pluginsDesc: 'npm・Git・ローカルの pi パッケージと、~/.pi/agent/extensions のローカルの拡張を管理します。',
        settingsDesc: 'pi の設定、外部コマンド、指示ファイルを編集します。',
        cleanupDesc:
            'pi のセッション、信頼の記録、一時パッケージのキャッシュ、モデルの一覧の保存、ログ、クラッシュの記録を選択削除します。',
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
                '~/.pi/agent/settings.json の extensions が "builtin:mcp" を止めているため、pi の MCP 機能が止まっています。pi はここに表示されたサーバーに接続しません。',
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
    plugins: {
        title: 'pi プラグイン管理',
        description:
            'pi のパッケージ（settings.json の packages）とローカルの拡張（~/.pi/agent/extensions）を一覧・追加・削除し、有効と無効を切り替えます。パッケージの追加と削除は pi install / pi remove で行います（ローカルのパスのパッケージは登録だけを外し、フォルダーは残ります）。ローカルの拡張の削除はファイルやフォルダーを消します。pi の実行中のセッションには /reload で反映されます。',
        disabledFileInvalid:
            '無効化したパッケージの退避ファイル（~/.pi/agent/settings-disabled-packages.json）の形式が正しくないため、無効化中のパッケージを表示できません。このファイルを修正するか削除するまで、パッケージの有効化・無効化・削除と導入は行えません。',
        filteredNote:
            'settings.json で、このパッケージから読み込むリソースを絞り込んでいます。無効化して有効化しても指定は保たれます。',
        registrationOnlyRemoved:
            'このソースは pi から npm や git へオプションとして渡されるため、pi を実行せずに登録だけを削除しました。導入されたファイルがあっても削除されていません。',
        sourceHelp:
            'pi install でパッケージを導入し、settings.json の packages に追加します。npm は npm:、Git のリポジトリは git: を付けるか https:// ・ ssh:// の URL で指定し、@ でバージョンやブランチ・タグを指定できます。ローカルのフォルダーは絶対パスで指定します。',
        sourceFormats:
            'npm:<パッケージ名>[@<バージョン>] / git:<ホスト>/<パス>[@<ref>] / https:// ・ ssh:// の Git URL / ローカルの絶対パス',
        notLoaded: {
            'disabled-in-settings':
                'settings.json の extensions の指定で読み込みを止めているため、pi は読み込みません。',
            'root-entry':
                '~/.pi/agent/extensions 自体に入口（package.json の pi.extensions、index.ts、index.js）があり、pi はその入口だけを読むため、読み込まれません。',
            'no-entry': '入口（package.json の pi.extensions、index.ts、index.js）が無いため、pi は読み込みません。',
            'file-name-case': '拡張子が小文字の .ts・.js ではないため、pi は読み込みません。',
        },
    },
    profile: {
        tab: {
            settings: '設定',
            externalCommands: '外部コマンド',
            instructions: '指示ファイル',
            commands: 'コマンド',
        },
        externalCommands: {
            commandsTitle: 'コマンド',
            commandLinesTitle: 'コマンドと引数',
            modelsTitle: 'models.json（独自のプロバイダーとモデル）',
        },
        instructions: {
            contextTitle: 'コンテキストファイル',
            systemTitle: 'システムプロンプト',
            variants: '大文字小文字だけ違う {{names}} もありますが、pi は読み込みません。',
        },
    },
    settings: {
        title: 'pi 設定',
        description:
            'pi の設定、外部コマンド、指示ファイルを編集します。設定ファイルは ~/.pi/agent/settings.json で、pi と同じくコメントと末尾のカンマを使えない JSON として扱います。',
        wslSection: 'WSL: {{distro}}',
        item: '項目',
        value: '値',
        directEdit: '直接編集',
        directTitle: 'pi の設定ファイルを直接編集',
        directDesc: '保存するとファイル全体を書き換えます。',
        directEditValue: 'ファイルを直接編集',
        unknownValue: '{{value}}（保存済みの値・現在の候補外）',
        save: '保存',
        cancel: 'キャンセル',
        unset: '未設定',
        unsetDefault: '未設定（既定: {{default}}）',
        enabled: '有効',
        disabled: '無効',
        saveSuccess: '設定を保存しました',
        saveError: '設定の保存に失敗しました',
        readError: '設定の読み込みに失敗しました',
        invalidJson: 'JSON の構文が正しくありません（コメントと末尾のカンマは使えません）',
        invalidExisting: '既存の JSON が壊れています。先に直接編集で修正してください。',
        verifyFailed:
            '編集結果の検証に失敗したため保存を中止しました。ファイルは変更されていません。この項目は「直接編集」で変更してください。',
        unavailable: 'この環境の設定へアクセスできません。',
        notice: {
            timeoutText: '文字列で書かれています。pi が使う値を表示しています。表で保存すると数値で書き込みます。',
            timeoutInvalid:
                'pi が解釈できない値です（0 以上の数値か "disabled" を指定します）。このままでは pi の起動時にエラーになります。',
            sessionDirNotFollowed:
                'pi はセッションをこの場所に保存します。このアプリはこの指定に従わず、~/.pi/agent の中だけを扱います。',
        },
        group: {
            model: 'モデル・思考',
            interaction: '操作',
            tools: 'ツール',
            sessions: 'セッション',
            compaction: '会話圧縮',
            branchSummary: 'ブランチの要約',
            display: '表示・ターミナル',
            network: 'ネットワーク・再試行',
            shell: 'シェル・外部コマンド',
            resources: 'リソース',
            updates: '更新・警告',
        },
        field: {
            defaultProvider: {
                label: 'プロバイダー（defaultProvider）',
                desc: '起動時に使う AI プロバイダーです。未設定なら自動で選びます。',
            },
            defaultModel: {
                label: 'モデル（defaultModel）',
                desc: '起動時に使うモデルの ID です。未設定なら自動で選びます。',
            },
            defaultThinkingLevel: {
                label: '思考レベル（defaultThinkingLevel）',
                desc: '起動時の思考レベルです。',
            },
            modelThinkingLevels: {
                label: 'モデル別の思考レベル（modelThinkingLevels）',
                desc: '起動時の思考レベルを、provider/modelId の形のキーでモデルごとに指定します。',
            },
            thinkingBudgets: {
                label: '思考のトークン予算（thinkingBudgets）',
                desc: 'minimal・low・medium・high の思考レベルで使うトークンの予算です。未設定なら組み込みの値を使います。',
            },
            enabledModels: {
                label: '使うモデル（enabledModels）',
                desc: '起動時の選択とモデルの切り替えに使うモデルのパターンです（--models と同じ形式）。未設定なら使えるすべてのモデルが対象です。',
            },
            hideThinkingBlock: {
                label: '思考ブロックを隠す（hideThinkingBlock）',
                desc: '会話の表示で思考ブロックを隠します。',
            },
            noticesCacheMisses: {
                label: 'キャッシュの再課金の通知（notices.cacheMisses）',
                desc: 'モデルの切り替えや時間が空いたあとなどに、プロンプトキャッシュの大部分が再び課金された応答で通知します。',
            },
            noticesCacheWarming: {
                label: 'キャッシュ保温の費用の表示（notices.cacheWarming）',
                desc: 'キャッシュを保つためのリクエストの費用を表示します。',
            },
            noticesCompactionCosts: {
                label: '圧縮の費用の表示（notices.compactionCosts）',
                desc: '会話圧縮とブランチの要約の費用を表示します。',
            },
            noticesReasoningDrops: {
                label: '推論の除外の通知（notices.reasoningDrops）',
                desc: 'プロバイダーがリクエストから推論の項目を外したときに通知します。',
            },
            cacheWarming: {
                label: 'キャッシュの保温（cacheWarming）',
                desc: '対応するプロバイダーのプロンプトキャッシュを保ちます。streaming は実行中だけ、idle は実行の間も最大 30 分保ち、off は保ちません。',
            },
            steeringMode: {
                label: 'ステアリングの渡し方（steeringMode）',
                desc: '待機中のステアリングのメッセージを、まとめて（all）または 1 件ずつ（one-at-a-time）渡します。',
            },
            followUpMode: {
                label: 'フォローアップの渡し方（followUpMode）',
                desc: '待機中のフォローアップのメッセージを、まとめて（all）または 1 件ずつ（one-at-a-time）渡します。',
            },
            externalEditor: {
                label: '外部エディター（externalEditor）',
                desc: '外部エディターのキー操作で開くコマンドです。未設定なら $VISUAL、$EDITOR、プラットフォームの既定の順に使います。',
            },
            doubleEscapeAction: {
                label: 'Esc 2 回の動作（doubleEscapeAction）',
                desc: '入力欄が空のときに Esc を 2 回押したときの動作です。tree はツリーの表示、fork は分岐で、none は何もしません。',
            },
            treeFilterMode: {
                label: 'ツリーの初期フィルター（treeFilterMode）',
                desc: '/tree で最初に使うフィルターです。',
            },
            defaultProjectTrust: {
                label: 'プロジェクトの信頼の既定（defaultProjectTrust）',
                desc: '信頼を決めていないプロジェクトの扱いです。ask は確認し、always は常に信頼し、never は信頼しません。',
            },
            defaultTools: {
                label: '既定のツール（defaultTools）',
                desc: '起動時に有効にするツールです。名前を並べると既定（read・bash・edit・write）を置き換え、+名前で追加、-名前で除外します。空の配列は組み込みのツールをすべて止めます。',
            },
            codemodeMode: {
                label: 'codemode の見せ方（codemode.mode）',
                desc: 'codemode ツールが有効なときのツールの見せ方です。on は宣言したツールにスクリプトからの呼び方を添え、only はツールを codemode からだけ使えるようにします。',
            },
            codemodeInlineBudget: {
                label: 'codemode の宣言の予算（codemode.inlineBudget）',
                desc: 'codemode ツールの説明でツールの宣言に使う推定トークン数（文字数 / 4）です。入らないツールは searchTools() で探します。0 は名前空間だけを並べます。',
            },
            sessionDir: {
                label: 'セッションの保存先（sessionDir）',
                desc: 'セッションを保存するフォルダーです。相対パスは作業フォルダーから解決し、環境変数 PI_CODING_AGENT_SESSION_DIR と --session-dir が優先します。このアプリはこの指定に従いません。',
            },
            sessionShareDestination: {
                label: '/share の共有先（sessionShareDestination）',
                desc: '/share の共有先です。auto は Radius に認証済みなら Radius、それ以外は GitHub の gist を使い、gist は常に gist、radius は Radius だけを使います。',
            },
            compactionEnabled: {
                label: '自動圧縮（compaction.enabled）',
                desc: '会話を自動で圧縮します。',
            },
            compactionReserveTokens: {
                label: '圧縮を始める空き（compaction.reserveTokens）',
                desc: 'コンテキストの空きトークンがこの数を下回ると、自動の圧縮を始めます。',
            },
            compactionKeepRecentTokens: {
                label: '要約しない直近のトークン（compaction.keepRecentTokens）',
                desc: '要約せずに残す直近のトークン数です。',
            },
            compactionModelOverrides: {
                label: 'モデル別の圧縮の設定（compaction.modelOverrides）',
                desc: '圧縮のトークンの設定を、provider/modelId の形のキーでモデルごとに指定します。',
            },
            branchSummaryReserveTokens: {
                label: '要約の予約トークン（branchSummary.reserveTokens）',
                desc: 'ブランチの履歴を要約するときに確保するトークン数です。',
            },
            branchSummarySkipPrompt: {
                label: '要約の確認を省く（branchSummary.skipPrompt）',
                desc: 'ブランチの要約を確認せず、要約しない扱いにします。',
            },
            theme: {
                label: 'テーマ（theme）',
                desc: '組み込みのテーマ（system はターミナルの配色から決めます）か、独自のテーマの名前です。',
            },
            quietStartup: {
                label: '起動時の表示を抑える（quietStartup）',
                desc: '起動時のヘッダーと、読み込んだリソースの一覧の表示です。未設定なら表示します。',
                choice: {
                    false: '表示する（false）',
                    header: 'ヘッダーだけ表示する（"header"）',
                    true: '表示しない（true）',
                },
            },
            tuiMode: {
                label: '画面のモード（tuiMode）',
                desc: '対話の画面のモードです。regular は通常の表示、fullscreen は全画面の表示です。',
            },
            fullscreenExitOutput: {
                label: '全画面の終了時の出力（fullscreenExitOutput）',
                desc: '全画面の表示を終えたときに出力する内容です。transcript は会話、resume-hint は再開の案内です。',
            },
            fullscreenScrollbar: {
                label: '全画面のスクロールバー（fullscreenScrollbar）',
                desc: '全画面の表示での会話のスクロールバーの表示です。',
            },
            fullscreenCopyOnSelect: {
                label: '選択でコピー（fullscreenCopyOnSelect）',
                desc: '全画面の表示で、選択したテキストを自動でコピーします。',
            },
            fullscreenWheelScrollLines: {
                label: 'ホイールのスクロール行数（fullscreenWheelScrollLines）',
                desc: '全画面の表示でマウスホイール 1 回に動く行数で、1 から 100 の数値か "auto" です。',
            },
            editorPaddingX: {
                label: '入力欄の左右の余白（editorPaddingX）',
                desc: '入力欄の左右の余白（0 から 3 セル）です。',
            },
            outputPad: {
                label: '会話の左右の余白（outputPad）',
                desc: 'メッセージ、ツールの出力、! コマンドの出力、要約の左右の余白です。',
                choice: {
                    zero: '0',
                    one: '1',
                },
            },
            autocompleteMaxVisible: {
                label: '補完の表示件数（autocompleteMaxVisible）',
                desc: '補完の候補を表示する件数（3 から 20）です。',
            },
            showHardwareCursor: {
                label: 'ターミナルのカーソル（showHardwareCursor）',
                desc: 'pi が描くカーソルの代わりにターミナルのカーソルを使います。未設定なら環境変数 PI_HARDWARE_CURSOR=1 で有効になります。',
            },
            terminalShowImages: {
                label: '画像の表示（terminal.showImages）',
                desc: '対応するターミナルで画像を表示します。',
            },
            terminalImageWidthCells: {
                label: '画像の幅（terminal.imageWidthCells）',
                desc: '表示する画像の幅（ターミナルのセル数）です。',
            },
            terminalClearOnShrink: {
                label: '縮んだ行の消去（terminal.clearOnShrink）',
                desc: '表示の内容が縮んだときに空いた行を消します。未設定なら環境変数 PI_CLEAR_ON_SHRINK=1 で有効になります。',
            },
            terminalShowTerminalProgress: {
                label: 'タブの進捗表示（terminal.showTerminalProgress）',
                desc: 'ターミナルのタブに OSC 9;4 の進捗を表示します。',
            },
            terminalHyperlinks: {
                label: 'ハイパーリンク（terminal.hyperlinks）',
                desc: 'OSC 8 のハイパーリンクに対応するかの判定を上書きします。',
                choice: {
                    auto: '自動で判定（"auto"）',
                    true: '使う（true）',
                    false: '使わない（false）',
                },
            },
            terminalImages: {
                label: '画像の方式（terminal.images）',
                desc: '画像の表示に使う方式の判定を上書きします。',
                choice: {
                    auto: '自動で判定（"auto"）',
                    kitty: 'kitty（"kitty"）',
                    iterm2: 'iTerm2（"iterm2"）',
                    false: '使わない（false）',
                },
            },
            terminalTrueColor: {
                label: 'トゥルーカラー（terminal.trueColor）',
                desc: 'トゥルーカラーに対応するかの判定を上書きします。',
                choice: {
                    auto: '自動で判定（"auto"）',
                    true: '使う（true）',
                    false: '使わない（false）',
                },
            },
            imagesAutoResize: {
                label: '画像の自動縮小（images.autoResize）',
                desc: 'モデルへ送る前に、画像を 2000 × 2000 ピクセル以内に縮小します。',
            },
            imagesBlockImages: {
                label: '画像を送らない（images.blockImages）',
                desc: 'モデルへ画像を送りません。',
            },
            markdownCodeBlockIndent: {
                label: 'コードブロックの字下げ（markdown.codeBlockIndent）',
                desc: '表示するコードブロックの行頭に付ける文字列です。未設定なら空白 2 文字です。',
            },
            markdownMermaid: {
                label: 'Mermaid の描画（markdown.mermaid）',
                desc: 'Mermaid の図の描画です。streaming は応答の途中から、final は応答の完了後に描画し、off は描画しません。',
            },
            transport: {
                label: '通信方式（transport）',
                desc: '複数の通信方式に対応する AI プロバイダーで優先する方式です。',
            },
            httpProxy: {
                label: 'HTTP プロキシ（httpProxy）',
                desc: 'pi が管理する HTTP クライアントに HTTP_PROXY と HTTPS_PROXY として渡すプロキシの URL です。',
            },
            httpIdleTimeoutMs: {
                label: 'HTTP の無通信タイムアウト（httpIdleTimeoutMs）',
                desc: 'HTTP のヘッダーと本文を待つ時間（ミリ秒）です。0 で無効になります。',
            },
            websocketConnectTimeoutMs: {
                label: 'WebSocket の接続タイムアウト（websocketConnectTimeoutMs）',
                desc: 'WebSocket の接続を待つ時間（ミリ秒）です。0 で無効になります。',
            },
            retryEnabled: {
                label: '自動の再試行（retry.enabled）',
                desc: '一時的な失敗のとき、エージェントの単位で自動で再試行します。',
            },
            retryMaxRetries: {
                label: '再試行の回数（retry.maxRetries）',
                desc: 'エージェントの単位で再試行する最大の回数です。',
            },
            retryBaseDelayMs: {
                label: '再試行の初回の待ち時間（retry.baseDelayMs）',
                desc: '指数的に延ばす待ち時間の最初の値（ミリ秒）です。',
            },
            retryMaxAgentDelayMs: {
                label: '再試行の最大の待ち時間（retry.maxAgentDelayMs）',
                desc: 'エージェントの単位の再試行で待つ最大の時間（ミリ秒）です。',
            },
            retryProviderTimeoutMs: {
                label: 'プロバイダーのタイムアウト（retry.provider.timeoutMs）',
                desc: 'プロバイダーへのリクエストのタイムアウト（ミリ秒）です。未設定なら httpIdleTimeoutMs の値を使います。',
            },
            retryProviderMaxRetries: {
                label: 'プロバイダーの再試行の回数（retry.provider.maxRetries）',
                desc: 'プロバイダーの単位で再試行する回数です。使用量の上限のエラーを pi が扱うのが遅れるため、必要なときだけ増やします。',
            },
            retryProviderMaxRetryDelayMs: {
                label: 'サーバー指定の待ち時間の上限（retry.provider.maxRetryDelayMs）',
                desc: 'サーバーが指定した再試行の待ち時間の上限（ミリ秒）です。0 で上限を外します。',
            },
            shellPath: {
                label: 'シェル（shellPath）',
                desc: 'コマンドの実行に使うシェルの実行ファイルのパスです。先頭の ~ を使えます。未設定ならプラットフォームの既定です。',
            },
            shellCommandPrefix: {
                label: 'コマンドの前置き（shellCommandPrefix）',
                desc: 'シェルのコマンドの前に毎回付ける文字列です。',
            },
            npmCommand: {
                label: 'npm のコマンド（npmCommand）',
                desc: 'npm のパッケージの確認と導入に使うコマンドと引数です。未設定なら npm です。',
            },
            selfUpdateCommand: {
                label: 'pi の更新コマンド（selfUpdateCommand）',
                desc: 'pi update が pi 自身の更新に使うコマンドと引数で、{packageName}・{version}・{installSpec} を置き換えます。環境変数 PI_SELF_UPDATE_COMMAND が優先します。',
            },
            packages: {
                label: 'パッケージ（packages）',
                desc: 'npm・git・ローカルの pi パッケージの指定です。プラグイン管理画面または直接編集で変更します。',
            },
            extensions: {
                label: '拡張（extensions）',
                desc: '読み込む拡張のファイルやフォルダーと、読み込みを止める指定です。',
            },
            skills: {
                label: 'スキル（skills）',
                desc: '読み込むスキルのファイルやフォルダーと、読み込みを止める指定です。',
            },
            prompts: {
                label: 'プロンプトテンプレート（prompts）',
                desc: '読み込むプロンプトテンプレートのファイルやフォルダーと、読み込みを止める指定です。',
            },
            themes: {
                label: 'テーマのファイル（themes）',
                desc: '読み込むテーマのファイルやフォルダーです。',
            },
            enableSkillCommands: {
                label: 'スキルのコマンド（enableSkillCommands）',
                desc: 'スキルを /skill:名前 のコマンドとして登録します。',
            },
            collapseChangelog: {
                label: '変更履歴を短くする（collapseChangelog）',
                desc: '更新後に表示する変更履歴を短くまとめ、拡張のパッケージの変更履歴も 1 行ずつにします。',
            },
            enableAnalytics: {
                label: '分析データの共有（enableAnalytics）',
                desc: '分析データを共有します。現在は試験的な初回のセットアップだけで使います。',
            },
            warningsAnthropicExtraUsage: {
                label: 'Anthropic の追加利用の警告（warnings.anthropicExtraUsage）',
                desc: 'Anthropic のサブスクリプションの認証で、有料の追加利用になるおそれがあるときに警告します。',
            },
        },
    },
    cleanup: {
        title: 'pi クリーンアップ',
        description:
            'pi のセッション、信頼の記録、キャッシュ、ログ、クラッシュの記録、旧バージョンの本体、一時ファイルを削除します。セッションは既定の保存先 ~/.pi/agent/sessions だけを扱い、settings.json の sessionDir などで指定した別の場所は扱いません。ログの中身は表示しません。',
        wslSection: 'WSL: {{distro}}',
        noCandidates: '削除候補はありません',
        name: '項目',
        descriptionColumn: '説明',
        files: 'ファイル数',
        size: 'サイズ',
        deleteSelected: '選択済みを削除',
        confirmTitle: 'クリーンアップの確認',
        confirmBody: '選択した {{count}} 件を削除します。この操作は元に戻せません。',
        cancel: 'キャンセル',
        deleteSuccess: 'クリーンアップが完了しました',
        deleteError: 'クリーンアップに失敗しました',
        confirmWarning: {
            sessions:
                '選択したパスのセッションを削除します。/resume や --continue で開けなくなり、そこから分岐したセッションは分岐元とのつながりを失います。実行中の pi のセッションを削除すると、pi はその後の会話を保存できないか、開けないファイルに書きます。',
            trustRecords:
                '記録を削除したフォルダーは、pi が最も近い親フォルダーの記録で信頼するかを決めます。親フォルダーが「信頼する」の場合、「信頼しない」の記録を削除するとそのフォルダーは確認なしに信頼されます。親フォルダーにも記録が無ければ settings.json の defaultProjectTrust に従い、既定では、プロジェクトの設定やリソースがあるフォルダーで次回信頼の確認が表示されます。',
        },
        notice: {
            sessionDir:
                'settings.json の sessionDir（{{path}}）により、pi は新しいセッションをその場所に保存します。この行は既定の保存先 ~/.pi/agent/sessions のセッションだけを扱います。',
        },
        item: {
            sessions: {
                label: 'セッション',
                desc: '作業ディレクトリのパスごとのセッションの記録。消すと再開できません。パスを読めないファイルと中身の無いフォルダは、パス不明の行にまとめます。',
            },
            'trust-records': {
                label: '信頼の記録',
                desc: 'プロジェクトのフォルダを信頼するかを答えた記録。消すと、親フォルダの記録か既定の設定に従って信頼するかが決まります。',
            },
            'tmp-extensions': {
                label: '一時パッケージ',
                desc: '-e で指定したパッケージのキャッシュ。必要になると取得し直されます。',
            },
            'models-store': {
                label: 'モデルの一覧',
                desc: 'プロバイダーから取得したモデルの一覧。次に取得するまで、pi に同梱の一覧が使われます。',
            },
            'mcp-log': {
                label: 'MCP のログ',
                desc: 'MCP サーバーが送った記録。消しても動作に影響しません。',
            },
            'mcp-log-old': {
                label: 'MCP の古いログ',
                desc: '大きくなったために切り替えられた 1 世代前の記録。消しても動作に影響しません。',
            },
            'debug-log': {
                label: 'デバッグの出力',
                desc: '/debug が書き出した画面の内容と、会話の全メッセージ。消しても動作に影響しません。',
            },
            'tui-crash-log': {
                label: '描画エラーの記録',
                desc: '描画が止まったときの画面の記録。会話の内容を含みます。消しても動作に影響しません。',
            },
            'tui-debug-log': {
                label: '再描画の記録',
                desc: 'PI_TUI_DEBUG_REDRAW=1 を指定したときの記録。消しても動作に影響しません。',
            },
            crashes: {
                label: 'クラッシュの記録',
                desc: '直近 5 件の異常終了の記録。消すと、次に起動したときに異常終了が知らされません。',
            },
            'old-releases': {
                label: 'pi 本体の旧バージョン',
                desc: '更新で残ったもの。現在のバージョンは残ります。',
            },
            'update-staging': {
                label: '更新の一時ファイル',
                desc: '途中で止まった更新が残したもの。導入済みのバージョンには影響しません。',
            },
            'temp-files': {
                label: '一時ファイル',
                desc: '長いコマンドの出力の全文、貼り付けた画像、共有や編集の途中のファイルなど。消すと、過去のセッションから開けなくなります。',
            },
        },
    },
};
