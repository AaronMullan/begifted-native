import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { loadAIConfig } from "../_shared/ai-config-loader.ts";
import { callAI, getApiKey } from "../_shared/ai-client.ts";
import type { AIMessage } from "../_shared/ai-client.ts";
import { internalErrorResponse } from "../_shared/error-response.ts";
import {
  forbiddenResponse,
  isAdmin,
  requireUser,
} from "../_shared/require-user.ts";

// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
// @ts-ignore - Deno environment variables are resolved at runtime
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CATEGORY_GUIDANCE: Record<string, string> = {
  gift_generation_system: `This prompt powers a gift recommendation engine.
- Preserve the JSON output schema expectations (suggestions array with name, retailer, url, etc.)
- Preserve the product specificity requirements unless explicitly asked to change them
- Keep product URL and retailer constraints intact`,
  add_recipient_conversation: `This prompt guides a conversational flow for adding a new gift recipient.
- Preserve the stage-based response structure (Discovery → Enrichment → Ready)
- Keep the prescriptive templates intact unless explicitly asked to change them
- Maintain the template variables: {{contextInfo}}, {{conversationHistory}}, {{messageCount}}`,
  occasion_recommendations: `This prompt ranks product-verified core occasion candidates and picks discovery suggestions from an approved anchor list for a recipient.
- Preserve the JSON output format: primaryOccasions items reference candidates by "key"; additionalSuggestions items are objects bound to an "anchorOccasion" key
- Keep the rules that required candidates must always be included and that occasions, dates, and anchors outside the provided lists must never be invented
- Maintain the template variables: {{today}}, {{name}}, {{relationship}}, {{birthday}}, {{interests}}, {{coreCandidates}}, {{availableDiscoveryAnchors}}`,
  user_preferences_extraction: `This prompt extracts a structured giver profile (user CIS) from natural language.
- Preserve the JSON output schema: user_summary (string), taste_and_world (string[]), care_and_relationship_style (string[]), giver_style_implications (string[]), things_to_avoid (string[]), confidence ("low"|"medium"|"high")
- user_summary must be free-text 2-4 sentences in the user's voice, NOT categories or enum values
- This prompt has no template variables — user text is sent as a separate message`,
};

const META_SYSTEM_PROMPT = `You are a prompt engineering assistant. Your job is to help refine and improve system prompts used in a gift-planning app.

You will receive:
1. The current system prompt being used
2. A user instruction describing what they want to change
3. Chat history of previous refinement iterations

Your task:
- Rewrite the FULL system prompt incorporating the requested changes
- Keep the prompt clear, well-structured, and effective

Return your response as a JSON object with exactly these fields:
{
  "revisedPrompt": "The full rewritten system prompt text",
  "explanation": "A brief 1-2 sentence proposal describing what you would change and why — phrase it as a suggestion awaiting approval (e.g. 'I'd propose to...' or 'Here's what I suggest changing: ...')"
}`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { user, errorResponse } = await requireUser(req, corsHeaders);
    if (errorResponse) return errorResponse;
    if (!(await isAdmin(user.id))) return forbiddenResponse(corsHeaders);

    const {
      currentPrompt,
      userInstruction,
      chatHistory,
      promptCategory,
      overrideProvider,
      overrideModel,
    } = await req.json();

    if (!currentPrompt || !userInstruction) {
      return new Response(
        JSON.stringify({
          error:
            "Missing required fields: currentPrompt and userInstruction are required",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    // Build category-specific system prompt
    const categoryGuidance =
      promptCategory && CATEGORY_GUIDANCE[promptCategory]
        ? `\n\nCATEGORY-SPECIFIC GUIDANCE:\n${CATEGORY_GUIDANCE[promptCategory]}`
        : CATEGORY_GUIDANCE.gift_generation_system
          ? `\n\nCATEGORY-SPECIFIC GUIDANCE:\n${CATEGORY_GUIDANCE.gift_generation_system}`
          : "";

    // Build messages for the LLM
    const messages: { role: string; content: string }[] = [
      { role: "system", content: META_SYSTEM_PROMPT + categoryGuidance },
    ];

    // Include chat history for context on previous iterations
    if (chatHistory && Array.isArray(chatHistory)) {
      for (const msg of chatHistory) {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    // Current refinement request
    messages.push({
      role: "user",
      content: `Here is the current system prompt:\n\n---\n${currentPrompt}\n---\n\nPlease make the following change: ${userInstruction}`,
    });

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
      messages: messages as AIMessage[],
      maxTokens: 2048,
      temperature: 0.7,
      jsonMode: true,
    });

    const result = JSON.parse(rawContent);

    return new Response(
      JSON.stringify({
        revisedPrompt: result.revisedPrompt,
        explanation: result.explanation,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return internalErrorResponse("refine-prompt", error, corsHeaders);
  }
});
