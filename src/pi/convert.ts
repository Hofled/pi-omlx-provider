import { ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import { ModelStatus, ModelType } from "../omlx/api";
import { InputType } from "./types";

function modelTypeToInputTypes(modelType: ModelType): InputType[] {
    switch (modelType) {
        case ModelType.LLM:
            return ["text"];
        case ModelType.VLM:
            return ["text", "image"]
        default:
            return [];
    }
}

export function modelStatusToProviderModelConfig(modelStatus: ModelStatus): ProviderModelConfig {
    return {
        id: modelStatus.id,
        name: modelStatus.id,
        reasoning: !!modelStatus.reasoning_efforts?.length,
        input: modelTypeToInputTypes(modelStatus.model_type),
        cost: {
            output: 0,
            input: 0,
            cacheRead: 0,
            cacheWrite: 0,
        },
        contextWindow: modelStatus.max_context_window ?? 0,
        maxTokens: modelStatus.max_tokens ?? 0,
    }
}