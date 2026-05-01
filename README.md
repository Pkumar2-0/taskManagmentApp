# Team Task Manager (Full-Stack)

A full-stack web app for project/task collaboration with role-based access:

- Signup/Login with JWT authentication
- Project creation and team member assignment
- Task creation, assignment, and status updates
- Dashboard for status totals and overdue tasks
- SQL database schema with relationships and constraints

## Tech Stack

- Backend: Node.js + Express
- Database: SQLite
- Auth: JWT + bcrypt
- Frontend: Vanilla HTML/CSS/JS

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create your env file:

```bash
copy .env.example .env
```

3. Update `.env` values (especially `JWT_SECRET`).

4. Start app:

```bash
npm run dev
```

Server runs at `http://localhost:5000`.

## API Endpoints

### Auth

- `POST /api/auth/signup`
- `POST /api/auth/login`

### Projects

- `POST /api/projects` (Admin only)
- `GET /api/projects` (project members)
- `POST /api/projects/:projectId/members` (Admin owner only)

### Tasks

- `POST /api/tasks` (project members)
- `GET /api/tasks/project/:projectId` (project members)
- `PATCH /api/tasks/:taskId/status`
  - Admin: can update any project task
  - Member: only tasks assigned to self

### Dashboard

- `GET /api/dashboard`
  - Returns `totalTasks`, `todoCount`, `inProgressCount`, `doneCount`, `overdueCount`
  - Returns top 10 upcoming pending tasks

## Database Relations

- `users` 1-to-many `projects` (owner)
- `projects` many-to-many `users` via `project_members`
- `projects` 1-to-many `tasks`
- `users` 1-to-many `tasks` as creator and optional assignee
