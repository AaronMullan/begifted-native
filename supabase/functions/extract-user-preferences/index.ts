// @ts-ignore - Deno HTTP imports are resolved at runtime
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { loadActivePrompt } from "../_shared/prompt-loader.ts";
import { loadAIConfig } from "../_shared/ai-config-loader.ts";
import type { Provider } from "../_shared/ai-config-loader.ts";
import { callAI, getApiKey, AIRefusalError } from "../_shared/ai-client.ts";
import {
  internalErrorResponse,
  safetyDeclinedResponse,
} from "../_shared/error-response.ts";
import {
  forbiddenResponse,
  isAdmin,
  requireUser,
} from "../_shared/require-user.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function parseOpenAIJSON(content: string): Record<string, unknown> {
  let cleanContent = content.trim();
  if (cleanContent.startsWith("```json")) {
    cleanContent = cleanContent
      .replace(/^```json\s*/, "")
      .replace(/\s*```$/, "");
  } else if (cleanContent.startsWith("```")) {
    cleanContent = cleanContent.replace(/^```\s*/, "").replace(/\s*```$/, "");
  }
  return JSON.parse(cleanContent);
}

type ExtractUserPreferencesRequest = {
  text?: unknown;
  customSystemPrompt?: string;
  overrideProvider?: Provider;
  overrideModel?: string;
};

/**
 * Validated shape stored in user_preferences.user_summary. The field set is
 * defined by the active `user_preferences_extraction` prompt in
 * system_prompt_versions (mirrored by the hardcoded fallback below).
 */
type UserSummaryPayload = {
  user_summary: string;
  taste_and_world: string[];
  care_and_relationship_style: string[];
  giver_style_implications: string[];
  things_to_avoid: string[];
  default_emotional_tone: string;
  confidence: string;
};

type ExtractUserPreferencesResponse = {
  user_summary: UserSummaryPayload;
  // Playground-only debug fields, present when customSystemPrompt was sent.
  resolvedSystemPrompt?: string;
  userInput?: string;
  rawResponse?: string;
  modelUsed?: { provider: string; model: string };
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { user, errorResponse } = await requireUser(req, corsHeaders);
    if (errorResponse) return errorResponse;

    const rateLimited = await enforceRateLimit(
      user.id,
      "extract-user-preferences",
      corsHeaders
    );
    if (rateLimited) return rateLimited;

    const { text, customSystemPrompt, overrideProvider, overrideModel } =
      (await req.json()) as ExtractUserPreferencesRequest;

    // Prompt and model overrides are Playground tools: they would otherwise let
    // any signed-in account run arbitrary prompts on our provider keys.
    const usesPlaygroundFields = [
      customSystemPrompt,
      overrideProvider,
      overrideModel,
    ].some((v) => v != null);
    if (usesPlaygroundFields && !(await isAdmin(user.id))) {
      return forbiddenResponse(corsHeaders);
    }

    if (!text || typeof text !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing required field: text" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    const HARDCODED_FALLBACK = `You are a user-CIS extraction assistant for BeGifted, a personal gifting concierge.

Given a user's natural-language onboarding response, extract a profile that helps BeGifted make thoughtful, specific gift recommendations.

Return ONLY valid JSON:

{
  "user_summary": "A concise 2-4 sentence summary of the user as a person and giver, preserving their voice and priorities.",
  "taste_and_world": ["Stable signals about the user's taste, lifestyle, interests, or aesthetic preferences."],
  "care_and_relationship_style": ["Signals about how the user notices, values, or supports other people."],
  "giver_style_implications": ["Practical implications for how BeGifted should choose and frame recommendations."],
  "things_to_avoid": ["Any stated dislikes, constraints, or recommendation types to avoid."],
  "default_emotional_tone": "A short free-form phrase (2-5 words) describing the emotional tone this user's gifts tend to carry, used as the default tone for new recipients (e.g. \\"warm and personal\\", \\"playful and a little nostalgic\\", \\"practical and understated\\"). Infer it from how they describe their taste and how they care for others. Empty string if there is no signal.",
  "confidence": "low"
}`;

    // Use custom prompt (playground testing) > DB active version > hardcoded fallback
    const systemPrompt = customSystemPrompt
      ? customSystemPrompt
      : await loadActivePrompt(
          supabaseUrl,
          supabaseServiceKey,
          "user_preferences_extraction",
          HARDCODED_FALLBACK
        );

    const { provider, model } = await loadAIConfig(
      supabaseUrl,
      supabaseServiceKey,
      {
        provider: overrideProvider,
        model: overrideModel,
      }
    );
    const apiKey = getApiKey(provider);
    const rawContent = await callAI(provider, model, apiKey, {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text },
      ],
      maxTokens: 1024,
      temperature: 0.3,
      jsonMode: true,
    });

    const extracted = parseOpenAIJSON(rawContent);

    const toStringArray = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((s): s is string => typeof s === "string")
        : [];

    const result: ExtractUserPreferencesResponse = {
      user_summary: {
        user_summary:
          typeof extracted.user_summary === "string"
            ? extracted.user_summary
            : "",
        taste_and_world: toStringArray(extracted.taste_and_world),
        care_and_relationship_style: toStringArray(
          extracted.care_and_relationship_style
        ),
        giver_style_implications: toStringArray(
          extracted.giver_style_implications
        ),
        things_to_avoid: toStringArray(extracted.things_to_avoid),
        default_emotional_tone:
          typeof extracted.default_emotional_tone === "string"
            ? extracted.default_emotional_tone.trim()
            : "",
        confidence:
          typeof extracted.confidence === "string"
            ? extracted.confidence
            : "low",
      },
    };

    // Playground requests pass `customSystemPrompt`. Surface the full pipeline
    // so admins can see exactly what was sent and what the model returned.
    if (customSystemPrompt) {
      result.resolvedSystemPrompt = systemPrompt;
      result.userInput = text;
      result.rawResponse = rawContent;
      result.modelUsed = { provider, model };
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    if (error instanceof AIRefusalError) {
      return safetyDeclinedResponse(corsHeaders);
    }
    return internalErrorResponse(
      "extract-user-preferences",
      error,
      corsHeaders
    );
  }
});
