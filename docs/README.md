# Docs

Reference docs that describe how the app works today. Domain terms are defined in the root [`CONTEXT.md`](../CONTEXT.md); environment and deploy setup is in [`ENV_AND_DEPLOY.md`](../ENV_AND_DEPLOY.md).

## Current

| Doc                                                    | What it covers                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| [design-system.md](./design-system.md)                 | Design tokens mirrored from Figma, and how to refresh them                                  |
| [design-parity-audit.md](./design-parity-audit.md)     | Token-level parity between Figma and `lib/colors.ts`, `lib/typography.ts`, `lib/spacing.ts` |
| [readiness-state-model.md](./readiness-state-model.md) | How recipient intake decides there is enough signal to generate gift ideas                  |
| [state-families.md](./state-families.md)               | The families of waiting, empty and error states, and their copy (`lib/state-copy.ts`)       |
| [traction-dashboard.md](./traction-dashboard.md)       | The admin traction dashboard: metrics and definitions                                       |
| [android-release.md](./android-release.md)             | Where the Android release stands, and what's blocking it                                    |

The safety eval harness is documented beside its code, in [`supabase/safety-evals/README.md`](../supabase/safety-evals/README.md).

## Archive

[`archive/`](./archive/) holds plans, audits and investigations from work that has shipped or been set aside. They are kept as a record of how decisions were reached. They describe the code as it was then, not as it is now.
