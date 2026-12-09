import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";

import { createOMLXProviderConfig, getConfig, saveConfig } from "./omlx/config";
import { getModelsStatus } from "./omlx/api";
import { modelStatusToProviderModelConfig } from "./pi/convert";
import command from './pi/command';

export default function (pi: ExtensionAPI) {
    pi.registerCommand(command.name, {
        description: command.description,
        handler: async (args: string, ctx: ExtensionCommandContext) => {
            await command.handler(args, ctx, pi);
        },
    });

    pi.on("session_start", async (_event: any, ctx: ExtensionContext) => {
        const config = await getConfig();
        if (!config?.baseUrl || !config?.apiToken) return;

        const modelsStatusResp = await getModelsStatus(config.baseUrl, config.apiToken);
        if (!modelsStatusResp.ok) {
            ctx.ui.notify(`❌ oMLX: unable to fetch models: ${modelsStatusResp.error}`, "error");
            return;
        }

        const providerModelConfigs = modelsStatusResp.data.models.map(modelStatusToProviderModelConfig);
        await saveConfig(config);

        pi.registerProvider("omlx", createOMLXProviderConfig(config, providerModelConfigs));
        ctx.ui.notify(`oMLX: discovered ${modelsStatusResp.data.model_count} models`, "info");
    });
}