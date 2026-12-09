import path from "node:path";
import fs from "node:fs/promises";
import { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { createOMLXProviderConfig, getConfig, OMLXConfig, saveConfig } from "../omlx/config";
import { getModelsStatus } from "../omlx/api";
import { modelStatusToProviderModelConfig } from "./convert";

interface ExtensionPiCommand {
    name: string;
    description: string;
    handler: (args: string, ctx: ExtensionCommandContext, pi: ExtensionAPI) => Promise<void>;
}

const command: ExtensionPiCommand = {
    name: "omlx",
    description: "Manage the oMLX provider (setup, status, list, reload, ca)",
    handler: async (args: string, ctx: ExtensionCommandContext, pi: ExtensionAPI): Promise<void> => {
        const [commandName, ...rest] = args.split(" ");

        const loadedConfig = await getConfig()

        if (!loadedConfig) {
            ctx.ui.notify("🚫 oMLX not configured. Run /omlx setup", "warning");
            return;
        }

        if (!commandName || commandName === "status") {
            ctx.ui.notify(
                `oMLX: ${loadedConfig.baseUrl}\n` +
                `Models: ${(loadedConfig.modelConfigs ?? []).map(m => m.id).join(", ") || "none"}\n` +
                `CA: ${loadedConfig.caCertPath ?? "(default trust store)"}\n` +
                `Insecure: ${loadedConfig.insecure ? "yes" : "no"}`
                , "info"
            );
            return;
        }

        if (commandName === "list") {
            const models = loadedConfig.modelConfigs ?? [];
            if (models.length === 0) {
                ctx.ui.notify("oMLX: no models in the saved configuration", "info");
                return;
            }

            ctx.ui.notify(`oMLX model configurations (${models.length})\n${JSON.stringify(models, null, 2)}`, "info");
            return;
        }

        if (commandName === "setup") {
            ctx.ui.notify("🔧 Setting up oMLX provider...", "info");

            const baseUrl = await ctx.ui.input("Enter oMLX server URL:", "http://localhost:8080");

            if (!baseUrl) {
                ctx.ui.notify("Setup cancelled", "warning");
                return;
            }

            const apiToken = await ctx.ui.input("Enter API token (leave empty if disabled):", "") ?? "";

            try {
                const modelsStatusResp = await getModelsStatus(baseUrl, apiToken);
                if (!modelsStatusResp.ok) {
                    ctx.ui.notify(`❌ Failed fetching models: ${modelsStatusResp.error}`)
                    return;
                }

                if (modelsStatusResp.data.model_count === 0) {
                    ctx.ui.notify("❌ No models found. Check your oMLX server.", "error");
                    return;
                }

                const models = modelsStatusResp.data.models;

                ctx.ui.notify(
                    `✅ Found ${modelsStatusResp.data.model_count} models:\n${models.map(m => `  • ${m.id}`).join('\n')}`,
                    "info"
                );

                const providerModelConfigs = models.map(modelStatusToProviderModelConfig);

                const newConfig: OMLXConfig = {
                    baseUrl,
                    apiToken,
                    modelConfigs: providerModelConfigs,
                };

                await saveConfig(newConfig);
                ctx.ui.notify("✅ oMLX configured successfully!", "info");

                pi.registerProvider("omlx", createOMLXProviderConfig(newConfig, providerModelConfigs));
                ctx.ui.notify("🔄 oMLX provider registered with Pi", "info");

            } catch (error) {
                ctx.ui.notify(`❌ Setup failed: ${error instanceof Error ? error.message : error}`, "error");
            }
            return;
        }

        if (commandName === "ca") {
            if (!rest[0] || rest[0] === "status") {
                ctx.ui.notify(
                    `CA current: ${loadedConfig.caCertPath ?? "(default trust store)"}\n` +
                    `Insecure: ${loadedConfig.insecure ? "yes" : "no"}`,
                    "info"
                );
                return;
            }
            const arg = rest[0];
            if (!arg.trim()) throw new Error("Please provide a file path to the CA bundle, or 'off'.");
            let tls: { ca?: string; rejectUnauthorized: boolean };
            if (!arg.toLowerCase().startsWith("off")) {
                if (!arg.startsWith("/") && !path.isAbsolute(arg)) {
                    throw new Error("The CA file must be an absolute path, or start with '/'.");
                }
                tls = { ca: await fs.readFile(arg, "utf-8"), rejectUnauthorized: true };
            } else {
                tls = { rejectUnauthorized: false };
            }

            let newConfig = loadedConfig;
            newConfig.caCertPath = tls.ca;
            newConfig.insecure = !tls.rejectUnauthorized;
            await saveConfig(newConfig);
            ctx.ui.notify(`oMLX/CA configured: ${arg}`, "info");
            return;
        }

        if (commandName === "reload") {
            const modelsStatusResp = await getModelsStatus(loadedConfig.baseUrl, loadedConfig.apiToken);
            if (!modelsStatusResp.ok) {
                ctx.ui.notify(`❌ oMLX: unable to fetch models: ${modelsStatusResp.error}`, "error");
                return;
            }

            const providerModelConfigs = modelsStatusResp.data.models.map(modelStatusToProviderModelConfig);
            let newConfig = loadedConfig;
            newConfig.modelConfigs = providerModelConfigs;
            await saveConfig(newConfig);

            ctx.ui.notify(`✅ oMLX provider reloaded with ${modelsStatusResp.data.model_count} models`, "info");
            return;
        }

        ctx.ui.notify(`Unknown command: /omlx ${commandName}`, "warning");
    }
};

export default command;
