/**
 * Shared utility to load active prompts from the system_prompt_versions table.
 * Falls back to a hardcoded default if no active version is found.
 */

// @ts-ignore - Deno/Supabase client types
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export async function loadActivePrompt(
  supabaseUrl: string,
  serviceRoleKey: string,
  promptKey: string,
  fallback: string
): Promise<string> {
  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data, error } = await supabase
      .from("system_prompt_versions")
      .select("prompt_text")
      .eq("prompt_key", promptKey)
      .eq("is_active", true)
      // Some keys are optional and have no row until one is saved in the
      // Playground; .single() would turn that normal case into a 406.
      .maybeSingle();

    if (error) {
      console.error(`Error loading prompt "${promptKey}":`, error);
      return fallback;
    }

    return data?.prompt_text || fallback;
  } catch (err) {
    console.error(`Error loading prompt "${promptKey}":`, err);
    return fallback;
  }
}
