# AI Newsletter Studio

A Next.js application for school teams to organize school branding and photographs, draft newsletters with OpenAI, edit and save multi-page issues, and export print-ready pages. Supabase authentication, PostgreSQL, private Storage buckets, and row-level security are used for school data.

## Requirements

- Node.js 20.9 or later and npm
- A Supabase project
- An OpenAI API key for AI generation
- A Vercel account for deployment (optional for local development)

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
   OPENAI_API_KEY=YOUR_OPENAI_API_KEY
   ```

   The Supabase URL and public anon/publishable key are safe to expose to the browser only when RLS is enabled. The service-role key is used only by server upload routes to create single-object signed upload tokens and verify uploaded bytes; it bypasses RLS and must never be exposed to the browser. `OPENAI_API_KEY` is read only by the server-side generation route.

3. Apply every SQL file in `supabase/migrations/` to the Supabase project in timestamp order, using the SQL Editor or Supabase CLI. The initial migration creates the tables, indexes, role helpers, school-creation function, auth profile trigger, RLS policies, and four private Storage buckets. Later migrations grant the authenticated role only the table operations required by those RLS policies; applying migrations does not happen automatically when Vercel deploys.

4. In Supabase Authentication:
   - Enable email/password sign-in.
   - Set the site URL and allowed redirect URLs for localhost and the deployed Vercel domain.
   - Configure email confirmation and password recovery email templates.

5. Start the app:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`. Sign up, confirm the email if required, and create a school workspace. The creator becomes that school's admin.

## Available commands

```bash
npm run dev
npm run lint
npm run typecheck
npm run build
npm run start
```

## Data access and security

- All application data is scoped to a school membership. Database RLS policies authorize reads and writes by school role; server routes also verify the signed-in user and editor role before generating or saving projects.
- Roles are `super_admin`, `admin`, `editor`, and `viewer`. A new school creator is an `admin`. Editors can upload and edit; viewers are read-only; school admins can delete projects and update school settings.
- Team invitations are managed in Supabase Auth. After a user accepts an invitation, add their `auth.users.id` to `school_members` with the intended role. Do this only through an authorized admin workflow or the Supabase dashboard; do not make the membership table publicly writable.
- Storage buckets are private. Objects use `<user-id>/<school-id>/<unique-name>` paths, and signed URLs are created for authenticated school members. Buckets limit the accepted MIME types and file sizes; the client applies matching validation before upload.
- File bytes are uploaded directly to Storage using a short-lived, object-scoped signed upload token so Vercel's request-body limit does not constrain school photos. The server verifies the uploaded object's size and file signature before creating its database metadata. No broad Storage insert/delete policy is granted to browser clients.
- For browser-side image export, allow your deployed site origin in the Supabase Storage CORS configuration. Signed image URLs must be fetchable by the browser for PNG/JPEG rendering.
- School photographs and descriptions may contain personal information. Obtain the school's appropriate consent before uploading; photos themselves are not sent to OpenAI by this implementation. The AI receives the user-entered newsletter text and photo names/categories/descriptions.
- Never add service-role or OpenAI secrets to `NEXT_PUBLIC_*` variables, source files, or client components.

## AI generation and design references

`POST /api/generate` authenticates the user, checks school membership and editor access, validates the request, and calls OpenAI using the server-only `OPENAI_API_KEY`. The prompt instructs the model not to invent facts. Generated copy remains a draft and should be reviewed before publication.

Canva-exported PDF/PNG/JPG files are stored as private visual references. This app does not import editable Canva layers or claim native Canva editability, and does not use unofficial Canva APIs. The current editor renders its own A4 portrait newsletter pages with school branding; it does not automatically extract PDF page geometry, fonts, color palettes, or reconstruct a reference's layout. A selected reference is retained for review, not composited as an exact page background. Custom page sizes, landscape layouts, automatic visual analysis, and direct Canva integration are not implemented.

The editor supports page ordering, add/delete pages, text editing, school image selection/cropping fit/position, alignment, school color adjustments, undo/redo, autosave, explicit version snapshots/restoration, browser print-to-PDF, and individual high-resolution PNG/JPEG downloads. PDF creation uses the browser's print dialog; select A4 paper, portrait, no margins, and enable background graphics for the supplied print stylesheet. Export history records the export request; generated files are downloaded to the user's device rather than retained in Storage.

## Database migration

The initial migration is intended for a new Supabase project. Review it before applying to an existing database. Apply subsequent migrations as well, in timestamp order, to update an existing project. It creates:

- `profiles`, `schools`, `school_members`
- `templates`, `projects`, `newsletter_pages`, `newsletter_elements`
- `activities`, `media_assets`, `exports`, `project_versions`
- School membership/RLS helper functions and private buckets: `school-logos`, `school-photos`, `newsletter-templates`, `newsletter-exports`
- Explicit authenticated-role grants for workspace reads and allowed writes; RLS policies continue to enforce each school's role and membership

The current editor stores its rendered page data in `projects.content` and page snapshots in `newsletter_pages`. `newsletter_elements` provides a separately permissioned, positioned-element schema for future richer composition; the current UI does not yet write individual elements into it.

## Deploy to Vercel

1. Push the project to a Git provider and import it into Vercel.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `OPENAI_API_KEY` to the Vercel project's Production and Preview environments as appropriate. Do not define either secret with a `NEXT_PUBLIC_` prefix.
3. Apply all SQL migrations in `supabase/migrations/` to the linked Supabase project in timestamp order and configure Auth redirect URLs and Storage CORS for the Vercel domain.
4. Deploy. Vercel runs `npm run build`; `npm run start` is available for self-hosted Node deployments.
5. Test sign-up, school creation, private file upload, editor save/version restore, AI generation, and browser print/image export using a non-production school before inviting users.

## Operational notes

- AI generation returns a clear configuration error when `OPENAI_API_KEY` is missing. Other Supabase-backed features require the public Supabase URL/key and the migration above.
- The app logs sanitized route failures to the server console for Vercel runtime logs; do not log API keys or uploaded file contents.
- Use Supabase backups and retention controls appropriate to your school. Database deletion removes related metadata and project history; remove orphaned Storage objects through an admin cleanup procedure.
