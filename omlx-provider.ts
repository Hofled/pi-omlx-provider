// ~/.pi/agent/extensions/omlx-provider.ts
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const CONFIG_PATH = path.join(os.homedir(), '.pi', 'omlx-config.json');

interface OMLXProviderConfig {
  name: string,
  baseUrl: string,
  apiKey: string,
  api: SupportedAPIs,
  authHeader: boolean,
  models: ModelConfig[]
}

enum SupportedAPIs {
  OpenAICompletions = "openai-completions",
  OpenAIResponses = "openai-responses",
  AnthropicMessages = "anthropic-messages",
  GoogleGenerativeAI = "google-generative-ai"
}

interface Config {
  baseUrl: string,
  apiToken: string,
  defaultModel: string,
  modelConfigs: ModelConfig[],
}

interface ModelConfig {
  id: string,
  name: string,
  reasoning: boolean,
  input: ModelConfigInput[],
  cost: ModelCost,
  contextWindow: number,
  maxTokens: number,
}

enum ModelConfigInput {
  Text = "text",
  Image = "image"
}

interface ModelCost {
  input: number,
  output: number,
  cacheRead: number,
  cacheWrite: number,
}

interface OMLXModel {
  id: string,
  object: string,
  created: number,
  owned_by: string,
  max_model_len: number
}

// --- Config Helpers (File-based storage is a good approach) ---
async function getConfig(): Promise<Config | null> {
  try {
    const data = await fs.readFile(CONFIG_PATH, 'utf-8');
    return JSON.parse(data);
  } catch {
    return null;
  }
}

async function saveConfig(config: Config) {
  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2));
}

// --- oMLX API Helpers ---
async function discoverModels(baseUrl: string, apiToken: string): Promise<OMLXModel[]> {
  try {
    const response = await fetchWithBearerToken(`${baseUrl}/models`, apiToken);
    if (!response.ok) return [];
    const data = await response.json();
    return data.data || [];
  } catch (error) {
    console.error("Failed to discover models:", error);
    return [];
  }
}

async function fetchWithBearerToken(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...options.headers
  };

  const fetchOptions: RequestInit = {
    ...options,
    headers
  };

  try {
    const response = await fetch(url, fetchOptions);
    return response;
  } catch (error) {
    console.error('Fetch error:', error);
    throw error;
  }
}

// --- Provider Configuration Builder ---
function createOMLXProviderConfig(config: Config): OMLXProviderConfig {
  return {
    name: "omlx",
    apiKey: config.apiToken,
    api: SupportedAPIs.OpenAICompletions,
    baseUrl: config.baseUrl,
    authHeader: config.apiToken.length > 0,
    models: config.modelConfigs
  };
}

