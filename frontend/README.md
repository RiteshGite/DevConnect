<p align="center"><img src="public/devconnect.svg" width="56" alt=""></p>

# DevConnect · Frontend

**Find people by skill, recruit a team, and keep the conversation going.** This is the React application users see. The [backend guide](../backend/README.md) explains what the server stores and enforces. The [deployment guide](../deployment.md) puts both halves behind one HTTPS domain.

[Run locally](#run-locally) · [Architecture](#architecture) · [Screen map](#screen-map) · [Feature walkthroughs](#feature-walkthroughs) · [Design system](#design-system) · [Verification](#verification)

<p align="center"><img src="public/dev-station.webp" width="380" alt="DevConnect’s floating computer and astronaut cat"></p>

## Run locally

Use Node.js 24 and npm. Start the [API](../backend/README.md#run-locally) first. In a second terminal, from the repository root, run the following.

```bash
cd frontend
npm ci
# On a fresh clone only. If the file exists, edit its URL instead.
test -f .env || printf '%s\n' 'VITE_BACKEND_URL=http://localhost:7777' > .env
npm run dev -- --port 5173 --strictPort
```

Open [localhost:5173](http://localhost:5173). Use `localhost` consistently. The [socket helper](src/utils/socket.js) takes a different path for other hostnames, including `127.0.0.1`. Use two browser profiles to test a conversation. Tabs in the same browser profile normally share login cookies.

| Command inside `frontend/` | What it does |
| --- | --- |
| `npm ci` | Installs the exact dependency tree from this directory’s lockfile. It replaces the installed dependencies. |
| `npm run dev` | Starts Vite with hot updates while editing. |
| `npm run lint` | Runs ESLint, a static checker. Review its output separately from build results. |
| `npm run build` | Bundles browser code and copies public assets into `dist/`. |
| `npm run preview` | Serves the build locally. It supplies neither the API nor the production reverse proxy. |

> [!IMPORTANT]
> [Vite](https://vite.dev/guide/env-and-mode) embeds `VITE_*` values into the browser bundle. Keep all secrets in the backend. Restart Vite after changing local environment files. Rebuild and publish `dist/` after changing production values. This repository has separate frontend and backend installs.

## Architecture

A **single-page application** loads one HTML shell. React Router swaps screens as the URL changes. On a full refresh the web server must return the same HTML shell, even for a URL such as `/board/my`.

```mermaid
flowchart TD
  Entry["index.html → main.jsx"] --> Store["Redux Provider"]
  Store --> Router["BrowserRouter → App.jsx"]
  Router --> Layout["Layout · session and navigation"]
  Layout --> Screen["Outlet · current screen"]
  Screen -->|HTTP requests| Axios["Axios + BASE_URL"]
  Screen -->|chat and presence| Socket["Socket.IO client"]
  Axios --> API["Express API"]
  Socket --> API
  Screen -->|dispatch action| State["Redux slices"]
  State -->|selector updates view| Screen
```

### Read these files in order

1. [index.html](index.html) selects the theme before first paint. [main.jsx](src/main.jsx) mounts React and supplies the Redux store and browser history.
2. [App.jsx](src/App.jsx) declares routes, motion preferences and toast notifications. [Layout.jsx](src/components/Layout.jsx) restores the session, renders the shared navigation and inserts the selected route through `Outlet`.
3. [Navbar.jsx](src/components/Navbar.jsx) handles search, the account menu and logout. [BottomTabBar.jsx](src/components/BottomTabBar.jsx) provides mobile shortcuts. [Footer.jsx](src/components/Footer.jsx) exports the shared brand and landing links as well as the wordmark.
4. [appStore.js](src/utils/appStore.js) combines four **slices**. A slice holds one part of shared state and the operations that update it. `useSelector` reads that state. `dispatch` sends an action to a reducer, which calculates the next state.
5. [constants.js](src/utils/constants.js) supplies the HTTP base URL. [socket.js](src/utils/socket.js) constructs the chat connection. A URL path in one file does not configure the other.

| State | Owner | Lifetime |
| --- | --- | --- |
| Signed-in profile | [user](src/utils/userSlice.js) | Restored from the server after refresh |
| Discoverable developers | [feed](src/utils/feedSlice.js) | Updated when a card is acted on |
| Network and incoming requests | [connections](src/utils/connectionSlice.js), [requests](src/utils/requestSlice.js) | Shared lists cleared on logout |
| Drafts, filters, loading flags, chat messages | Individual components and hooks | Usually reset on unmount. Saved records live in MongoDB. |
| Login credential | Browser cookie | Sent with credentialed requests. JavaScript cannot read the HTTP-only token. |
| Appearance | `localStorage` key `devconnect-theme` | Persists in the same browser across sessions |

## Screen map

Paths here are browser locations. For example, opening `/feed` displays the screen, which fetches JSON from `/api/feed` in production.

| URL | Start reading here | Purpose |
| --- | --- | --- |
| `/` | [Home](src/components/Home.jsx) | Public landing page with interactive examples. A restored user goes to `/feed`. |
| `/login` | [Login](src/components/Login.jsx) | Switch between signup and login. Signup opens Profile. Login opens Feed. |
| `/profile` | [Profile](src/components/Profile.jsx) → [Editprofile](src/components/Editprofile.jsx) | Edit details, photo and skills with a live card preview |
| `/feed` | [Feed](src/components/Feed.jsx) → [UserCard](src/components/UserCard.jsx) | Interested or Ignore |
| `/search`, `/smart-matches` | [Search](src/components/Search.jsx), [SmartMatches](src/components/SmartMatches.jsx) | Name lookup and skill overlap |
| `/requests`, `/connections` | [Request](src/components/Request.jsx), [Connections](src/components/Connections.jsx) | Review requests and message accepted connections |
| `/chat/:targetUserid` | [Chat](src/components/Chat.jsx) | Direct conversation and online status |
| `/board`, `/board/new` | [Board](src/components/Board.jsx), [CreatePost](src/components/CreatePost.jsx) | Browse, filter or publish opportunities |
| `/board/my`, `/board/:postId` | [MyBoard](src/components/MyBoard.jsx), [PostDetail](src/components/PostDetail.jsx) | My posts, My applications, reviews and group links |
| `/groups`, `/groups/new` | [Groups](src/components/Groups.jsx), [CreateGroup](src/components/CreateGroup.jsx) | Group inbox and manual creation |
| `/groups/:groupId` | [GroupChat](src/components/GroupChat.jsx), [GroupMembers](src/components/GroupMembers.jsx) | History, live messages and member management |
| `/memberships` | [Memberships](src/components/Memberships.jsx) | Sync open payments, compare plans or view an active plan |
| `/payment-success`, `/payment-cancel` | [PaymentSuccess](src/components/PaymentSuccess.jsx), [PaymentFailed](src/components/PaymentFailed.jsx) | Return from Stripe Checkout |
| `/error` and unmatched URLs | [Error](src/components/Error.jsx) | Recovery screen using [shark.avif](public/shark.avif) |

A segment starting with `:` is a parameter. Replace it with a real record ID. Keep the exact capitalization of imports and filenames on Linux.

## Feature walkthroughs

### Restore a session

A fresh Redux store starts with a null user. On `/`, Layout waits for `GET /profile/view` so a signed-in user does not briefly see the landing page. A guest may get a normal 401. Check connectivity if a previously working session disappears. An API outage can also leave the user unset.

The logo targets Feed when signed in and Home when signed out. Logout calls the server, clears the four slices and replaces the current history entry with `/login`. The login page keeps the logo and theme control. Individual API routes enforce access independently of the browser.

### Find a collaborator

- **By name** — submit navbar search. For skill overlap, add skills in Profile, save, then open Smart Matches. The backend calculates the [match score](../backend/README.md#discovery).
- **By connection** — Interested creates a request. The other person chooses Requests → Accept. Connections → Message opens a direct chat. On mobile, Chats opens Connections.
- **By opportunity** — a post and its applications have their own lifecycle. Accepting an applicant creates group access without adding a personal connection.

```mermaid
sequenceDiagram
  participant A as Author
  participant API as DevConnect API
  participant B as Applicant
  A->>API: Create Team / Project with one spot
  B->>API: Apply from the post detail screen
  A->>API: My posts → Applicants → Accept
  API->>API: Reserve spot, create group, close full post
  API-->>A: Open group chat
  B->>API: Refresh My applications
  API-->>B: Accepted and group link
```

[boardHelpers.js](src/utils/boardHelpers.js) maps internal post types to labels and formats expiry. CreatePost converts comma-separated skills into unique lowercase values. Keep the form limits and expiry options aligned with [backend constants](../backend/src/utils/constants.js). The landing page’s people, posts and messages are labeled examples held in memory.

### Follow a chat message

HTTP loads saved messages. Socket.IO delivers new ones. Direct chat loads history and joins a room for the user pair. It ignores its own echoed messages. Group chat waits for `groupJoined`, merges history with live events by message ID and loads older messages using a `before` cursor. A cursor marks where the previous page ended.

Group sends wait up to 15 seconds for an acknowledgement. A timeout is ambiguous. Check history before resending. When leaving a screen, clean up listeners and disconnect the socket so returning to the chat does not duplicate messages.

### Recognize the integration boundaries

| Feature | Browser responsibility | Server responsibility |
| --- | --- | --- |
| Profile photo | Preview locally, then send `FormData` with `profilePic` and JSON-encoded skills | Upload to S3 and save the resulting URL |
| Membership | Request Checkout, follow Stripe’s URL, send returned `session_id` for verification, refresh state | Validate payment and update membership. Check Memberships before retrying a payment. |
| [AI assistant](src/components/AIChatbot.jsx) | Display a conversation and send one question up to 300 characters | Build the Gemini prompt. The model receives the current question without earlier chat turns. |

## Design system

- [index.css](src/index.css) defines Tailwind CSS 4 and daisyUI tokens. Use `bg-base-100` for panels, `bg-base-200` for the page, `text-base-content` for text and `border-line` for separation. Outfit is the display font and Inter is the body font.
- [ThemeToggle](src/components/ThemeToggle.jsx) updates the root `data-mode` attribute. Device preference applies until a manual choice is stored. Test refresh, system changes, two tabs and blocked storage. Keep the early script in `index.html` consistent with the toggle.
- [Home.css](src/components/Home.css) styles the shared navbar and scopes the illustrated landing palette, animations and continuous footer gradient. Preserve reduced-motion handling, sticky header clearance and keyboard focus.
- [MemberAvatar](src/components/MemberAvatar.jsx) and [tierIcons](src/utils/tierIcons.js) share Silver and Gold styling with profile cards. A badge renders account data. The server decides eligibility.

## Verification

| Symptom | First check |
| --- | --- |
| A deep link works only after clicking around | Check Nginx’s `try_files` fallback and the route in App. |
| Login succeeds, then the user disappears | Inspect the cookie, `withCredentials`, origin and `/profile/view` response in browser developer tools. |
| API returns HTML | Inspect the request URL. A missing `/api` prefix can send it to the React fallback. |
| Chat history works but new messages do not | Inspect the Socket.IO handshake, cookie and Nginx upgrade headers. |
| A new environment value has no effect | Check the active Vite mode, rebuild and verify which `dist` directory Nginx serves. |

**Before shipping**, run lint and build. Check 390px and 1440px in both themes. Test signup, logout, refreshing a private screen, searching, connecting, applying to a one-spot post and messaging from a second browser profile. Check empty lists, failed requests, back navigation, focus and the mobile tab bar. There is no automated browser test command in [package.json](package.json).

[Backend contracts](../backend/README.md) · [Deploy and recover](../deployment.md) · [Ritesh Gite](https://github.com/RiteshGite)
