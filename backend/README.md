# DevConnect · Backend

**One Node.js process handles HTTP requests and live chat.** Express serves the API, Socket.IO delivers events, and Mongoose maps JavaScript objects to MongoDB documents. The [React client](../frontend/README.md) calls this service directly in development and through [Nginx on EC2](../deployment.md) in production.

[Run locally](#run-locally) · [Request lifecycle](#request-lifecycle) · [Data model](#data-model) · [HTTP reference](#http-reference) · [Live chat](#live-chat) · [Payments](#payments) · [Troubleshooting](#troubleshooting)

## Run locally

Use Node.js 24, npm and a separate development database on MongoDB Atlas or a replica set. A **replica set** supports transactions, which let several document writes commit or fail together. A standalone MongoDB server can pass a login test and still fail when accepting applications or sending group messages. See [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/).

> [!WARNING]
> [database.js](src/config/database.js) attempts to drop the legacy `users.emailId_1` index at every startup and catches errors. Back up existing data and inspect indexes before connecting a new build. Use a disposable database for local development.

From the repository root, run the following in a terminal.

```bash
cd backend
npm ci
umask 077
touch .env
chmod 600 .env
nano .env
```

Set one line per variable. Replace the example values locally. Use a database user scoped to the development database, allow your current IP in Atlas and percent-encode special characters in URI credentials.

```dotenv
PORT=7777
FRONTEND_URL=http://localhost:5173
MONGO_URI=mongodb+srv://DB_USER:DB_PASSWORD@CLUSTER_HOST/devConnectDev
JWT_SECRET_KEY=REPLACE_WITH_A_RANDOM_SECRET
STRIPE_SECRET_KEY=REPLACE_WITH_STRIPE_TEST_KEY
STRIPE_WEBHOOK_SECRET=REPLACE_WITH_LOCAL_LISTENER_SECRET
GEMINI_API_KEY=REPLACE_WITH_GEMINI_KEY
AWS_REGION=ap-south-1
AWS_BUCKET_NAME=REPLACE_WITH_DEVELOPMENT_BUCKET
AWS_ACCESS_KEY=REPLACE_WITH_LIMITED_ACCESS_KEY
AWS_SECRET_KEY=REPLACE_WITH_LIMITED_SECRET_KEY
DEFAULT_PROFILE_PHOTO=https://example.org/default-avatar.png
```

| Values | How the service uses them |
| --- | --- |
| `PORT`, `FRONTEND_URL` | Express defaults to 7777. Use the browser origin with scheme and port, no trailing slash. It controls allowed origins, Socket.IO and both payment return URLs. |
| `MONGO_URI`, `JWT_SECRET_KEY` | The database must connect before the port opens. Generate a private signing secret with `openssl rand -hex 32`. Changing it invalidates existing tokens. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe initializes at import time. Set a test API key even for a first boot. The webhook signing secret belongs to a specific listener or destination. |
| `AWS_*` | [S3 client](src/config/s3.js) explicitly reads these custom names. Uploads and deletion need working credentials. The current code does not automatically use an EC2 role. |
| `DEFAULT_PROFILE_PHOTO` | The profile cleanup check uses this URL. The [schema](src/Models/User.js) gets its default from [constants](src/utils/constants.js). Keep both aligned. |
| `GEMINI_API_KEY` | Used by the AI assistant. Without a working key and model, it returns fallback text. |

Start from `backend/` so dotenv finds the right file.

```bash
npm run dev
```

`npm run dev` uses nodemon to restart on source edits. `npm start` runs Node directly. Restart explicitly after editing `.env`. In another terminal check the API, then [start the frontend](../frontend/README.md#run-locally).

```bash
curl -i http://localhost:7777/profile/view
```

**Expected for a guest** — HTTP 401 and `Please Login!`. This checks that Express and the authentication middleware responded. It does not test payment, storage or chat.

## Request lifecycle

```mermaid
flowchart LR
  Client["Browser"] -->|HTTP| API["Express"]
  Client <-->|events| WS["Socket.IO"]
  API --> Auth["Cookie and JWT middleware"]
  WS --> SocketAuth["Socket authentication"]
  Auth --> Routes["Feature routes"]
  Routes --> DB[("MongoDB")]
  SocketAuth --> DB
  Routes --> S3["S3 · profile images"]
  Routes --> Pay["Stripe Checkout"]
  Pay -->|signed webhook| Raw["Raw body handler"]
  Raw --> DB
  API --> AI["AI route → Gemini"]
```

1. [app.js](src/app.js) reads environment values, registers credentialed CORS, mounts the Stripe webhook before JSON parsing, then loads cookie parsing, JSON parsing and the feature routers. CORS tells browsers which origins may read responses.
2. [auth.js](src/routes/auth.js) hashes passwords with bcrypt and signs a JSON Web Token (JWT) containing the user ID. The browser stores it in the `token` cookie. HTTP-only keeps scripts from reading the cookie. SameSite Lax restricts cross-site delivery.
3. [HTTP middleware](src/middlewares/auth.js) verifies the signature and expiry, finds the user and sets `req.user`. [Socket middleware](src/middlewares/socketAuth.js) performs a separate handshake check and sets `socket.user`. Authentication identifies the caller. Authorization checks what the caller may do.
4. Routers validate input and interact with models. Mongoose **schemas** define fields and constraints. **Indexes** speed up lookups and can enforce uniqueness. An **ObjectId** is MongoDB’s record identifier. `populate` resolves a referenced ID into selected fields.
5. Express and Socket.IO share an HTTP server. It starts listening only after the database connection resolves. Restarting clears in-memory presence. Persisted messages survive.

**Session timing:** the JWT lasts one day. Signup sets an eight-hour cookie and login sets a seven-day cookie. The shorter applicable lifetime wins. A visible cookie can contain an expired token.

## Data model

| Model | Key relationships and decisions |
| --- | --- |
| [User](src/Models/User.js) | Unique `emailID`, hashed password, profile, skills, membership type and expiry. First name 4–15 characters. Optional age minimum 18. Up to 20 profile skills. |
| [ConnectionRequest](src/Models/connectionRequest.js) | Directed pair of users. An `accept` record serves as the connection. Collection name is `ConnectionRequests`. |
| [Chat](src/Models/chat.js) | A participant pair with embedded messages. Direct history reads the conversation together. Monitor document growth. |
| [Post](src/Models/Post.js) | Author, type, skills, spots, accepted count, expiry, status and optional group ID. Expiry is evaluated by time. |
| [PostApplication](src/Models/postApplication.js) | A unique compound index on post and applicant prevents duplicates. States are pending, accepted and rejected. |
| [Group](src/Models/group.js) | Creator, optional source post, member roles and join dates, plus a recent message preview. |
| [GroupMessage](src/Models/groupMessage.js) | Individual messages reference a group and sender. Separate documents allow paginated history. |
| [Payment](src/Models/payment.js) | Collection `Payments`. `orderId` is the Stripe Checkout session ID. `paymentId` is the payment intent. User membership is stored separately. |

### Discovery

[User routes](src/routes/user.js) exclude yourself and users with prior connection records in either direction from the feed and matches. This includes ignored and rejected interactions. Feed ordering prioritizes Gold, then Silver, then free. Smart Matches ranks positive skill overlaps using the **Jaccard score**.

```text
A = React, Node.js        B = React, Python
Shared = React            Combined = React, Node.js, Python
Match = round(100 × 1 / 3) = 33%
```

The calculation lowercases skills and uses distinct sets. Empty skills yield no matches. Score ties favor newer accounts. A membership does not multiply this score.

### One application, several writes

```mermaid
flowchart TD
  Open["Open post"] --> Pending["Another user applies"]
  Pending -->|withdraw| Gone["Application removed"]
  Pending -->|reject| Rejected["Rejected"]
  Pending -->|author accepts| Tx["Transaction checks expiry, owner and capacity"]
  Tx --> Slot["Increment accepted count and accept application"]
  Slot --> Group["Create or reuse group and add applicant"]
  Group --> Full{"Last spot?"}
  Full -->|Yes| Closed["Closed · full"]
  Full -->|No| More["Open for more applicants"]
```

[post.js](src/routes/post.js) conditionally updates the post so two applicants cannot both take the last spot. [groupService.js](src/utils/groupService.js) operates in the same transaction. A failed operation rolls back the other writes. First acceptance creates a group with the author as admin. Subsequent acceptances add members. An absent group can be recreated during a later acceptance.

Closing is permanent. Deleting a post removes its applications. The group survives either action. Leaving a group does not restore a consumed spot. The post workflow is independent of direct connections.

## HTTP reference

Paths below are relative to `http://localhost:7777` locally and `https://YOUR_DOMAIN/api` through the production proxy. A colon denotes a path parameter. Use JSON unless specified. Routes require the cookie by default. Signup, login, logout and AI are public. Stripe authenticates webhook deliveries with a signature.

### Accounts and discovery

| Method and path | Input or result |
| --- | --- |
| `POST /signup` | `firstName`, `lastName`, `emailID`, `password`. Sets cookie. |
| `POST /login` · `POST /logout` | Login takes `emailID` and `password`. Logout expires the cookie. |
| `GET /profile/view` · `GET /profile/targetUser/:id` | Current profile or a target profile |
| `PATCH /profile/edit` | Multipart profile fields, JSON string `skills` and optional `profilePic` up to 5 MiB. See [upload.js](src/middlewares/upload.js). |
| `PATCH /profile/password` | `oldPassword` and `newPassword`. This is an API endpoint. |
| `GET /feed` · `GET /user/smart-matches` | Page-based discovery. Matches return up to 10 per page. |
| `GET /user/search` | `query` searches names. `page` selects results in batches of nine. |
| `POST /request/send/:status/:touserId` | `interested` or `ignored`, using the target user ID |
| `GET /user/requests/recieved` | Incoming requests. Preserve the existing spelling `recieved`. |
| `POST /request/review/:status/:requestId` | `accept` or `reject`, using the request ID |
| `GET /user/connections` · `GET /chat/:targetUserId` | Accepted connections and direct history. History returns 403 without a connection. |

### Board

| Method and path | Behavior |
| --- | --- |
| `POST /post/create` | Publish a post. See example below. |
| `GET /post/list` | Open, unexpired, newest first. Filters `type`, `skill`, `q` (title), `page` and `limit` (up to 20). |
| `GET /post/mine` · `GET /post/applied` | Most recent 100 authored posts or applications |
| `GET /post/:postId` | Detail and caller-specific status |
| `POST /post/:postId/apply` · `DELETE /post/:postId/apply` | Optional `message` up to 300 characters. Withdraw only while pending. Up to 20 pending applications per applicant. |
| `GET /post/:postId/applications` | Author reviews applicants |
| `POST /post/:postId/applications/:applicationId/accept` | Accept one pending applicant and return group information |
| `POST /post/:postId/applications/:applicationId/reject` | Reject one pending applicant |
| `POST /post/:postId/close` · `DELETE /post/:postId` | Author closes or permanently deletes |

```json
{
  "type": "team",
  "title": "Build a study planner",
  "description": "Looking for two developers to build the calendar and API.",
  "skills": ["React", "Node.js"],
  "spots": 2,
  "expiresInDays": 14
}
```

Types are `team`, `study`, `interview-prep`, `mentor` and `open-source`. Limits are 80 characters for titles, 1,000 for descriptions, 10 skills of up to 30 characters each, 1–19 spots and 1–30 days. The default is 14 days. See [constants.js](src/utils/constants.js).

### Groups, AI and billing

| Method and path | Behavior |
| --- | --- |
| `POST /group/create` | `name` up to 50 characters and `memberIds` containing 1–19 distinct accepted connections. Manual creation checks the ten-owned-group limit. |
| `GET /group/mine` · `GET /group/:groupId` | Group inbox and member-only detail |
| `PATCH /group/:groupId` · `DELETE /group/:groupId` | Admin renames or deletes the group and its history |
| `POST /group/:groupId/members` | Admin adds accepted connections via `memberIds`. Maximum 20 total members. |
| `DELETE /group/:groupId/members/:userId` | Leave or remove a member. Creator departure transfers ownership. Last departure deletes the group and messages. |
| `GET /group/:groupId/messages` | `limit` defaults to 30, maximum 50. Send `nextCursor` as `before` for older messages. |
| `POST /ai/chat` | `message` up to 300 characters. Returns `reply`. |
| `POST /payment/create-checkout-session` | `planType` is `Silver` or `Gold`. Returns a checkout URL. |
| `POST /payment/verify` · `POST /payment/sync` | Verify a `sessionId` for the caller or reconcile their open payments |
| `POST /payment/webhook` | Raw Stripe request body and `stripe-signature` header |

## Live chat

[Socket server](src/utils/socket.js) · [Direct client](../frontend/src/components/Chat.jsx) · [Group client](../frontend/src/components/GroupChat.jsx)

A **room** is a set of connected sockets that receive the same broadcast. An **acknowledgement** is a reply to one send operation. Presence uses a map from user IDs to sets of socket IDs so closing one tab can leave another online.

| Client sends | Server sends | Meaning |
| --- | --- | --- |
| `joinChat` with `targetUserid` | — | Join the room named from the sorted pair of IDs |
| `sendMessage` with `targetUserid` and `newMsg` | `receiveMessage` | Save then broadcast the direct message |
| `checkOnlineStatus` | `onlineStatus`, `userStatusChanged` | Query presence and listen for changes |
| `joinGroup` with `groupId` | `groupJoined` or `groupError` | Validate membership and join the group room |
| `sendGroupMessage` with `groupId` and `text` | `receiveGroupMessage` plus acknowledgement | Update group preview and save message atomically. Limit 2,000 characters and 20 sends per socket in ten seconds. |
| Membership changes over HTTP | `removedFromGroup`, `groupDeleted` | Notify affected clients and remove room access |

## Payments

| Plan | Price and duration | Open, unexpired posts |
| --- | --- | --- |
| Free | No charge | 3 |
| Silver | ₹499 for 3 months | 10 |
| Gold | ₹999 for 6 months | Unlimited |

[Checkout](src/routes/payment.js) creates a one-time card payment in INR. Stripe receives paise, so ₹499 becomes 49,900. Active memberships block another checkout. The expiry is calculated from activation. [Effective plan](src/utils/membership.js) treats missing or elapsed expiry as free for post caps. Login also downgrades expired memberships.

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant Stripe
  participant DB as MongoDB
  Browser->>API: Choose plan
  API->>Stripe: Create Checkout session
  API->>DB: Store open payment and session ID
  API-->>Browser: Checkout URL
  Browser->>Stripe: Complete hosted checkout
  par Server notification
    Stripe->>API: Signed checkout.session.completed
  and Browser return
    Stripe-->>Browser: payment-success with session_id
    Browser->>API: Verify sessionId
    API->>Stripe: Retrieve session and check owner and paid status
  end
  API->>DB: Conditionally complete payment, then save user
```

The [webhook](src/routes/paymentWebhookHandler.js) verifies the signature using the original bytes. Parsing JSON first changes what the handler receives. A return page alone cannot establish payment. Memberships also calls `/payment/sync` for open orders.

**Idempotency** means repeated processing has the same effect as processing once. The conditional payment update guards against duplicate activation. The user write is separate. If it fails after payment completion, syncing open payments may miss the discrepancy. Compare Stripe status, `Payments.orderId`, the linked user and expiry before any manual correction. Never ask for another payment to repair a mismatch.

## Troubleshooting

| Observation | Where to look |
| --- | --- |
| Login works, saving reports missing `emailID` | Login accepts legacy `emailId`. Mongoose requires `emailID` on save. Back up, check both spellings and uniqueness, then plan a reviewed migration. |
| No listener on 7777 | Check MongoDB access, startup configuration and logs. A database failure can leave no listening server. |
| 400 / 401 / 403 / 404 / 409 | Check validation, session, permissions, record existence and duplicate or already-processed actions respectively. Error responses vary between text, `error`, `errors` and `message`. |
| Group actions fail while ordinary reads work | Verify transaction support, membership, role, capacity and post expiry. |
| AI says it cannot connect even with HTTP 200 | [AI route](src/routes/ai.js) returns fallback text from [geminiService](src/utils/geminiService.js). Check redacted provider errors, configured model availability, key, quota and connectivity. The prompt lives in [constants](src/utils/constants.js). |
| Photo preview works but saved image fails | Check multipart field name, 5 MiB limit, bucket region, object access and the saved URL. A local preview does not prove an upload succeeded. |

### Production review

These are current limitations to address before relying on this build for sensitive data or live payments.

- Return explicit safe user fields. Some handlers send full user documents and can expose password hashes. Set Secure cookies on HTTPS, review the CORS allowlist and enforce the same connection authorization for direct socket actions as for HTTP history.
- Add abuse limits to the public AI route. Keep credentials, personal data, signed URLs and payment payloads out of prompts, logs and issue reports.
- Move index cleanup to a reviewed migration. Validate image uploads and save a replacement URL before deleting the old object. The current order can leave a broken photo after validation fails.
- Check paid status in the webhook as well as verification, make payment and membership writes recoverable together, and reconcile plan descriptions with enforced benefits. Do not infer request quotas or verification marks from marketing strings.
- Keep one process until room delivery and presence are coordinated across workers. A process restart clears local state, and a second process has its own map.

### Regression checks

`npm test` in [package.json](package.json) is a placeholder that exits with an error. Run `node --check src/app.js` for syntax, then use two development accounts and Stripe sandbox. Verify duplicate application rejection, a race for the last spot, group removal, chat history after reconnect, payment replay and login expiry. Verify persisted state as well as the UI.

[Frontend screens](../frontend/README.md) · [Deployment and rollback](../deployment.md) · [Ritesh Gite](https://github.com/RiteshGite)
