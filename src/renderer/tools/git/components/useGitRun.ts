import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitProgress } from '@shared/tools/git/types';

export type GitRunKind = 'scan' | 'apply';

export interface GitRunState {
    // 実行中の種類（実行していなければ null）
    busy: GitRunKind | null;
    progress: GitProgress | null;
    // 実行中に受け取った段階ごとの記録
    logs: string[];
    // 直前の実行で起きた例外の内容
    error: string | null;
    // runId を発行して fn を実行する。例外のときは null を返し、error に記録する。
    run: <R>(kind: GitRunKind, fn: (runId: string) => Promise<R>) => Promise<R | null>;
    cancel: () => void;
    clearError: () => void;
}

/**
 * Git支援の 1 回の実行（確認または実行）の状態を扱う。進捗の通知を購読し、中止を送る。
 * 画面を離れたときは、読み取りの実行だけを中止する（変更の実行は最後まで続ける）。
 */
export function useGitRun(): GitRunState {
    const [busy, setBusy] = useState<GitRunKind | null>(null);
    const [progress, setProgress] = useState<GitProgress | null>(null);
    const [logs, setLogs] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const current = useRef<{ runId: string; kind: GitRunKind } | null>(null);

    useEffect(() => {
        const unsubscribe = window.agentCliDevkit.gitTools.onProgress(next => {
            if (next.runId !== current.current?.runId) return;
            if (next.log) setLogs(previous => [...previous, next.log as string]);
            else setProgress(next);
        });
        return () => {
            unsubscribe();
            if (current.current?.kind === 'scan') void window.agentCliDevkit.gitTools.cancel(current.current.runId);
        };
    }, []);

    const run = useCallback(async <R>(kind: GitRunKind, fn: (runId: string) => Promise<R>): Promise<R | null> => {
        const runId = crypto.randomUUID();
        current.current = { runId, kind };
        setBusy(kind);
        setProgress(null);
        setLogs([]);
        setError(null);
        try {
            return await fn(runId);
        } catch (caught) {
            console.error('Git tools run failed:', caught);
            setError(caught instanceof Error ? caught.message : String(caught));
            return null;
        } finally {
            current.current = null;
            setBusy(null);
            setProgress(null);
        }
    }, []);

    const cancel = useCallback(() => {
        if (current.current) void window.agentCliDevkit.gitTools.cancel(current.current.runId);
    }, []);

    const clearError = useCallback(() => setError(null), []);

    return { busy, progress, logs, error, run, cancel, clearError };
}
