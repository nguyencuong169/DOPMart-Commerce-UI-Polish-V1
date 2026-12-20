import type { IncomingMessage, ServerResponse } from "node:http";

export const storefrontVersions: ["v1", "v2"];
type Version = (typeof storefrontVersions)[number];
export function enableStorefrontSwitch(html: string): string;
export function storefrontDocument(req: IncomingMessage): { version: Version; chosen: Version | null } | undefined;
export function sendStorefrontDocument(req: IncomingMessage, res: ServerResponse, html: string, chosen: Version | null): void;
