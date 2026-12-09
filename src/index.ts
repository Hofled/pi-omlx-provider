import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";

import { createOMLXProviderConfig, getConfig, OMLXConfig, saveConfig } from "./omlx/config";
import { getModelsStatus } from "./omlx/api";
import { modelStatusToProviderModelConfig } from "./pi/convert";
import command from './pi/command';

export default async function (pi: ExtensionAPI) {
    pi.registerCommand(command.name, {
        description: command.description,
        handler: async (args: string, ctx: ExtensionCommandContext) => {
            await command.handler(args, ctx, pi);
        },
    });

    const config = await getConfig();
    if (!config?.baseUrl || !config.apiToken) return;

    // Pi resolves the startup model before emitting session_start.
    if (config.modelConfigs?.length) {
        pi.registerProvider("omlx", createOMLXProviderConfig(config));
    }

    pi.on("session_start", async (_event, ctx) => {
        const modelsStatusResp = await getModelsStatus(config.baseUrl, config.apiToken);
        if (!modelsStatusResp.ok) {
            ctx.ui.notify(`❌ oMLX: unable to fetch models: ${modelsStatusResp.error}`, "error");
            return;
        }

        const providerModelConfigs = modelsStatusResp.data.models.map(modelStatusToProviderModelConfig);
        let newConfig: OMLXConfig = { ...config, modelConfigs: providerModelConfigs };
        await saveConfig(newConfig);
        pi.registerProvider("omlx", createOMLXProviderConfig(newConfig));
        ctx.ui.notify(`oMLX: discovered ${modelsStatusResp.data.model_count} models`, "info");
    });
}
