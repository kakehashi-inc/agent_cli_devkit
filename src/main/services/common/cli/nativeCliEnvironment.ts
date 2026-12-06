import { homedir } from 'os';
import { delimiter, join } from 'path';
import { windowsRegistryPathEntries } from './windowsRegistryPath';

/** Identity of a Windows Path entry: case-insensitive and without trailing backslashes. */
function windowsPathId(entry: string): string {
    return entry.replace(/\\+$/, '').toLowerCase();
}

/**
 * Append the registry Path entries missing from the inherited Path, without changing its priority.
 * The existing variable name (such as `Path`) is kept, because environment variable names are case-insensitive
 * on Windows and a second spelling would leave the child process with only one of them.
 */
async function windowsCliEnvironment(): Promise<NodeJS.ProcessEnv> {
    const pathKey = Object.keys(process.env).find(key => key.toUpperCase() === 'PATH') ?? 'Path';
    const directories = (process.env[pathKey] ?? '').split(delimiter).filter(Boolean);
    const seen = new Set(directories.map(windowsPathId));
    for (const entry of await windowsRegistryPathEntries()) {
        const id = windowsPathId(entry);
        if (seen.has(id)) continue;
        seen.add(id);
        directories.push(entry);
    }
    return { ...process.env, [pathKey]: directories.join(delimiter) };
}

/**
 * The environment for resolving and starting CLIs. Appends to the inherited Path, without changing its priority,
 * the registry Path entries on Windows and the standard CLI installation folders on other platforms.
 */
export async function nativeCliEnvironment(): Promise<NodeJS.ProcessEnv> {
    if (process.platform === 'win32') return windowsCliEnvironment();
    const userHome = homedir();
    const directories = [
        ...(process.env.PATH ?? '').split(delimiter).filter(Boolean),
        join(process.env.BUN_INSTALL || join(userHome, '.bun'), 'bin'),
        join(userHome, '.opencode', 'bin'),
        join(userHome, '.pi', 'agent', 'bin'),
        join(userHome, '.local', 'bin'),
        '/opt/homebrew/bin',
        '/usr/local/bin',
    ];
    return { ...process.env, PATH: [...new Set(directories)].join(delimiter) };
}
