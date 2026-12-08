// @ts-ignore - Deno HTTP imports are resolved at runtime
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
// @ts-ignore - Deno/Supabase client types
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  callAI,
  getApiKey,
  CONVERSATION_MODEL,
  AIRefusalError,
} from "../_shared/ai-client.ts";
import {
  internalErrorResponse,
  safetyDeclinedResponse,
} from "../_shared/error-response.ts";
import { requireUser } from "../_shared/require-user.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import {
  buildRecipientNoteContext,
  buildRecipientOutcomeContext,
  latestDecisionPerGift,
} from "../_shared/gift-outcomes.ts";
import type { FeedbackRow } from "../_shared/gift-outcomes.ts";
import {
  AVOID_PREFIX,
  NON_RULE_DECISIONS,
  NOTE_RULES_PROMPT,
  mergeNoteRules,
  parseNoteRules,
  ruleCandidateRows,
} from "../_shared/note-rules.ts";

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

const SYSTEM_PROMPT = `You are a gift recipient profile synthesizer for a personalized gift app.

Given information about a gift recipient — their relationship to the giver, interests, preferences, budget, location, and upcoming occasions — write a 1-4 sentence natural-language profile that captures who they are as a person.

Focus on describing the person, not recommending gifts. A separate step handles gift selection — your job is to give it rich, accurate context about who this recipient is.

Draw from ALL available signals:
- Relationship type and any location context
- Interests and hobbies
- Budget range
- Gift outcomes: gifts the giver chose for them, and gifts judged wrong (already owned, not for them, poor quality). Read these together as evidence of taste — what a chosen gift and a rejected one reveal about the person — and describe the person they point to. Do not list or repeat the gifts themselves.
- What the giver wrote about suggested gifts: the giver's own words, each shown with the gift it was about. These often hold lasting facts about the person — circumstances, abilities, living situation, standing likes and dislikes ("he can no longer garden", "no food items", "she picks out her own clothes"). Carry every lasting fact into the profile, however old the note; later notes do not cancel earlier ones unless they contradict them. A note is newer than the interests and household details above: where they conflict, follow the note in both the profile and householdContext (a pet that has died is no longer part of the household). Ignore remarks about one item only ("Off", "Similar", "Not worth the price") and anything describing the product, listing, price, or website rather than the person ("the page won't load", "it's a different product than described") — these say nothing about who they are.

Write in third person (e.g. "Sarah is..."). Be specific and concrete. Surface personality, lifestyle, and values where the context shows them — not gift ideas or upcoming events.

SENSITIVE CIRCUMSTANCES: the giver reads this profile. A loss, illness, injury, or declining ability belongs in it when it should shape gifts, but state only the present-day fact gifts depend on, in one short clause — "no longer has a dog", "has limited mobility and no longer gardens". Never name a death, loss, or diagnosis ("her dog died", "has passed away"), never draw wider conclusions from it, and never make it the center of the profile.

GIFT TONE: do not describe how gifts for this person should feel. The app appends that separately.

AGE & DATES — read carefully:
- Only state the recipient's age if an explicit "Age:" line is given in the context below. Never guess, estimate, or infer an age from anything else.
- If no "Age:" line is present, do not mention the recipient's age or year of birth at all.
- Never put a calendar date in the profile — no gifting or holiday dates, occasion dates, anniversaries, or birthdays. The profile describes who the person is, not when events happen. Any occasions listed in the context are background only and must not appear in the profile text.

Also extract two structured fields that downstream occasion suggestions consume:

- knownRoles: an array of life roles this recipient plays that could unlock role-specific gifting occasions (Mother's Day, Father's Day, Teacher Appreciation, etc.). Use lowercase strings. Examples: "mother", "father", "grandmother", "grandfather", "teacher", "nurse", "caregiver", "veteran". Only include a role if the signal is explicit or strongly implied by the input. The relationship_type may itself imply a role (e.g. "mom" → ["mother"], "mother-in-law" → ["mother"]). Do not invent roles.
- householdContext: a short free-form sentence describing the recipient's household when known — partner/spouse, children and approximate ages, pets, cohabitants. Empty string if no signal.

STAY WITH WHAT IS KNOWN (applies to synthesized_profile):
- Every statement about the recipient must come from the context. Do not guess at lifestyle, values, personality, or daily life from location, relationship, budget, or a single interest — no "likely", "probably", "suggests", or "may" statements about the person. "Living in the US, she is likely balancing school…" is exactly what to avoid.
- When the context is thin, write fewer sentences (as few as 1) rather than pad. State plainly what is known; do not comment on what is missing. Do not end with a summary sentence restating what came before.

FINAL CHECK before returning: reread synthesized_profile. If any clause names a death, loss, or diagnosis ("passed away", "died", "lost her"), rewrite it as the bare present-day fact ("no longer has a dog").

Return ONLY valid JSON:
{
  "synthesized_profile": "1-4 sentence profile here",
  "knownRoles": ["lowercase_role", ...],
  "householdContext": "short sentence or empty string"
}`;

