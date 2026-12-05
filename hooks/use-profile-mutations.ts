import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { queryKeys } from "../lib/query-keys";
import { makeMutationHandlers } from "../lib/mutation-handlers";
import { StateCopy } from "../lib/state-copy";
import type { Profile } from "../lib/api";

interface UpdateProfileData {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  billing_address_city?: string | null;
  billing_address_state?: string | null;
  birthday?: string | null;
  updated_at?: string;
}

/**
 * Hook to update user profile
 */
type UpdateProfileVariables = {
  userId: string;
  data: UpdateProfileData;
};

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      data,
    }: UpdateProfileVariables): Promise<Profile> => {
      // Use update instead of upsert - profile row should exist from signup trigger.
      // Send only the fields the caller passed: a column included here as null
      // is cleared, so a partial save (e.g. the avatar alone) must not carry
      // the name. Username is never sent (min-3-char constraint).
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if ("full_name" in data) payload.full_name = data.full_name ?? null;
      if ("first_name" in data) payload.first_name = data.first_name ?? null;
      if ("last_name" in data) payload.last_name = data.last_name ?? null;
      if ("avatar_url" in data) payload.avatar_url = data.avatar_url ?? null;
      if ("billing_address_city" in data)
        payload.billing_address_city = data.billing_address_city ?? null;
      if ("billing_address_state" in data)
        payload.billing_address_state = data.billing_address_state ?? null;
      if ("birthday" in data) payload.birthday = data.birthday ?? null;

      const { data: profile, error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", userId)
        .select()
        .maybeSingle();

      if (error) throw error;
      // RLS filters a non-matching UPDATE to zero rows without an error; no
      // row back means nothing was written.
      if (!profile) throw new Error("Profile update matched no rows");
      return profile as Profile;
    },
    ...makeMutationHandlers<Profile, UpdateProfileVariables>({
      queryClient,
      label: "useUpdateProfile",
      errorMessage: StateCopy.saveFailed("your profile"),
      invalidateKeys: (_, variables) => [queryKeys.profile(variables.userId)],
      afterSuccess: (_, variables) => {
        // Re-synthesize giver profile in the background when location changes
        const locationChanged =
          "billing_address_city" in variables.data ||
          "billing_address_state" in variables.data;
        if (locationChanged) {
          supabase.functions
            .invoke("synthesize-giver-profile", {
              body: { userId: variables.userId },
            })
            .catch((err) =>
              console.error("Failed to trigger giver profile synthesis:", err)
            );
        }
      },
    }),
  });
}
