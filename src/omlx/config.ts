import fs from "node:fs/promises";
import path from "path";
import os from "node:os";
import { ProviderModelConfig, ProviderConfig } from "@earendil-works/pi-coding-agent";

export const CONFIG_PATH = path.join(os.homedir(), '.pi', 'omlx-config.json');

export interface OMLXConfig {
    baseUrl: string;
    apiToken: string;
    modelConfigs: ProviderModelConfig[];
    /** PEM bundle (root + intermediates) used to verify the oMLX server. */
    caCertPath?: string;
    /** Skip certificate verification entirely. Local dev servers only. */
    insecure?: boolean;
}

// --- Config helpers -----------------------------------------------------
export async function getConfig(): Promise<OMLXConfig | null> {
    try {
        return JSON.parse(await fs.readFile(CONFIG_PATH, "utf-8"));
    } catch {
        return null;
    }
}

export async function saveConfig(config: OMLXConfig) {
    await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
    await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
}

export function createOMLXProviderConfig(config: OMLXConfig, models: ProviderModelConfig[]): ProviderConfig {
    return {
        name: "omlx",
        apiKey: config.apiToken,
        api: "openai-completions" as const,
        baseUrl: config.baseUrl.replace(/\/+$/, ""),
        authHeader: config.apiToken.length > 0,
        models: models,
    };
}
