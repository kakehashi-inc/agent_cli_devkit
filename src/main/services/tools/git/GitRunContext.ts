import type { GitProgress } from '../../../../shared/tools/git/types';
import type { GitExecutor } from './exec/GitExecutor';

// 同時に処理するリポジトリ（プロジェクト）の数
export const RUN_CONCURRENCY = 4;

/** 1 回の実行（確認または実行）の進捗通知と中止を扱う。 */
export class GitRunContext {
    private readonly controller = new AbortController();
    private done = 0;
    private total = 0;

    constructor(
        readonly runId: string,
        private readonly emit: (progress: GitProgress) => void
    ) {}

    get signal(): AbortSignal {
        return this.controller.signal;
    }

    get cancelled(): boolean {
        return this.controller.signal.aborted;
    }

    cancel(): void {
        this.controller.abort();
    }

    /** 処理する件数を決め、進捗を 0 から数え直す。 */
    begin(total: number, current = ''): void {
        this.done = 0;
        this.total = total;
        this.emit({ runId: this.runId, done: 0, total, current });
    }

    /** 処理中の対象を知らせる。 */
    working(current: string): void {
        this.emit({ runId: this.runId, done: this.done, total: this.total, current });
    }

    /** 1 件終わったことを知らせる。 */
    step(current: string): void {
        this.done += 1;
        this.emit({ runId: this.runId, done: this.done, total: this.total, current });
    }

    /** 段階ごとの記録を知らせる。 */
    log(message: string): void {
        this.emit({ runId: this.runId, done: this.done, total: this.total, current: '', log: message });
    }
}

/**
 * items を最大 workers.length 件ずつ並行して処理し、items と同じ順の結果を返す。
 * 各作業者は自分の executor を使う。中止されたら新しい項目を始めず、それまでに終わった結果だけを返す。
 * discardInterrupted なら、処理中に中止された項目（実行中のコマンドが止められて結果が不完全なもの）の結果も捨てる。
 */
export async function runPool<T, R>(
    items: T[],
    workers: GitExecutor[],
    ctx: GitRunContext,
    label: (item: T) => string,
    task: (exec: GitExecutor, item: T) => Promise<R>,
    discardInterrupted: boolean
): Promise<R[]> {
    const results: (R | undefined)[] = new Array(items.length);
    let next = 0;
    // 最初に起きた例外。起きたら新しい項目を始めず、処理中の項目が終わるのを待ってから投げ直す
    let failure: { error: unknown } | null = null;
    ctx.begin(items.length);
    const worker = async (exec: GitExecutor) => {
        while (!ctx.cancelled && failure === null && next < items.length) {
            const index = next;
            next += 1;
            ctx.working(label(items[index]));
            let result: R;
            try {
                result = await task(exec, items[index]);
            } catch (error) {
                failure ??= { error };
                return;
            }
            if (discardInterrupted && ctx.cancelled) return;
            results[index] = result;
            ctx.step(label(items[index]));
        }
    };
    await Promise.all(workers.slice(0, Math.max(1, Math.min(workers.length, items.length))).map(worker));
    if (failure !== null) throw (failure as { error: unknown }).error;
    return results.filter((result): result is R => result !== undefined);
}
