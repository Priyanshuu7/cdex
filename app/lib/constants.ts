import { Connection } from "@solana/web3.js";
import axios from "axios";
import { SUPPORTED_TOKENS } from "./tokens";

let LAST_UPDATED: number | null = null;
let prices: {[key: string]: {
    price: string;
}} = {};

const TOKEN_PRICE_REFRESH_INTERVAL = 60 * 1000; // every 60s

export const connection = new Connection("https://solana-mainnet.g.alchemy.com/v2/xtFYKEmMsR1XSwLG2ytcTEfoWgzPXGaO");

export async function getSupportedTokens() {
    // Refresh prices if we've never fetched yet, or if the refresh interval has passed
    if (!LAST_UPDATED || new Date().getTime() - LAST_UPDATED > TOKEN_PRICE_REFRESH_INTERVAL) {
        try {
            const response = await axios.get("https://lite-api.jup.ag/price/v3?ids=So11111111111111111111111111111111111111112,EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v,Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
            // Normalize prices into a flat map keyed by token id (mint). If the API provides symbol/name inside the
            // price object, also index by that to make lookups robust (e.g., by mint or by name).
            const raw = response.data?.data ?? {};
            const normalized: typeof prices = {};
            Object.entries(raw).forEach(([k, v]: any) => {
                normalized[k] = v;
                if (v && typeof v === 'object') {
                    if (v.symbol) normalized[v.symbol] = v;
                    if (v.name) normalized[v.name] = v;
                }
            });
            prices = normalized;
            LAST_UPDATED = new Date().getTime();
        } catch(e) {
            console.log("Failed to fetch prices from Jupiter API:", e);
        }
    }
    // prices is keyed by token ids (mint strings) returned by the API. Use the mint as the lookup key.
    return SUPPORTED_TOKENS.map(s => ({
        ...s,
        // Try mint, then token name/symbol, then fall back to the bundled static price
        price: (prices[s.mint]?.price) ?? (prices[s.name]?.price) ?? s.price
    }))

}

getSupportedTokens();