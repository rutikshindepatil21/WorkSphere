# WorkSphere API

Base URL: `http://localhost:4000/api/v1`

## Authentication

Send `Authorization: Bearer <access-token>`.

## Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create organization and owner |
| POST | `/auth/login` | Create access and refresh tokens |
| POST | `/auth/refresh` | Rotate refresh token |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/organizations/me` | Read current organization |
| POST | `/organizations/me/invitations` | Invite a user |
| POST | `/teams` | Create team |
| GET | `/teams` | List organization teams |
| POST | `/projects` | Create project |
| GET | `/projects?page=&limit=` | Paginate projects |
| PATCH | `/projects/:id` | Optimistically update project |
| POST | `/projects/:id/milestones` | Create milestone |
| POST | `/projects/:id/tasks` | Create task/subtask |
| GET | `/projects/:id/tasks` | List project tasks |
| PATCH | `/tasks/:id` | Optimistically update task |
| POST | `/tasks/:id/comments` | Add comment |
| GET | `/tasks/:id/comments` | List comments |
| GET | `/activity` | Organization activity history |

## Response format

Success:

```json
{
  "data": {},
  "meta": {
    "requestId": "uuid",
    "pagination": {}
  }
}
```

Errors:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Safe description",
    "requestId": "uuid"
  }
}
```
