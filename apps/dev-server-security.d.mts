export interface DevServerPolicy { host: string; allowedHosts: string[] }
export function devServerSecurity(env?: Record<string, string | undefined>): DevServerPolicy;
export function isTrustedDevHost(header: unknown, policy?: DevServerPolicy): boolean;
export function frontendSharedFiles(apps: string): string[];
export function importWorkbookFiles(apps: string): string[];
