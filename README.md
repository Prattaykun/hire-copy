# Hiring Assistant AI

An intelligent recruitment platform that automates job creation and candidate sourcing using AI agents.

## 📂 Folder Structure

- `web/frontend/`: Next.js application (Web Client)
- `web/backend/`: FastAPI application (API Server)
- `mobile/`: Expo application (Mobile Client)
- `scripts/`: Utility scripts (Schema generation, etc.)

## 🚀 Features

### 1. Job Creation Workflow
- **AI-Assisted JD Generation**: Uses **Groq (Llama 3)** to generate comprehensive Job Descriptions from simple inputs (Title, Skills).
- **Structured Job Management**: Track Salary, Location, Work Arrangement, and Team assignments.
- **Wizard UI**: Multi-step intuitive interface for creating jobs.

### 2. AI Sourcing Workflow (New)
A multi-agent system powered by **LangGraph** to find and screen candidates automatically.
- **Sourcing Agent**: Performs "X-Ray Searches" on LinkedIn and GitHub using **DuckDuckGo Structured Search** (Zero-cost).
    - **Yield Strategy**: Generates role/skill/location query variants per round, including:
        - `site:linkedin.com/in/ "Job Title" "Location"`
        - `site:linkedin.com/in/ "Job Title" "Skill"`
        - `site:github.com "Job Title"`
    - **Strict Filtering**: Accepts only real profile URLs (`linkedin.com/in/` or top-level `github.com/<username>`), discarding generic/non-profile pages.
- **Profile Fetching Agent**: Pulls richer profile evidence before screening.
    - **GitHub**: Uses `GITHUB_TOKEN` (if provided) to fetch user profile + recent repositories/languages.
    - **LinkedIn**: Uses Proxycurl when available; otherwise falls back to the search snippet.
- **Screening Agent**: Uses JD + required skills + fetched profile data to return structured accept/reject decisions (`is_match`) with **Match Score (0-100)** and rationale.
- **Accepted-Target Loop**: Sourcing runs in iterative rounds until the requested number of **accepted** candidates is reached (rejected profiles are not counted), or the configured max rounds are exhausted.
- **Async Embeddings**: Automatically generates 1536-dimension vector embeddings (using OpenAI `text-embedding-3-small`) in the background for hybrid semantic search across Jobs and Candidates.
- **AI Rationale**: Provides a text explanation (`ai_rationale`) for every score.

### 3. Organization Management
- **Multi-Organization Support**: Users can belong to multiple organizations seamlessly. The database schema stores active organizations natively via a `uuid[]` postgres array. An intuitive central dashboard (`/organizations`) lets members seamlessly switch contexts.
- **Settings & Teams**: Manage company details, branding, and team members per-organization.
- **Departments**: visual org chart and hierarchy.

### 4. Analytics Dashboard
A real-time dashboard (`/analytics`) providing insights into the recruitment pipeline.
- **Visualizations**:
    - **Hiring Pipeline**: A funnel chart tracking candidates from *Sourced* → *Applied* → *Hired*.
    - **Status Distribution**: A donut chart showing the breakdown of candidate statuses.
- **Key Metrics**:
    - **Total Jobs**: Count of all jobs created.
    - **Active Jobs**: Jobs currently published.
    - **Avg Time to Hire**: Dynamically calculates the duration between a candidate's `created_at` profile date and `hired_at` placement date utilizing a real-time Postgres/FastAPI pipeline algorithm.

### 5. Role-Based Navigation & Interfaces
- **Dynamic Sidebar**: Navigation links (e.g. Analytics, Organizations, Teams) conditionally render based on strict User Roles (`HR Head`, `Hiring Manager`, `Org Admin`, etc.).
- **UI State Integrity**: Next.js auth hooks automatically consume multi-tenant `activeOrgId` state to query Supabase securely, resolving data and authorization leaks.
- **Backend API (`web/backend/routers/analytics.py`)**:
    - `GET /api/analytics/metrics/{org_id}`: High-level counters (Total Candidates, Active Jobs).
    - `GET /api/analytics/pipeline/{org_id}`: Aggregated candidate counts by status for funnel visualization.
    - `GET /api/analytics/distribution/{org_id}`: Data for status distribution charts.

