import { execFile } from 'child_process';
import { system32Command } from '../../../utils/system32Command';

// Machine Path then user Path, each expanded and printed on its own line in UTF-8 (registry values may hold
// non-ASCII folder names, which reg.exe would print in the console code page).
const READ_SCRIPT =
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' +
    "foreach ($scope in 'Machine', 'User') { " +
    "[Environment]::ExpandEnvironmentVariables([string][Environment]::GetEnvironmentVariable('Path', $scope)) }";
const READ_TIMEOUT_MS = 15_000;

let entries: Promise<string[]> | null = null;

function readRegistryPath(): Promise<string[]> {
    return new Promise(resolve => {
        execFile(
            system32Command('WindowsPowerShell\\v1.0\\powershell.exe'),
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', READ_SCRIPT],
            { windowsHide: true, timeout: READ_TIMEOUT_MS, encoding: 'utf8' },
            (error, stdout) => {
                if (error) {
                    resolve([]);
                    return;
                }
                resolve(
                    stdout
                        .split(/\r?\n/)
                        .flatMap(line => line.split(';'))
                        .map(entry => entry.trim())
                        .filter(entry => entry.length > 0)
                );
            }
        );
    });
}

/**
 * Start reading the system and user Path values from the Windows registry, once per app run.
 * Processes started from Explorer can inherit a Path without the user part (Explorer drops it when the
 * combined Path is too long), so the registry values are the reference for where CLIs are installed.
 * Does nothing on other platforms.
 */
export function loadWindowsRegistryPath(): void {
    if (process.platform !== 'win32' || entries !== null) return;
    entries = readRegistryPath();
}

/**
 * The Path entries read by loadWindowsRegistryPath, system values first.
 * Empty when the read has not been started, failed, or the platform is not Windows.
 */
export function windowsRegistryPathEntries(): Promise<string[]> {
    return entries ?? Promise.resolve([]);
}