export default function (pi: ExtensionAPI) {
  // Register the oMLX command
  pi.registerCommand("omlx", {
    description: "Configure and manage oMLX provider",
    handler: async (args: string, ctx: any) => {
      const config = await getConfig();

      // --- Command: status ---
      if (!args || args === "status") {
        if (config?.baseUrl) {
          const models = await discoverModels(config.baseUrl, config.apiToken);
          ctx.ui.notify(
            `✅ oMLX connected to ${config.baseUrl}\n` +
            `📦 ${models.length} models available\n` +
            `🎯 Default model: ${config.defaultModel || 'none'}`,
            "info"
          );
        } else {
          ctx.ui.notify("❌ oMLX not configured. Run /omlx setup", "warning");
        }
        return;
      }

      // --- Command: setup ---
      if (args === "setup") {
        ctx.ui.notify("🔧 Setting up oMLX provider...", "info");

        const baseUrl = await ctx.ui.input("Enter oMLX server URL:", {
          default: "http://localhost:8080"
        });

        if (!baseUrl) {
          ctx.ui.notify("Setup cancelled", "warning");
          return;
        }

        const apiToken = await ctx.ui.input("Enter API token (leave empty if disabled):", {
          default: ""
        });

        try {
          // 1. Discover models
          const models = await discoverModels(baseUrl, apiToken);
          if (models.length === 0) {
            ctx.ui.notify("❌ No models found. Check your oMLX server.", "error");
            return;
          }

          ctx.ui.notify(
            `✅ Found ${models.length} models:\n${models.map(m => `  • ${m.id}`).join('\n')}`,
            "info"
          );

          // 2. Select default model
          const defaultModelId = await ctx.ui.select(
            "Select default model:",
            models.map(m => m.id)
          );

          // 3. (Optional) Configure per-model settings
          const modelConfigs: ModelConfig[] = [];
          for (const model of models) {
            const configure = await ctx.ui.confirm(`Configure settings for ${model.id}?`, "no");
              let defaultContextWindow = 100000;
              let defaultMaxTokens = 32000;
              let defaultReasoning = false;
              let settings = {};

            if (configure) {
              const temp = await ctx.ui.input(`Temperature (0-2) for ${model.id}:`, "1.0");
              if (temp) settings = { ...settings, temperature: parseFloat(temp) };
              const contextWindowInput: string = await ctx.ui.input(`Context window:`, defaultContextWindow);
              if (contextWindowInput) settings = { ...settings, contextWindow: parseInt(contextWindowInput) };
              const maxTokens = await ctx.ui.input(`Max tokens:`, defaultMaxTokens);
              if (maxTokens) settings = { ...settings, maxTokens };
              const reasoning = await ctx.ui.confirm(`Reasoning?`);
              settings = { ...settings, reasoning };
            }

            modelConfigs.push({
              id: model.id,
              name: model.id,
              reasoning: defaultReasoning,
              input: [ModelConfigInput.Text],
              cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
              contextWindow: defaultContextWindow,
              maxTokens: defaultMaxTokens,
              // Include custom settings if any
              ...settings,
            });
          }

          // 4. Save configuration
          const newConfig: Config = {
            baseUrl,
            apiToken,
            defaultModel: defaultModelId || models[0]?.id,
            modelConfigs: modelConfigs,
          };

          await saveConfig(newConfig);
          ctx.ui.notify("✅ oMLX configured successfully!", "success");

          // 5. Register the provider with Pi
          pi.registerProvider("omlx", createOMLXProviderConfig(newConfig));
          ctx.ui.notify("🔄 oMLX provider registered with Pi", "info");

        } catch (error) {
          ctx.ui.notify(`❌ Setup failed: ${error}`, "error");
        }
        return;
      }

      // --- Command: reload ---
      if (args === "reload") {
        if (!config) {
          ctx.ui.notify("❌ No config found. Run /omlx setup first", "error");
          return;
        }

        try {
          const models = await discoverModels(config.baseUrl, config.apiToken);
          ctx.ui.notify(`🔄 Reloaded ${models.length} models`, "info");
          pi.registerProvider("omlx", createOMLXProviderConfig(config));
          ctx.ui.notify("✅ oMLX provider reloaded", "success");
        } catch (error) {
          ctx.ui.notify(`❌ Reload failed: ${error}`, "error");
        }
        return;
      }

      ctx.ui.notify(`❌ Unknown command: /omlx ${args}`, "warning");
    }
  });

  pi.on("session_start", async (_event: any, ctx: any) => {
    try {
      const config = await getConfig();
      if (config?.baseUrl) {
        const models = await discoverModels(config.baseUrl, config.apiToken);
        if (models.length > 0) {
          pi.registerProvider("omlx", createOMLXProviderConfig(config));
          ctx.ui.notify(`✅ oMLX provider registered with ${models.length} models`, "info");
        } else {
          console.log("oMLX: No models found on server");
          ctx.ui.notify("⚠️ oMLX: No models found on server", "warning");
        }
      } else {
        console.log("oMLX: No config found, waiting for /omlx setup");
      }
    } catch (error) {
      console.error("oMLX: Auto-load failed:", error);
    }
  });
}