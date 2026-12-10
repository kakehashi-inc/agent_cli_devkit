import { ChildProcess, execFile } from 'child_process';
import { system32Command } from '../../../utils/system32Command';

/** プロセスを子孫ごと止める。Windows は taskkill /T /F、それ以外は SIGTERM を送る。 */
export function stopProcessTree(child: ChildProcess): void {
    if (process.platform === 'win32' && child.pid !== undefined) {
        const args = ['/T', '/F', '/PID', String(child.pid)];
        execFile(system32Command('taskkill.exe'), args, { windowsHide: true }, error => {
            if (error) {
                child.kill();
            }
        });
        return;
    }
    child.kill();
}
