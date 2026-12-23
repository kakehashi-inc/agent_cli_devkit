import React, { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { useAppStore } from './store/useAppStore';
import { useAgentInstallStore } from './store/useAgentInstallStore';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { AppSettings } from './components/AppSettings';
import { CliUpdate } from './components/CliUpdate';
import { UpdateNotification } from './components/UpdateNotification';
import { WslMissingCommandsNotice } from './components/WslMissingCommandsNotice';
import { AGENT_MODULES } from './agents/index';
import { ToolsHome } from './components/ToolsHome';
import { TOOL_GROUPS, TOOLS_HOME_PATH } from './tools/index';
import { APP_SETTINGS_PATH, CLI_UPDATE_PATH } from './utils/paths';

const isDev = import.meta.env.DEV;
const Router = isDev ? BrowserRouter : HashRouter;

export const App: React.FC = () => {
    const { theme, setTheme, setLanguage } = useAppStore();
    const { i18n } = useTranslation();
    // 保存済み設定の読込完了フラグ。完了までは描画しない（既定値での一瞬の表示を防ぐ）
    const [settingsLoaded, setSettingsLoaded] = useState(false);

    // ~/.agent_cli_devkit/settings.json の保存値を優先し、未保存の場合のみ OS の設定を引き継ぐ
    useEffect(() => {
        const loadSettings = async () => {
            try {
                const saved = await window.agentCliDevkit.appSettings.read();

                const theme =
                    saved.theme === 'light' || saved.theme === 'dark'
                        ? saved.theme
                        : await window.agentCliDevkit.system.getTheme();
                setTheme(theme);

                let language: 'en' | 'ja';
                if (saved.language === 'en' || saved.language === 'ja') {
                    language = saved.language;
                } else {
                    const systemLocale = await window.agentCliDevkit.system.getLocale();
                    language = systemLocale.startsWith('ja') ? 'ja' : 'en';
                }
                setLanguage(language);
                i18n.changeLanguage(language);
            } catch (error) {
                console.error('Failed to load app settings:', error);
            } finally {
                setSettingsLoaded(true);
            }
        };

        loadSettings();
    }, [setTheme, setLanguage, i18n]);

    // agent ごとのインストールの判定は起動時に 1 回だけ行う（タイトルバーとダッシュボードの表示に使う）
    useEffect(() => {
        void useAgentInstallStore.getState().load();
    }, []);

    const muiTheme = useMemo(
        () =>
            createTheme({
                palette: {
                    mode: theme,
                },
                // ボタンとタブは文言の大文字小文字のまま表示する。
                typography: {
                    button: {
                        textTransform: 'none',
                    },
                },
            }),
        [theme]
    );

    if (!settingsLoaded) {
        return null;
    }

    return (
        <ThemeProvider theme={muiTheme}>
            <CssBaseline enableColorScheme />
            <Router>
                <Layout>
                    <WslMissingCommandsNotice />
                    <Routes>
                        <Route path='/' element={<Dashboard />} />
                        <Route path={APP_SETTINGS_PATH} element={<AppSettings />} />
                        <Route path={TOOLS_HOME_PATH} element={<ToolsHome />} />
                        <Route path={CLI_UPDATE_PATH} element={<CliUpdate />} />
                        {/* 各 agent と開発ツールの機能ルートは registry から生成する。同じ部品を使う画面の間の移動でも状態を引き継がないよう、
                            画面の要素にルートごとの key を付ける */}
                        {[...AGENT_MODULES, ...TOOL_GROUPS].flatMap(module =>
                            module.features.map(feature => (
                                <Route
                                    key={feature.path}
                                    path={feature.path}
                                    element={<React.Fragment key={feature.path}>{feature.element}</React.Fragment>}
                                />
                            ))
                        )}
                    </Routes>
                </Layout>
                <UpdateNotification />
            </Router>
        </ThemeProvider>
    );
};
