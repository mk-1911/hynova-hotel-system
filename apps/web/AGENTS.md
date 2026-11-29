<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Project rules

- Frontend only: no Lovable Cloud/Supabase, no backend, no migrations — the app will connect to an existing FastAPI backend.
- All data goes through `src/services/api.ts`; it calls `VITE_API_BASE_URL` when set and falls back to mock data (`mock-data.ts`) otherwise. Never hardcode API URLs.
- Session (`src/lib/session.tsx`) only stores the user returned by the auth service; it is not an auth system.
- Role-based nav order/visibility lives in `src/lib/navigation.ts`; gated pages wrap content in `RoleGate`. Tests in `src/test/navigation.test.ts`.
- i18n via `src/lib/i18n.tsx` (en/ar, sets `dir`); use logical CSS (ms/me/ps/pe/start/end) so RTL works.
