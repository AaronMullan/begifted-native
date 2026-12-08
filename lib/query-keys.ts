/**
 * Query keys factory for TanStack Query
 * Centralizes all query keys to ensure consistent cache invalidation
 */

export const queryKeys = {
  // Auth
  auth: ["auth"] as const,

  // Profile
  profile: (userId: string) => ["profile", userId] as const,

  // Recipients
  recipients: (userId: string) => ["recipients", userId] as const,
  recipient: (userId: string, recipientId: string) =>
    ["recipients", userId, "detail", recipientId] as const,

  // Occasions
  occasions: (userId: string) => ["occasions", userId] as const,
  allOccasions: (userId: string) => ["occasions", userId, "all"] as const,
  recipientOccasions: (recipientId: string) =>
    ["occasions", "recipient", recipientId] as const,
  occasion: (occasionId: string) =>
    ["occasions", "detail", occasionId] as const,

  // Gift Suggestions
  giftSuggestions: (recipientId: string) =>
    ["giftSuggestions", recipientId] as const,

  // Interest-derived moment suggestions for the Add a Moment drawer
  momentSuggestions: (recipientId: string) =>
    ["momentSuggestions", recipientId] as const,

  // Gift Feedback (DEV-48)
  giftFeedback: (recipientId: string) => ["giftFeedback", recipientId] as const,

  // Contacts picked in "Add X People" whose setup hasn't finished (on-device)
  unfinishedPeople: (userId: string) => ["unfinishedPeople", userId] as const,

  // Signed URL for a private storage object
  signedPhoto: (bucket: string, path: string) =>
    ["signedPhoto", bucket, path] as const,

  // Notifications
  notifications: (userId: string) => ["notifications", userId] as const,
  unreadNotificationCount: (userId: string) =>
    ["notifications", userId, "unreadCount"] as const,

  // User Preferences
  userPreferences: (userId: string) => ["userPreferences", userId] as const,

  // FAQ (from Google Sheet or fallback)

  // Admin — Prompt Playground
  promptTestRuns: (userId: string, promptKey?: string) =>
    ["promptTestRuns", userId, promptKey ?? "all"] as const,
  activeSystemPrompt: (promptKey: string) =>
    ["systemPrompt", promptKey, "active"] as const,
  promptVersionHistory: (promptKey: string) =>
    ["systemPrompt", promptKey, "history"] as const,
  allProfiles: () => ["allProfiles"] as const,
  recipientsForUser: (userId: string) => ["recipientsForUser", userId] as const,

  // App Config (Kill Switch)
  appConfig: ["appConfig"] as const,

  invites: (userId: string) => ["invites", userId] as const,
  isAdmin: (userId: string) => ["isAdmin", userId] as const,

  // Admin — Searches viewer
  recentRuns: (page: number) => ["recentRuns", page] as const,

  // Admin — Outbound clicks (engagement) viewer
  outboundClicks: (page: number) => ["outboundClicks", page] as const,

  // Admin — Traction dashboard
  tractionMetrics: ["tractionMetrics"] as const,
  aiSpend: ["aiSpend"] as const,
  publishedModelPrices: ["publishedModelPrices"] as const,

  // Admin — Beta UX check-in responses viewer
  betaFeedback: ["betaFeedback"] as const,

  // Admin — Feedback & tickets dashboard (raw Sentry feedback + Jira tickets)
  feedbackTickets: ["feedbackTickets"] as const,
};
