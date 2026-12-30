export function serve(port?: number, rules?: string): Promise<{ server: import("node:http").Server; address: string }>;