async function storeNoteRules(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  recipientId: string,
  ruleNotes: string,
  avoidList: string[],
  apiKey: string
): Promise<void> {
  const existingRules = avoidList.filter((e) => e.startsWith(AVOID_PREFIX));
  const raw = await callAI("openai", CONVERSATION_MODEL, apiKey, {
    messages: [
      { role: "system", content: NOTE_RULES_PROMPT },
      {
        role: "user",
        content: `Existing rules:\n${
          existingRules.length > 0
            ? existingRules
                .map((e) => `- ${e.slice(AVOID_PREFIX.length)}`)
                .join("\n")
            : "(none)"
        }\n\nNotes, oldest first:\n${ruleNotes}`,
      },
    ],
    maxTokens: 300,
    temperature: 0,
    jsonMode: true,
  });
  const rules = parseNoteRules(raw, avoidList);
  if (rules.length === 0) return;

  // The feedback trigger appends rejected titles to this column, so merge
  // against a fresh read rather than the copy read at the start of the run.
  const { data: fresh, error } = await supabase
    .from("recipients")
    .select("avoid_list")
    .eq("id", recipientId)
    .maybeSingle();
  if (error || !fresh) throw error ?? new Error("Recipient vanished");
  const merged = mergeNoteRules(fresh.avoid_list, rules);
  if (!merged) return;
  const { error: updateError } = await supabase
    .from("recipients")
    .update({ avoid_list: merged })
    .eq("id", recipientId);
  if (updateError) throw updateError;
  console.log(
    `[note-rules] recipient=${recipientId} added ${rules.length} rule(s)`
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Awaited on every exit: the worker can be torn down once the response is
  // sent, which would drop a rule mid-write when synthesis itself fails.
  let rulesDone: Promise<void> = Promise.resolve();
  try {
    const { user, errorResponse } = await requireUser(req, corsHeaders);
    if (errorResponse) return errorResponse;

    const rateLimited = await enforceRateLimit(
      user.id,
      "synthesize-recipient-profile",
      corsHeaders
    );
    if (rateLimited) return rateLimited;

    const { recipientId, skipGiftGeneration } = (await req.json()) as {
      recipientId?: unknown;
      skipGiftGeneration?: unknown;
    };

    if (!recipientId || typeof recipientId !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing required field: recipientId" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: recipient, error: recipientError } = await supabase
      .from("recipients")
      .select(
        "user_id, name, relationship_type, interests, birthday, birth_year, emotional_tone_preference, gift_budget_min, gift_budget_max, city, state, country, avoid_list"
      )
      .eq("id", recipientId)
      .maybeSingle();

    // Authorize the body's recipientId against the verified caller: this
    // function overwrites the recipient with the service role, so without the
    // ownership gate any signed-in user could rewrite anyone's profile by
    // iterating IDs. 404 (not 403) so foreign IDs are indistinguishable from
    // nonexistent ones.
    if (recipientError || !recipient || recipient.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Recipient not found" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 404,
      });
    }

    const [{ data: occasions }, { data: feedback }] = await Promise.all([
      supabase
        .from("occasions")
        .select("id, occasion_type, date")
        .eq("recipient_id", recipientId)
        .order("date", { ascending: true }),
      supabase
        .from("gift_feedback")
        .select(
          "gift_suggestion_id, recipient_id, occasion_id, action, gift_title, price, notes, created_at"
        )
        .eq("recipient_id", recipientId),
    ]);

    // Build context
    const parts: string[] = [];

    const namePart = recipient.name ?? "This recipient";
    const relationshipPart = recipient.relationship_type
      ? `${namePart} is the giver's ${recipient.relationship_type}.`
      : `${namePart} is a gift recipient.`;
    parts.push(relationshipPart);

    // Recipient.birthday is text — either "YYYY-MM-DD" or "--MM-DD" when the
    // year is unknown. When the birthday carries no year, birth_year holds one
    // derived from a volunteered age ("he's 47"), so age still reaches the
    // profile without a fabricated date.
    const fullDate = recipient.birthday
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(recipient.birthday)
      : null;
    const birthYear = fullDate ? Number(fullDate[1]) : recipient.birth_year;
    if (birthYear) {
      const age = new Date().getFullYear() - birthYear;
      parts.push(`Age: approximately ${age}`);
    }

    const location = [recipient.city, recipient.state, recipient.country]
      .filter(Boolean)
      .join(", ");
    if (location) parts.push(`Location: ${location}`);

    if (recipient.interests && recipient.interests.length > 0) {
      parts.push(`Interests: ${recipient.interests.join(", ")}`);
    }

    // The tone is how gifts should feel, not who the recipient is, so it stays
    // out of the model's context — shown it, the model writes it up as the
    // recipient's personality. It is appended to the profile as a label
    // instead, because the profile is the only route by which tone reaches
    // gift generation. The profile is shown to the giver, so the giver's
    // onboarding-derived default (used when the recipient has no tone) is
    // credited as "your usual style". Tone is free text ("Fun, thoughtful,
    // design,"), hence the label form and the tidy-up.
    const tidyTone = (tone: unknown): string => {
      if (typeof tone !== "string") return "";
      return tone
        .replace(/\s+/g, " ")
        .replace(/^["'\s]+|["'\s,.;:!?\u2026]+$/g, "")
        .trim();
    };
    let toneSentence = "";
    const recipientTone = tidyTone(recipient.emotional_tone_preference);
    if (recipientTone) {
      toneSentence = `Gift tone: ${recipientTone}.`;
    } else if (recipient.user_id) {
      const { data: prefs } = await supabase
        .from("user_preferences")
        .select("user_summary")
        .eq("user_id", recipient.user_id)
        .maybeSingle();
      const defaultTone = tidyTone(prefs?.user_summary?.default_emotional_tone);
      if (defaultTone) {
        toneSentence = `Gift tone: ${defaultTone}, carried over from your usual style.`;
      }
    }

    if (
      recipient.gift_budget_min != null ||
      recipient.gift_budget_max != null
    ) {
      const min =
        recipient.gift_budget_min != null
          ? `$${recipient.gift_budget_min}`
          : null;
      const max =
        recipient.gift_budget_max != null
          ? `$${recipient.gift_budget_max}`
          : null;
      if (min && max) parts.push(`Budget: ${min}–${max}`);
      else if (max) parts.push(`Budget: up to ${max}`);
      else if (min) parts.push(`Budget: at least ${min}`);
    }

    if (occasions && occasions.length > 0) {
      // Occasion TYPES only — never the dates. These gifting/holiday dates are
      // stored separately and consumed directly by gift generation; feeding
      // them here is what made the synthesizer write date references into the
      // profile prose and bloat it (DEV-152; earlier month/day-only mitigation
      // in DEV-105 wasn't enough). We still surface the occasion types because
      // some (Mother's Day, Father's Day, Teacher Appreciation) are signals for
      // the knownRoles extraction below — but they must not appear in the
      // profile text.
      const occasionTypes = Array.from(
        new Set(
          occasions
            .slice(0, 5)
            .map((o: { occasion_type: string | null }) => o.occasion_type)
            .filter(
              (t: unknown): t is string =>
                typeof t === "string" && t.trim().length > 0
            )
        )
      ).join(", ");
      if (occasionTypes) {
        parts.push(
          `Gifting occasions on record (background signal for role inference only — do NOT mention these, or any dates, in the profile): ${occasionTypes}`
        );
      }
    }

    const outcomeContext = buildRecipientOutcomeContext(
      latestDecisionPerGift((feedback ?? []) as FeedbackRow[]),
      new Map(
        (occasions ?? []).map(
          (o: { id: string; occasion_type: string | null }) => [
            o.id,
            o.occasion_type,
          ]
        )
      )
    );
    if (outcomeContext) parts.push(`Gift outcomes:\n${outcomeContext}`);

    const noteContext = buildRecipientNoteContext(
      (feedback ?? []) as FeedbackRow[]
    );
    if (noteContext) {
      parts.push(
        `What the giver wrote about suggested gifts, oldest first:\n${noteContext}`
      );
    }

    const recipientContext = parts.join("\n");

    const provider = "openai" as const;
    const model = CONVERSATION_MODEL;
    const apiKey = getApiKey(provider);

    // Rules ride along with every rebuild rather than a separate trigger: this
    // function already runs after each note and reads all of them.
    const ruleNotes = buildRecipientNoteContext(
      ruleCandidateRows((feedback ?? []) as FeedbackRow[]),
      NON_RULE_DECISIONS
    );
    rulesDone = ruleNotes
      ? storeNoteRules(
          supabase,
          recipientId,
          ruleNotes,
          (recipient.avoid_list ?? []) as string[],
          apiKey
        ).catch((err) => console.error("Note rule extraction failed:", err))
      : Promise.resolve();

    const rawContent = await callAI(provider, model, apiKey, {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: recipientContext },
      ],
      maxTokens: 1024,
      temperature: 0.4,
      jsonMode: true,
    });

    let cleanContent = rawContent.trim();
    if (cleanContent.startsWith("```json")) {
      cleanContent = cleanContent
        .replace(/^```json\s*/, "")
        .replace(/\s*```$/, "");
    } else if (cleanContent.startsWith("```")) {
      cleanContent = cleanContent.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    const parsed = JSON.parse(cleanContent) as {
      synthesized_profile?: unknown;
      knownRoles?: unknown;
      householdContext?: unknown;
    };
    const synthesized =
      typeof parsed.synthesized_profile === "string"
        ? parsed.synthesized_profile.trim()
        : "";
    // An empty profile stays empty: gift generation treats it as missing.
    const profile =
      synthesized && toneSentence
        ? `${synthesized} ${toneSentence}`
        : synthesized;
    const knownRoles = Array.isArray(parsed.knownRoles)
      ? parsed.knownRoles
          .filter((r: unknown): r is string => typeof r === "string")
          .map((r: string) => r.trim().toLowerCase())
          .filter((r: string) => r.length > 0)
      : [];
    const householdContext =
      typeof parsed.householdContext === "string"
        ? parsed.householdContext.trim()
        : "";

    await supabase
      .from("recipients")
      .update({
        synthesized_profile: profile,
        known_roles: knownRoles,
        household_context: householdContext,
        updated_at: new Date().toISOString(),
      })
      .eq("id", recipientId);

    // Before chaining to generation, so the run it starts sees the new rules.
    await rulesDone;

    // Chain to gift generation now that synthesized_profile is in place. We
    // run this server-side so mobile clients don't have to keep their JS task
    // alive long enough to trigger gift gen themselves (iOS will kill the app
    // before the long synthesize+generate sequence completes).
    // @ts-ignore - Deno environment variables resolved at runtime
    const giftGenUrl =
      Deno.env.get("BEGIFTED_API_URL") ?? "https://be-gifted.vercel.app";
    let giftGenStatus: number | null = null;
    // A re-synthesis after a gift is chosen must not regenerate: a refresh
    // retires the active suggestions, which would take the chosen gift with
    // them.
    if (skipGiftGeneration !== true) {
      try {
        // Forward the caller's JWT: /api/generate-gifts requires an
        // authenticated user and scopes the recipient lookup to them, so an
        // unauthenticated chain 401s and no gifts are ever generated.
        const res = await fetch(`${giftGenUrl}/api/generate-gifts`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: req.headers.get("Authorization") ?? "",
          },
          body: JSON.stringify({ recipientId }),
        });
        giftGenStatus = res.status;
        if (!res.ok) {
          console.error(
            `Gift generation chain failed: ${res.status} ${await res
              .text()
              .catch(() => "")}`
          );
        }
      } catch (err) {
        console.error("Failed to trigger gift generation:", err);
      }
    }

    return new Response(
      JSON.stringify({
        synthesized_profile: profile,
        known_roles: knownRoles,
        household_context: householdContext,
        gift_generation_status: giftGenStatus,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error) {
    await rulesDone;
    if (error instanceof AIRefusalError) {
      return safetyDeclinedResponse(corsHeaders);
    }
    return internalErrorResponse(
      "synthesize-recipient-profile",
      error,
      corsHeaders
    );
  }
});