### 5. Interview Management & Cal.com Integration
- **Seamless Scheduling**: Invite candidates to interviews directly from the dashboard via the unified Interviews module.
- **Pending vs. Scheduled Tabs**: The Interviewer Dashboard cleanly segregates candidates currently "Awaiting Booking" from candidates with finalized calendar reservations.
- **Search & Filters**: Real-time reactive filters to instantly find candidates across organizations by Name, Email, or Pipeline Status.
- **Cal.com Integration**: Fetches real-time event types from Cal.com, automatically assigning `cal.com/username/slug` booking links based on the hiring manager's profile availability, with a fallback option for independent/custom URL linking.
- **Background Booking Sync (Auto-Promotion)**: Intercepts the FastAPI backend to securely poll the Cal.com API and cross-reference emails. When an "Invited" candidate finally schedules their block, the system automatically detects it, saves the `videoCallUrl`, and promotes the DB row to "Scheduled" so Interviewers can safely join the live room via the platform.
- **Automated Emailing**: Seamlessly emails sourced/applied candidates their calendar invite links utilizing the background Python SMTP implementation.
- **Candidate Portal**: Applicants securely log into their bespoke `app/(users)/find-jobs` public board to apply. Afterward, they utilize the unified `/my-applications` portal to persistently track application statuses in real-time, view employer decisions, and immediately join scheduled Cal.com video interviews directly from their dashboard without ever checking their email.
- **Feedback Loop**: Structured forms for interviewers to submit ratings (1-5), decisions, and detailed comments to automatically transition candidates to the final offer stages.
- **Semantic Vector Search**: Both global candidates and specific job applicants are indexed using OpenAI's `text-embedding-3-small` (1536 dim) for state-of-the-art hybrid searching (Vector + Keyword) on the candidate dashboard.
- **Asynchronous Vector Resynchronization**: One-click backend utility to regenerate missing OpenAI embeddings for legacy candidates after database migrations.

## 🧠 LangGraph Sourcing Workflow

We use **LangGraph** to orchestrate a multi-agent system that mimics a human recruiter's sourcing process.

### Why LangGraph?
LangGraph allows us to build **stateful, cyclic workflows** where agents can pass information to each other. Unlike a simple chain, it maintains a `State` object that evolves as it moves through the graph nodes.

### The Flow (`web/backend/langgraph_agent.py`)

1.  **Start**: The workflow is invoked with job context (`job_id`, title, description, skills, location) and sourcing controls (`exclude_urls`, `search_round`, accepted target for that round).

2.  **Node 1: Sourcing Agent (Segregation Strategy)**
    *   **Goal**: Distinguish high-quality candidates from general web noise.
    *   **Yield Strategy**: Uses **multi-query expansion** (role, skills, location), and round-based modifiers to widen discovery in later rounds.
    *   **Strict Segregation**:
        *   The agent only accepts URLs that match strict profile patterns: `linkedin.com/in/` or top-level `github.com/<username>`.
        *   It skips duplicates and previously-seen URLs from earlier rounds (`exclude_urls`).
        *   Generic pages, deep GitHub paths, and non-profile results are discarded.
    *   **Output**: A clean list of verified profile URLs and their snippets.

3.  **Node 2: Profile Fetching Agent**
    *   **Goal**: Gather stronger evidence before LLM scoring.
    *   **GitHub Fetch**: Pulls user bio/company and recent repos/languages via GitHub API (tokened when available).
    *   **LinkedIn Fetch**: Uses Proxycurl; falls back to snippet when API key is missing.
    *   **Output**: `fetched_profiles` map used by screening.

4.  **Node 3: Screening Agent (Filtering Intelligence)**
    *   **Goal**: Evaluate the relevance of the remaining profiles.
    *   **Tooling**: Groq structured output with Gemini fallbacks.
    *   **Logic**:
        *   **Entity Extraction**: Extracts a real person name and rejects directory/login/generic entries.
        *   **Relevance Scoring**: Compares profile evidence against **Job Title**, **Required Skills**, and **JD**.
        *   **Accept/Reject**: Uses explicit `is_match`; only accepted candidates proceed.
        *   **Structured Output**: Returns `{ is_match, score, rationale, name }`.
    *   **Output**: Accepted candidates, sorted by score (top-N can be applied per target).

