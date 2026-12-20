import { getStoredApiKey } from '@/lib/apiKeyStorage';

export type CharacterRead = { apiKey: string | null; signal?: AbortSignal };

// Axios reads storage synchronously on dispatch. Check it again for retries and later batches.
export function characterReadConfig(read: CharacterRead) {
    if (getStoredApiKey() !== read.apiKey) throw new DOMException('Character access changed', 'AbortError');
    return { signal: read.signal };
}
