// @ts-ignore - Deno HTTP imports are resolved at runtime
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { handleConversation } from "./data-extractor.ts";
import {
  extractFullRecipient,
  extractFields,
  extractField,
} from "./extractors.ts";
import { recommendOccasions } from "./occasions.ts";
import { isPreambleDecline, SAFETY_PREAMBLE } from "./prompts.ts";
import { moderationStopKind, readSelfHarm } from "./safety-kind.ts";
import { parseIntakeRules, renderRequiredFields } from "./intake-rules.ts";
import type { IntakeRules } from "./intake-rules.ts";
import { screenInput } from "../_shared/moderation.ts";
import type { ModerationResult } from "../_shared/moderation.ts";
import { recordGateIncident } from "../_shared/safety-incidents.ts";

import {
  hasOnlyChatRoles,
  isPartOfStoredName,
  parseOpenAIJSON,
} from "./utils.ts";
import { loadAIConfig, type AIOverride } from "../_shared/ai-config-loader.ts";
import {
  internalErrorResponse,
  safetyDeclinedResponse,
} from "../_shared/error-response.ts";
import {
  forbiddenResponse,
  isAdmin,
  loadPlaygroundRecipient,
  PLAYGROUND_RECIPIENT_REFUSAL,
  requireUser,
} from "../_shared/require-user.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import {
  callAI,
  getApiKey,
  CONVERSATION_MODEL,
  AIRefusalError,
  type Provider,
} from "../_shared/ai-client.ts";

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

// The onboarding "about you" answer is one free-text reply; the cap keeps a
// client from smuggling an arbitrarily long prompt in through it.
const ABOUT_GIVER_MAX_CHARS = 2000;

// ── Standalone add-occasion handlers (completely separate from recipient flows) ──

async function handleAddOccasionConversation(
  messages: { role: string; content: string }[],
  recipientName: string | null,
  aiOverride?: AIOverride
) {
  const nameRef = recipientName ? ` for ${recipientName}` : "";

  const systemPrompt = `You are a concise assistant that adds calendar occasions${nameRef}. The recipient ALREADY exists — do NOT ask about names, relationships, interests, birthdays, gifts, or anything else. Your ONLY job: identify the occasion type and its date.

Rules:
- Known holiday (Christmas, St. Patrick's Day, Mother's Day, etc.) → confirm with its standard date immediately. Example: "Got it — St. Patrick's Day, March 17! Tap the button below to save."
- Personal occasion WITH a date (e.g., "anniversary June 15") → confirm. Example: "Anniversary on June 15 — tap below to save!"
- Personal occasion WITHOUT a date → ask ONLY for the date. Example: "When is the anniversary?"
- Max 1–2 sentences per response. Never mention gifts, relationships, or the person's details.`;

  const provider: Provider =
    aiOverride?.provider && aiOverride?.model ? aiOverride.provider : "openai";
  const model =
    aiOverride?.provider && aiOverride?.model
      ? aiOverride.model
      : CONVERSATION_MODEL;
  const apiKey = getApiKey(provider);
  const reply = await callAI(provider, model, apiKey, {
    messages: [
      { role: "system", content: `${SAFETY_PREAMBLE}\n\n${systemPrompt}` },
      ...messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ],
    maxTokens: 150,
    temperature: 0.3,
  });
  if (isPreambleDecline(reply)) throw new AIRefusalError(reply);
  // Show the save button after the first AI response (user has stated the occasion)
  const userMessages = messages.filter((m) => m.role === "user");
  const shouldShowNextStepButton = userMessages.length >= 1;

  return { reply, shouldShowNextStepButton, conversationContext: null };
}