5.  **Node 4: Enrichment & Storage**:
    *   Attempts to enrich email via Apollo (if API key available).
    *   Saves the candidate to the Supabase `candidates` table.
    *   **Background**: Triggers an async task to generate embeddings for semantic search.

6.  **API-Level Iteration (`web/backend/routers/candidates.py`)**:
    *   The `/api/candidates/source/{job_id}` endpoint supports `target_accepted_candidates`, `max_search_rounds`, and `max_results_per_query`.
    *   It invokes the graph repeatedly until accepted candidates hit the requested target (rejections are excluded from the count), or there are no new profiles / max rounds reached.

### Runtime Walkthrough (Example from Logs)

The following sequence explains exactly what happened in the observed `DevOps Engineer` sourcing run:

1. **Request + Preflight**
    - Browser sent `OPTIONS /api/candidates/source/{job_id}` (CORS preflight) and received `200`.
    - Actual `POST` request started sourcing for job `DevOps Engineer` with:
      - `target_accepted_candidates=10`
      - `max_search_rounds=5`
      - `max_results_per_query=20`

2. **Round 1: Sourcing Node**
    - Agent generated 11 query variants (role + skill + location, plus round modifiers).
    - It collected 97 valid profile URLs after strict URL filtering and deduplication.
    - Note: `Impersonate 'firefox_117' does not exist, using 'random'` is an upstream scraping warning/fallback, not a failure in your pipeline.

3. **Round 1: Fetch Node**
    - Agent fetched profile evidence for all 97 URLs.
    - GitHub profiles are enriched via GitHub API (token-aware).
    - LinkedIn profiles use Proxycurl if configured; otherwise snippet fallback is used.

4. **Round 1: Screening Node (Accept/Reject)**
    - Each profile was evaluated against Job Title + Required Skills + JD.
    - Most profiles were rejected because the extracted identity/evidence was weak (`Unknown`) or did not meet strict match criteria.
    - One model produced `400` (`tool calling is not supported with this model`), but screening continued via configured fallbacks.
    - Final screening output for the round: **10 accepted candidates**.

5. **Round 1: Enrichment Node**
    - Apollo enrichment attempted for each accepted profile.
    - All Apollo calls returned `403 Forbidden`; enrichment failed gracefully and pipeline continued.
    - Accepted candidates were still retained and processed without Apollo email enrichment.

6. **Iteration Stop Condition**
    - API logged: `Round 1: sourced=97, accepted=10, total_accepted=10`.
    - Because accepted target (10) was reached in round 1, no further rounds were executed.

7. **Persistence + Response**
    - 10 candidates were inserted/linked into `job_applications` (with `ai_score` and `ai_rationale`).
    - Background embedding tasks were queued for semantic search.
    - API returned `200 OK` for the sourcing POST.
    - Frontend then fetched refreshed candidates list via `GET /api/candidates/{job_id}`.

### Why You Saw Many Rejections

- The pipeline is intentionally strict: only `is_match=true` candidates count toward target.
- Profiles with poor extractable signal (often shown as `Unknown`) are rejected.
- This is expected when sourcing from broad public web results, especially for LinkedIn pages with limited accessible content.

## 🛠️ Tech Stack

- **Frontend**: Next.js 14, Tailwind CSS, TypeScript.
- **Backend**: FastAPI, Python.
- **AI/LLM**: Groq (Llama 3 70B), LangChain, LangGraph.
- **Database**: Supabase (PostgreSQL + pgvector).
- **Search**: DuckDuckGo Search (Structured).
- **Embeddings**: Google Gemini (`gemini-embedding-001`).

## ⚙️ Being a Developer (Getting Started)

### Quick Start (One Command)
To start both the Backend (with strict virtual environment) and Frontend servers:
```powershell
.\dev.ps1
```

### Manual Setup

1. **Environment Variables**:
   Create `.env` in `web/backend` and `.env.local` in `web/frontend` with:
   ```env
   GROQ_API_KEY=gsk_...
   SUPABASE_URL=...
   SUPABASE_KEY=...
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```

