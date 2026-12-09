import http from "node:http";
import https from "node:https";
import fs from "node:fs/promises";

export const TIMEOUT_MS = 15000;

interface ClusterStatus {
    deployment_id: string;
    world_size: number;
    tensor_parallel_size: number;
    pipeline_stages: number;
    strategy: "tensor" | "pipeline" | "hybrid";
    backend: string;
    target_context_tokens: number;
    profile: string;
}

export const ModelType = {
    LLM: "llm",
    VLM: "vlm",
    Embedding: "embedding",
    Reranker: "reranker",
    AudioSTT: "audio_stt",
    AudioTTS: "audio_tts",
    AudioSTS: "audio_sts",
    Decision: "decision",
    Markitdown: "markitdown"
} as const;

export type ModelType = typeof ModelType[keyof typeof ModelType];

export const EngineType = {
    Batched: "batched",
    VLM: "vlm",
    Embedding: "embedding",
    Reranker: "reranker",
    AudioSTT: "audio_stt",
    AudioTTS: "audio_tts",
    AudioSTS: "audio_sts",
    Decision: "decision",
    Markitdown: "markitdown",
} as const;

export type EngineType = typeof EngineType[keyof typeof EngineType];

export interface ModelStatus {
    // Base fields from EnginePool.get_status()  
    id: string;
    model_path: string;
    loaded: boolean;
    is_loading: boolean;
    loading_started_at: number | null;
    estimated_size: number;
    resident_estimated_size?: number; // absent on the builtin markitdown entry  
    distributed?: boolean; // absent on the builtin markitdown entry  
    cluster?: ClusterStatus | null;
    actual_size: number;
    external_engine?: unknown | null; // absent on the builtin markitdown entry  
    pinned: boolean;
    engine_type: EngineType;
    model_type: ModelType;
    config_model_type: string;
    realtime_stt?: boolean; // absent on the builtin markitdown entry  
    realtime_voice?: boolean; // absent on the builtin markitdown entry  
    model_context_length?: number | null;
    is_helper?: boolean;
    thinking_default: boolean | null;
    preserve_thinking_default: boolean | null;
    reasoning_efforts?: string[] | null;
    source_type: string;
    source_repo_id: string | null;
    model_format?: string | null;
    source_path?: string | null;
    last_access: number | null;

    // Fields added by the /v1/models/status route handler  
    max_context_window: number | null;
    reasoning_levels?: string[]; // not set on the builtin markitdown entry  
    max_tokens: number | null;
    is_favorite: boolean;
    is_hidden: boolean;
    model_alias?: string; // only present when a base ModelSettings.model_alias exists  

    // Present only on profile-alias entries (copies of the source model's  
    // object with these fields added and `id` overridden)  
    source_model_id?: string;
    profile_name?: string;
    profile_api_name?: string;
    profile_display_name?: string;
}

interface ModelsStatusResponse {
    final_ceiling: number;
    current_model_memory: number;
    model_count: number;
    loaded_count: number;
    load_seconds_per_gb_estimate: number;
    load_time_observations: unknown[];
    models: ModelStatus[];
}

type HttpResult<T> =
    | { ok: true; data: T; status: number }
    | { ok: false; error: string; status: number };

const modelsStatusSubpath = "/models/status";

export async function getModelsStatus(baseUrl: string, apiToken: string): Promise<HttpResult<ModelsStatusResponse>> {
    const response = await omlxRequest(baseUrl, apiToken, modelsStatusSubpath);
    if (response.status < 200 || response.status >= 300) {
        return {
            error: `HTTP ${response.status} from ${baseUrl}${modelsStatusSubpath}: ${response.body.slice(0, 200)}`,
            status: response.status,
            ok: false,
        }
    }

    return {
        ok: true,
        status: response.status,
        data: JSON.parse(response.body)
    };
}

interface OMLXResponse {
    status: number;
    body: string;
};

/** Minimal JSON-over-HTTP client with configurable trust. */
export async function omlxRequest(
    baseUrl: string,
    apiToken: string,
    subPath: string,
    init: { method?: string; body?: unknown; } = {},
    insecure?: boolean,
    caCertPath?: string) {
    const target = new URL(`${baseUrl.replace(/\/+$/, "")}${subPath}`);
    const lib = target.protocol === "https:" ? https : http;
    const tls = await loadTLSOptions(insecure, caCertPath);
    const payload = init.body === undefined ? undefined : JSON.stringify(init.body);

    return new Promise<OMLXResponse>((resolve, reject) => {
        const req = lib.request(target, {
            method: init.method ?? "GET",
            headers: {
                "Authorization": `Bearer ${apiToken}`,
                "Content-Type": "application/json",
                "Accept": "application/json",
                ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
            },
            // Node's http/https agents accept the same options as tls.connect.
            ...(tls.ca || !tls.rejectUnauthorized ? { ca: tls.ca, rejectUnauthorized: tls.rejectUnauthorized } : {}),
            timeout: TIMEOUT_MS,
        }, res => {
            let text = "";
            res.setEncoding("utf8");
            res.on("data", chunk => { text += chunk; });
            res.on("end", () => {
                resolve({ status: res.statusCode ?? 0, body: text });
            });
        });

        req.on("timeout", () => req.destroy(new Error(`Request timed out after ${TIMEOUT_MS}ms`)));
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

interface TLSOptions {
    ca?: string;
    rejectUnauthorized: boolean;
}

/** TLS options for our own discovery requests. */
export async function loadTLSOptions(insecure?: boolean, caCertPath?: string) {
    const tls: TLSOptions = { rejectUnauthorized: true };

    if (insecure) tls.rejectUnauthorized = false;

    if (caCertPath) {
        tls.ca = await fs.readFile(caCertPath, "utf-8").catch(() => {
            throw new Error(`Unable to read CA bundle at ${caCertPath}`);
        });
    }

    return tls;
}
