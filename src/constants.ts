const DEVELOPMENT_API_BASE_URL = "http://localhost:5000";
const PRODUCTION_API_BASE_URL = "https://kingofthegalaxy-backend.onrender.com";

export const API_BASE_URL = import.meta.env.DEV
    ? DEVELOPMENT_API_BASE_URL
    : PRODUCTION_API_BASE_URL;

const CLIENT_ID_STORAGE_KEY = "king-of-the-galaxy.client-id";

function getClientId(): string {
    let clientId = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!clientId) {
        clientId = crypto.randomUUID();
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, clientId);
    }
    return clientId;
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const headers = new Headers(init?.headers);
    headers.set("X-Client-ID", getClientId());
    return fetch(input, { ...init, headers });
}