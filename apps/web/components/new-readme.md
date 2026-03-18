# apps/web/components — React Components

> All UI components. Mix of client and server components.

## IMPORTANT — Read Before Changing Anything

- **Use `@workspace/ui` for base components** — Button, Input, Dialog, Table, etc. are in `packages/ui/`. Don't recreate them.
- **Icons are from `@tabler/icons-react`** — search there first, don't add new icon libraries.
- **All text must be i18n** — use `const { t } = useLocale()` and add keys to `messages/en.json` + `messages/ar.json`.
- **RTL support** — the app is bilingual Arabic/English. Use `me-`, `ms-`, `start`, `end` instead of `ml-`, `mr-`, `left`, `right` in Tailwind.
- **Search existing components** before creating new ones — there are 130+ component files.

## Organization

```
ai-assistant/                 # Chat UI
├── chat-provider.tsx         # ChatContext — manages conversations, runtime, subscription tier
├── chat-thread.tsx           # Message list rendering
├── chat-composer.tsx         # Input area — blocks free tier, voice/send toggle
├── chat-sidebar.tsx          # Conversation list
├── voice-chat-overlay.tsx    # LiveKit voice session — wave visualizer, session timer
├── welcome-screen.tsx        # Empty state with suggestions
└── mention-popup.tsx         # @ mentions for health records

agents-ui/                    # LiveKit audio visualizers (installed via shadcn)
├── agent-audio-visualizer-wave.tsx
├── agent-audio-visualizer-radial.tsx
└── react-shader-toy.tsx

documents/                    # Document management
case-studies/                 # Multi-step case study wizard
imaging/                      # DICOM viewer (OHIF iframe)
medications/                  # Medication forms + cards
voice-notes/                  # Audio recorder + player
shares/                       # Share link management
billing/                      # Plan selector, payment
settings/                     # Profile editor, 2FA, language
family/                       # Profile switcher
charts/                       # Vital signs charts (visx)
banners/                      # Feature alerts, over-limit warnings

providers/                    # Context providers
├── locale-provider.tsx       # i18n: useLocale() hook, direction, t() function
├── dashboard-providers.tsx   # Combines all dashboard providers
├── over-limit-provider.tsx   # useOverLimit() — checks subscription limits
└── posthog-provider.tsx      # Analytics

app-sidebar.tsx               # Main dashboard sidebar navigation
nav-main.tsx                  # Nav item renderer (active state matching)
nav-user.tsx                  # User avatar + dropdown
dashboard-header.tsx          # Top header with profile switcher + notifications
brand-logo.tsx                # Logo component
```

## Key Patterns

**Chat Composer free tier gate** (`chat-composer.tsx`):
- Reads `subscriptionTier` from `useChatContext()`
- If `'free'` → renders upgrade prompt instead of input
- Voice button only renders for paid tiers

**Voice Chat** (`voice-chat-overlay.tsx`):
- Uses `useVoiceAssistant()` from `@livekit/components-react`
- Uses `useLocalParticipant()` for user mic track
- Wave visualizer shows user mic when listening, agent audio when speaking
- `SessionProvider` + `useSession` with `TokenSource.custom()` pointing to `/api/chat/voice-token`

**Sidebar admin link** (`app-sidebar.tsx`):
- Receives `isAdmin` prop from dashboard layout
- Conditionally adds "Admin" to `navAI` array with `IconShieldLock`

## Cross-References

- `packages/new-readme.md` — shadcn/ui base components in `@workspace/ui`
- `lib/new-readme.md` — actions and queries called by these components
- `messages/en.json`, `messages/ar.json` — i18n keys