2. **Backend**:
   ```bash
   cd web/backend
   python -m venv .venv
   source .venv/bin/activate  # or .venv\Scripts\activate on Windows
   pip install -r requirements.txt
   uvicorn main:app --reload
   ```

3. **Frontend**:
   ```bash
   cd web/frontend
   npm install
   npm run dev
   ```

## 🗄️ Database Migrations
SQL migrations are stored in `web/schemas`. Run these in your Supabase SQL Editor:

1.  `generated_schema.sql`: Base schema (Users, Orgs).
2.  `jobs_update.sql`: Adds fields for Job Creation (Salary, Location, etc.).
3.  `candidates_update.sql`: Adds `ai_rationale` column for Sourcing Agent.
4.  `fix_google_oauth_trigger.sql`: Updates the NextAuth/Supabase hook to read `full_name` and `picture` from Google SSO.

## ☁️ Deployment

### Frontend (Vercel)
- Root Directory: `web/frontend`
- Env Vars: `NEXT_PUBLIC_API_URL` (your backend URL)

### Backend (OVH VPS via GitHub + systemd)

This is the fastest production-style setup for the FastAPI API on an OVH Ubuntu VPS, including private GitHub repository access.
```
ssh ubuntu@57.129.62.128
```

1. **Install system dependencies on VPS**
    ```bash
    sudo apt update
    sudo apt install -y python3 python3-venv python3-pip git
    ```

2. **Prepare deployment directory**
    ```bash
    sudo mkdir -p /opt/hiringassistant
    sudo chown -R ubuntu:ubuntu /opt/hiringassistant
    cd /opt/hiringassistant
    ```

3. **(Private repo) Configure GitHub deploy key**
    ```bash
    mkdir -p ~/.ssh && chmod 700 ~/.ssh
    ssh-keygen -t ed25519 -f ~/.ssh/hiringassistant_deploy -C "hiringassistant-ovh-deploy" -N ""
    cat ~/.ssh/hiringassistant_deploy.pub
    ```
    - Copy the printed key and add it in GitHub:
      - Repository → **Settings** → **Deploy keys** → **Add deploy key**
      - Keep write access disabled unless you explicitly need pushes from server

    Then configure SSH on the VPS:
    ```bash
    cat > ~/.ssh/config << 'EOF'
    Host github.com
      HostName github.com
      User git
      IdentityFile ~/.ssh/hiringassistant_deploy
      IdentitiesOnly yes
    EOF
    chmod 600 ~/.ssh/config

    ssh-keyscan github.com >> ~/.ssh/known_hosts
    chmod 644 ~/.ssh/known_hosts
    ssh -T git@github.com
    ```

4. **Clone repo and install backend dependencies**
    ```bash
    cd /opt/hiringassistant
    git clone git@github.com:barotdhrumil21/hiringassistant-ai.git app
    cd /opt/hiringassistant/app/web/backend

    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    ```

