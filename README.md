<div align="center">
  <img src="frontend/public/dev-station.webp" width="340" alt="DevConnect’s retro computer and astronaut cat">
  <h1>DevConnect</h1>
  <p><strong>Find developers to build, study, and practice with.</strong></p>
  <p>
    <a href="https://devconnect-hub.duckdns.org/"><strong>Open DevConnect</strong></a> ·
    <a href="frontend/README.md">Frontend</a> ·
    <a href="backend/README.md">Backend &amp; API</a> ·
    <a href="deployment.md">AWS deployment</a>
  </p>
</div>

DevConnect helps developers find collaborators through shared skills and open opportunities. Post what you want to work on, review applications, and start a group chat with the people you accept. You can also connect directly with someone and message them one-on-one.

## From an idea to a team

Imagine you want to build a study planner over the weekend. You can write the React frontend, but you need someone to design the database and someone to build the API.

1. **Create a post.** Open **Board → Create post**, select **Team / Project**, add Node.js and MongoDB, and set two open spots.
2. **Review applications.** Developers can find the post by title, type, or skill and apply with a short message. Track responses under **My board → My posts**.
3. **Start the conversation.** Accept the first applicant to create a group chat. The next person you accept joins that same group. The post closes when both spots are filled.

Applicants can follow their progress under **My board → My applications**. Closing the post keeps the group chat available.

## Explore the app

| Goal | Where to go |
| --- | --- |
| Find someone with similar skills | Add skills to **Profile**, then open **Smart Matches**. Rankings use the percentage of distinct skills shared across both profiles. |
| Find a study partner or mentor | Browse **Board** for team projects, study partners, interview prep, mentorship, and open source opportunities. |
| Meet developers individually | Choose **Interested** in the feed. Once the request is accepted, open **Connections → Message**. |
| Start a group with people you know | Open **Groups → Create group** and select existing connections. Admins can manage the roster. |
| Get help using the app | Ask **DevConnect AI** a question about a feature or get help drafting a post. |
| Compare account options | **Memberships** shows Silver and Gold benefits, including profile styling, feed priority, and higher active post limits. |

The landing page includes interactive examples. Sign in to use your own profile, posts, and conversations. The sun and moon control changes the theme across the app and remembers your preference.

## Architecture

```mermaid
flowchart LR
  Browser["React + Redux Toolkit"] -->|HTTPS| Proxy["Nginx on EC2"]
  Proxy -->|Pages and assets| Site["Vite build"]
  Proxy -->|HTTP API| API["Node.js + Express"]
  Proxy <-->|Live chat| Chat["Socket.IO"]
  API --> DB[("MongoDB Atlas")]
  Chat --> DB
  API --> Images["Amazon S3"]
  API --> AI["Gemini"]
  API --> Pay["Stripe Checkout"]
  Pay -->|Signed webhook| Proxy
```

- **Frontend** — React Router handles navigation, Redux Toolkit holds shared state, and Tailwind CSS with daisyUI provides the light and dark themes.
- **Backend** — Express and Socket.IO share a Node.js server. Mongoose manages data in MongoDB. Accepting an applicant uses a transaction so the spot count, application status, and group membership change together.
- **Deployment** — Nginx serves the built frontend and forwards `/api/` traffic to the backend. PM2 manages the Node process. S3 stores profile photos, Stripe handles checkout, and Gemini powers the assistant.

## Run locally

Use **Node.js 24**, npm, and MongoDB Atlas or a MongoDB replica set. A standalone database cannot run the transactions used by the Board and group chat.

```bash
git clone https://github.com/RiteshGite/DevConnect.git
cd DevConnect
```

**1. Start the backend.** Create `backend/.env` using the [backend configuration guide](backend/README.md#run-locally). Use a development database and Stripe test credentials. Review the startup index cleanup before connecting an existing database.

```bash
cd backend
npm ci
npm run dev
```

**2. Start the frontend.** In a second terminal, from the repository root, run the following.

```bash
cd frontend
npm ci
VITE_BACKEND_URL=http://localhost:7777 npm run dev -- --port 5173 --strictPort
```

Open [localhost:5173](http://localhost:5173). Use two separate browser profiles to try the author and applicant flows side by side.

> [!TIP]
> Install dependencies in each application directory. Keep private credentials in the backend. Vite embeds frontend environment values into the browser bundle.

## Documentation

| Guide | What you’ll find |
| --- | --- |
| [Frontend guide](frontend/README.md) | Screen map, session restoration, Redux slices, themes, and chat events |
| [Backend guide](backend/README.md) | Data models, all 40 HTTP endpoints, matching algorithm, group permissions, and Stripe payment recovery |
| [Deployment and recovery](deployment.md) | EC2 setup, DNS, Nginx, HTTPS, PM2, release verification, rollback, and a glossary |

Before a public launch or live payments, review the [production checklist](backend/README.md#production-review).

---

Built by [Ritesh Gite](https://github.com/RiteshGite)
