// Vercel entry point. `npm run build` creates build/api.js from server/api.ts.
import { handle } from "../build/api.js";

export const POST = (request) => handle(request, request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "?");