5. **Create backend `.env` on server**
    ```bash
    nano /opt/hiringassistant/app/web/backend/.env
    ```
    Add required production variables (for example: `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `APOLLO_API_KEY`, `CAL_KEY`, `CAL_USERNAME`, `SMTP_EMAIL`, `SMTP_PASSWORD`, `OPENAI_KEY`, `GITHUB_TOKEN`, etc.).

    Save in Nano: `Ctrl+O` → `Enter`, then `Ctrl+X`.

### Edit `.env` Later on VPS (After Initial Deployment)

Use this whenever you need to change secrets, URLs, or API keys on the server.

1. **Go to backend directory**
    ```bash
    cd /opt/hiringassistant/app/web/backend
    ```

2. **Create a backup before editing**
    ```bash
    cp .env .env.bak.$(date +%Y%m%d-%H%M%S)
    ```

3. **Edit file with Nano**
    ```bash
    nano .env
    ```
    - Save: `Ctrl+O`, then `Enter`
    - Exit: `Ctrl+X`
    - Cancel save prompt: `Ctrl+C`

4. **Quickly verify values were updated**
    ```bash
    grep -E '^(SUPABASE_URL|FRONTEND_URL|CAL_USERNAME)=' .env
    ```

5. **Restart backend to apply `.env` changes**
    ```bash
    sudo systemctl restart hiringassistant-backend
    sudo systemctl status hiringassistant-backend --no-pager
    journalctl -u hiringassistant-backend -n 50 --no-pager
    ```

6. **Rollback `.env` if needed**
    ```bash
    ls -1t .env.bak.* | head -n 3
    cp <BACKUP_FILE> .env
    sudo systemctl restart hiringassistant-backend
    ```

6. **Create `systemd` service**
    ```bash
    sudo tee /etc/systemd/system/hiringassistant-backend.service > /dev/null << 'EOF'
    [Unit]
    Description=Hiring Assistant FastAPI Backend
    After=network.target

    [Service]
    User=ubuntu
    WorkingDirectory=/opt/hiringassistant/app/web/backend
    EnvironmentFile=/opt/hiringassistant/app/web/backend/.env
    ExecStart=/opt/hiringassistant/app/web/backend/.venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --workers 2
    Restart=always
    RestartSec=5

    [Install]
    WantedBy=multi-user.target
    EOF
    ```

7. **Enable and start service**
    ```bash
    sudo systemctl daemon-reload
    sudo systemctl enable hiringassistant-backend
    sudo systemctl start hiringassistant-backend
    ```

8. **Verify status and logs**
    ```bash
    sudo systemctl status hiringassistant-backend
    journalctl -u hiringassistant-backend -f
    ```

9. **Deploy updates from GitHub**
    ```bash
    cd /opt/hiringassistant/app
    git pull

    cd web/backend
    source .venv/bin/activate
    pip install -r requirements.txt
    sudo systemctl restart hiringassistant-backend
    ```

### When the GitHub Repo Updates (Operations Playbook)

Use this checklist whenever new commits are pushed to the branch deployed on the VPS.

1. **Go to project directory and inspect incoming changes**
    ```bash
    cd /opt/hiringassistant/app
    git fetch origin
    git log --oneline HEAD..origin/main
    ```

2. **Pull latest code**
    ```bash
    git pull origin main
    ```

3. **Update Python dependencies (if changed)**
    ```bash
    cd /opt/hiringassistant/app/web/backend
    source .venv/bin/activate
    pip install -r requirements.txt
    ```

4. **Restart backend service**
    ```bash
    sudo systemctl restart hiringassistant-backend
    ```

5. **Verify deployment health**
    ```bash
    sudo systemctl status hiringassistant-backend
    journalctl -u hiringassistant-backend -n 100 --no-pager
    curl -I http://127.0.0.1:8000/docs
    ```

6. **If deployment fails: quick rollback to previous commit**
    ```bash
    cd /opt/hiringassistant/app
    git log --oneline -n 5
    git reset --hard <PREVIOUS_COMMIT_SHA>

    cd /opt/hiringassistant/app/web/backend
    source .venv/bin/activate
    pip install -r requirements.txt
    sudo systemctl restart hiringassistant-backend
    ```

7. **Useful one-liner for routine updates**
    ```bash
    cd /opt/hiringassistant/app && git pull origin main && cd web/backend && source .venv/bin/activate && pip install -r requirements.txt && sudo systemctl restart hiringassistant-backend && sudo systemctl status hiringassistant-backend --no-pager
    ```

> If your default branch is not `main`, replace `main` in the commands above.

10. **Troubleshooting**
    - **Error**: `Unit hiringassistant-backend.service not found`
      - Cause: service file does not exist yet
      - Fix: create `/etc/systemd/system/hiringassistant-backend.service`, then run:
        ```bash
        sudo systemctl daemon-reload
        sudo systemctl enable hiringassistant-backend
        sudo systemctl start hiringassistant-backend
        ```

11. **(Recommended) Reverse proxy + HTTPS**
    - Put Nginx in front of port `8000`
    - Configure SSL using Let's Encrypt (`certbot`)

### Backend (Render)
- Root Directory: `web/backend`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn main:app --host 0.0.0.0 --port 10000`
- Env Vars: `SUPABASE_URL`, `SUPABASE_KEY`, `GROQ_API_KEY`