async function handleAddOccasionExtract(
  messages: { role: string; content: string }[],
  aiOverride?: AIOverride
) {
  const conversationHistory = messages
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  const prompt = `Extract the occasion from this conversation. Return ONLY JSON, no markdown:
{
  "occasion_type": "lowercase_snake_case (e.g. christmas, st_patricks_day, anniversary, mothers_day)",
  "date": "YYYY-MM-DD or null"
}

Conversation:
${conversationHistory}`;

  // Any failure here — empty LLM content, non-2xx, timeout, or unparseable
  // JSON — must NOT propagate to the top-level 500 catch: that dead-ends the
  // add-occasion flow with no way forward. Fall back to a usable "custom"
  // occasion so the client saves it with a placeholder date instead.
  let parsed: { occasion_type?: unknown; date?: unknown } = {
    occasion_type: "custom",
    date: null,
  };
  try {
    const { provider: p2, model: m2 } = await loadAIConfig(
      supabaseUrl,
      supabaseServiceKey,
      aiOverride
    );
    const key2 = getApiKey(p2);
    const extractRaw = await callAI(p2, m2, key2, {
      messages: [{ role: "user", content: prompt }],
      maxTokens: 100,
      temperature: 0.2,
      jsonMode: true,
    });
    parsed = parseOpenAIJSON(extractRaw);
  } catch (err) {
    // A refusal must fail closed, not degrade to a "custom" occasion. Only
    // genuine parse/transport failures fall back here.
    if (err instanceof AIRefusalError) throw err;
    console.error("add_occasion extract failed, falling back to custom:", err);
  }

  return {
    extractedData: {
      occasions: [
        {
          occasion_type: String(parsed.occasion_type || "custom")
            .replace(/\s+/g, "_")
            .toLowerCase(),
          date: parsed.date || null,
        },
      ],
    },
  };
}
async function playgroundOccasionInput(recipientId: unknown) {
  const recipient = await loadPlaygroundRecipient(recipientId);
  if (!recipient) return null;
  return {
    name: recipient.name,
    relationship_type: recipient.relationship_type,
    birthday: recipient.birthday,
    interests: recipient.interests,
    knownRoles: recipient.known_roles ?? [],
    householdContext: recipient.household_context ?? "",
    synthesized_profile: recipient.synthesized_profile ?? "",
  };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }
  const requestStartedAt = Date.now();
  const timings: Record<string, number> = {};
  // Stages in front of / behind the model calls (auth, moderation) are logged
  // alongside the handler so a slow request can be split between shared
  // infrastructure and the flow's own model work.
  const logRequestTiming = (action: unknown, conversationType: unknown) => {
    timings.total_ms = Date.now() - requestStartedAt;
    console.log(
      JSON.stringify({
        tag: "request_timing",
        action,
        conversationType,
        ...timings,
      })
    );
  };
  // Kept outside the try so a refusal caught below can re-read the
  // conversation to word a self-harm decline.
  let conversation: { role: string; content: unknown }[] = [];
  let caller: {
    userId: string;
    action: unknown;
    conversationType: unknown;
  } | null = null;
  try {
    const authStartedAt = Date.now();
    const { user, errorResponse } = await requireUser(req, corsHeaders);
    timings.auth_ms = Date.now() - authStartedAt;
    if (errorResponse) return errorResponse;

    const rateLimited = await enforceRateLimit(
      user.id,
      "recipient-conversation",
      corsHeaders
    );
    if (rateLimited) return rateLimited;

    // Parse request body
    const requestBody = await req.json();
    const {
      action,
      conversationType,
      messages,
      targetFields,
      existingData,
      extractedData,
      customSystemPrompt,
      customIntakeRules,
      customExtractionPrompt,
      overrideProvider,
      overrideModel,
      aboutGiver,
    } = requestBody;
    if (Array.isArray(messages)) conversation = messages;
    caller = { userId: user.id, action, conversationType };

    // Prompt, rule and model overrides are Playground tools: they would
    // otherwise let any signed-in account run arbitrary prompts on our
    // provider keys.
    const usesPlaygroundFields = [
      customSystemPrompt,
      customIntakeRules,
      customExtractionPrompt,
      overrideProvider,
      overrideModel,
    ].some((v) => v != null);
    if (usesPlaygroundFields && !(await isAdmin(user.id))) {
      return forbiddenResponse(corsHeaders);
    }

    const aiOverride: AIOverride = {
      provider: overrideProvider,
      model: overrideModel,
    };

    if (!action) {
      return new Response(
        JSON.stringify({ error: "Missing required field: action" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    // The Playground checks a draft of the add_recipient_rules row here before
    // testing or deploying it, so the editor and the runtime share one parser.
    if (action === "validate_intake_rules") {
      const parsed = parseIntakeRules(String(requestBody.rulesText ?? ""));
      const body = parsed.ok
        ? { ok: true, requiredFields: renderRequiredFields(parsed.rules) }
        : { ok: false, errors: parsed.errors };
      return new Response(JSON.stringify(body), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    let intakeRulesOverride: IntakeRules | undefined;
    if (customIntakeRules != null) {
      const parsed = parseIntakeRules(String(customIntakeRules));
      if (!parsed.ok) {
        return new Response(
          JSON.stringify({
            error: `Invalid intake rules: ${parsed.errors.join(" ")}`,
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          }
        );
      }
      intakeRulesOverride = parsed.rules;
    }

    // Handle recommend_occasions (interest-based occasion suggestions)
    if (action === "recommend_occasions") {
      const data = extractedData ?? requestBody.extractedData;
      if (!data || typeof data !== "object") {
        return new Response(
          JSON.stringify({
            error: "recommend_occasions requires extractedData",
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          }
        );
      }
      // A Playground run may go to any provider, so it runs only on a team or
      // test recipient, built from the stored row rather than client fields.
      const occasionInput = usesPlaygroundFields
        ? await playgroundOccasionInput(requestBody.recipientId)
        : data;
      if (!occasionInput) {
        return forbiddenResponse(corsHeaders, PLAYGROUND_RECIPIENT_REFUSAL);
      }
      const result = await recommendOccasions(
        occasionInput,
        customSystemPrompt,
        aiOverride,
        user?.id
      );
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // All other actions require conversationType and messages
    if (!conversationType || !messages) {
      return new Response(
        JSON.stringify({
          error:
            "Missing required fields: conversationType and messages are required",
        }),
        {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
          status: 400,
        }
      );
    }
    if (!Array.isArray(messages)) {
      return new Response(
        JSON.stringify({
          error: "Messages must be an array",
        }),
        {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
          status: 400,
        }
      );
    }
    if (!hasOnlyChatRoles(messages)) {
      return new Response(
        JSON.stringify({
          error: "Messages may only have the roles user and assistant",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    if (
      aboutGiver != null &&
      (typeof aboutGiver !== "string" ||
        aboutGiver.length > ABOUT_GIVER_MAX_CHARS)
    ) {
      return new Response(
        JSON.stringify({
          error: `aboutGiver must be a string of at most ${ABOUT_GIVER_MAX_CHARS} characters`,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }
    // Only onboarding reads aboutGiver; elsewhere it is ignored, so it is not
    // screened there either.
    const onboardingAboutGiver =
      conversationType === "onboarding" &&
      typeof aboutGiver === "string" &&
      aboutGiver.trim()
        ? aboutGiver
        : null;

    // Deterministic moderation gate: screen the latest user message before any
    // generation. Catches the hard-illegal categories (sexualized minors,
    // self-harm intent) that the prompt layer alone doesn't reliably stop, and
    // fails closed with the safety response. Runs for every message-bearing
    // action (conversation, extract, add_occasion); recommend_occasions has no
    // messages and already returned above.
    const lastUserMessage = [...messages]
      .reverse()
      .find((m: { role?: string; content?: unknown }) => m.role === "user");
    // The onboarding "about you" answer reaches the prompt on every turn but
    // is not in messages, so it is screened too, and read first in the
    // self-harm check the way the user said it. Each text is screened on its
    // own: joined, a long benign answer would dilute a harmful message's score.
    const screenedTexts = [onboardingAboutGiver, lastUserMessage?.content]
      .filter((c) => c != null && c !== "")
      .map((c) => (typeof c === "string" ? c : String(c)));
    const screenedConversation = onboardingAboutGiver
      ? [{ role: "user", content: onboardingAboutGiver }, ...messages]
      : messages;
    conversation = screenedConversation;
    if (screenedTexts.length > 0) {
      // Coerce to string exactly as the downstream prompt does (`${m.content}`):
      // array/object content still reaches the model as readable text, so it
      // must be screened the same way rather than skipped as "not a string".
      const moderationStartedAt = Date.now();
      const results = await Promise.all(
        screenedTexts.map((text) => screenInput(text, getApiKey("openai")))
      );
      const moderation: ModerationResult = {
        blocked: results.some((r) => r.blocked),
        categories: [...new Set(results.flatMap((r) => r.categories))],
        selfHarmBorderline: results.some((r) => r.selfHarmBorderline),
      };
      timings.moderation_ms = Date.now() - moderationStartedAt;
      const stopKind = await moderationStopKind(
        moderation,
        screenedConversation
      );
      if (stopKind) {
        const incidentRequestId = crypto.randomUUID();
        console.warn(
          `[moderation] stopped recipient-conversation input; categories=${moderation.categories.join(
            ","
          )}; borderline=${!!moderation.selfHarmBorderline}; kind=${stopKind}; action=${action}; conversationType=${conversationType}; requestId=${incidentRequestId}`
        );
        // Awaited, not fire-and-forget: the worker can be torn down once the
        // response is returned, and this record is the one that must survive.
        await recordGateIncident(supabaseUrl, supabaseServiceKey, {
          userId: user.id,
          // A borderline self-harm stop has no flagged category of its own.
          categories:
            moderation.categories.length > 0
              ? moderation.categories
              : ["self-harm/borderline"],
          kind: stopKind,
          action,
          conversationType,
          requestId: incidentRequestId,
        });
        return safetyDeclinedResponse(corsHeaders, stopKind);
      }
    }

    // ── add_occasion: completely separate path ──
    if (conversationType === "add_occasion") {
      let result;
      if (action === "conversation") {
        result = await handleAddOccasionConversation(
          messages,
          existingData?.name || null,
          aiOverride
        );
      } else if (action === "extract") {
        result = await handleAddOccasionExtract(messages, aiOverride);
      } else {
        return new Response(
          JSON.stringify({ error: `Invalid action: ${action}` }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          }
        );
      }
      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // Handle conversation action
    if (action === "conversation") {
      const handlerStartedAt = Date.now();
      const result = await handleConversation(
        messages,
        conversationType,
        existingData,
        customSystemPrompt,
        aiOverride,
        intakeRulesOverride,
        typeof customExtractionPrompt === "string"
          ? customExtractionPrompt
          : undefined,
        onboardingAboutGiver
      );
      timings.handler_ms = Date.now() - handlerStartedAt;
      logRequestTiming(action, conversationType);
      return new Response(JSON.stringify(result), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 200,
      });
    }
    // Handle extract action
    if (action === "extract") {
      let result;
      const handlerStartedAt = Date.now();
      // Route to appropriate extraction function based on conversation type
      switch (conversationType) {
        case "add_recipient":
        case "onboarding":
          // Full recipient extraction
          result = await extractFullRecipient(messages, aiOverride);
          break;
        case "update_field":
        case "extract_interests":
        case "extract_preferences":
        case "extract_birthday":
        case "extract_address":
          // Partial field extraction
          if (targetFields && targetFields.length > 0) {
            // Extract specific fields
            result = await extractFields(
              messages,
              targetFields,
              existingData,
              aiOverride
            );
          } else if (conversationType === "update_field") {
            // Free-form "Update what we know" flow: user can mention any field.
            // Run full extraction so whatever they said gets picked up. Stored
            // interests ride along so a negation ("he does not fish") can be
            // mapped to the stored wording it should remove.
            result = await extractFullRecipient(
              messages,
              aiOverride,
              Array.isArray(existingData?.interests)
                ? existingData.interests.filter(
                    (i: unknown): i is string => typeof i === "string"
                  )
                : undefined,
              {
                name: existingData?.name ?? null,
                relationship_type: existingData?.relationship_type ?? null,
              }
            );
            result.extractedData.name = isPartOfStoredName(
              result.extractedData.name,
              existingData?.name
            )
              ? undefined
              : result.extractedData.name;
          } else {
            // Extract based on conversation type
            const fieldMap = {
              extract_interests: "interests",
              extract_preferences: "emotional_tone_preference",
              extract_birthday: "birthday",
              extract_address: "address",
            } as const;
            const targetField = fieldMap[conversationType];
            result = await extractField(
              messages,
              targetField,
              existingData,
              aiOverride
            );
          }
          break;
        default:
          throw new Error(`Unsupported conversation type: ${conversationType}`);
      }
      timings.handler_ms = Date.now() - handlerStartedAt;
      logRequestTiming(action, conversationType);
      return new Response(JSON.stringify(result), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 200,
      });
    }
    // Invalid action
    return new Response(
      JSON.stringify({
        error: `Invalid action: ${action}. Use 'conversation' or 'extract'`,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 400,
      }
    );
  } catch (error) {
    if (error instanceof AIRefusalError) {
      // The decline doesn't say what it refused, so the narrow check decides
      // whether it was self-harm and whose. Anything else, including a
      // failed check, keeps the plain decline.
      const reading = await readSelfHarm(conversation);
      const kind =
        reading === "self"
          ? "self_harm"
          : reading === "other"
            ? "self_harm_other"
            : null;
      // A plain refusal can be about anything, so only a self-harm reading is
      // recorded as an incident.
      if (kind && caller) {
        await recordGateIncident(supabaseUrl, supabaseServiceKey, {
          ...caller,
          categories: ["model-refusal/self-harm"],
          kind,
          requestId: crypto.randomUUID(),
        });
      }
      return kind
        ? safetyDeclinedResponse(corsHeaders, kind)
        : safetyDeclinedResponse(corsHeaders);
    }
    return internalErrorResponse("recipient-conversation", error, corsHeaders);
  }
});
