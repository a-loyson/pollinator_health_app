import { API_URL } from "../config";
import { getAuthHeader } from "./authHeader";

// Categories returned by the backend's /api/screen-image/ check.
export const SCREEN = {
  NOT_FLOWER: "not_flower",
  FLOWER_NOT_SOLIDAGO: "flower_not_solidago",
  POSSIBLE_SOLIDAGO: "possible_solidago",
  // Client-side only: the check couldn't run (offline, server/OpenAI error).
  UNAVAILABLE: "unavailable",
};

const TIMEOUT_MS = 25000;

/**
 * Asks the backend whether an uploaded photo could plausibly be a Solidago,
 * before the on-device species model runs (that model only knows the 18
 * Solidago species, so it would otherwise "identify" anything).
 *
 * Never throws: on any failure it resolves to { category: "unavailable" } so
 * the caller can fail open and still run the species prediction.
 *
 * @param {string} imageUrl Firebase Storage download URL of the photo.
 * @returns {Promise<{category: string, reason?: string}>}
 */
export async function screenImage(imageUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const authHeader = await getAuthHeader();
    const res = await fetch(`${API_URL}/api/screen-image/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader },
      body: JSON.stringify({ image_url: imageUrl }),
      signal: controller.signal,
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok || !Object.values(SCREEN).includes(body.category)) {
      console.log("Photo screening unavailable:", res.status, body.error);
      return { category: SCREEN.UNAVAILABLE };
    }
    return { category: body.category, reason: body.reason || "" };
  } catch (e) {
    console.log("Photo screening failed:", e.message);
    return { category: SCREEN.UNAVAILABLE };
  } finally {
    clearTimeout(timer);
  }
}
