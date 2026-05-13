# CHANGELOG

## API Deviations from openapi.yaml

### Added endpoints (not in original spec)
- `GET /api/auth/verify-email` — email verification
- `POST /api/auth/forgot-password` — password reset request  
- `POST /api/auth/reset-password` — password reset
- `POST /api/auth/resend-verification` — resend verification
- `POST /api/social/activity/:trackId/react` — emoji reactions
- `DELETE /api/social/activity/:trackId/react` — remove reaction
- `GET /api/social/compatibility/:userId` — music taste compatibility
- `POST /api/social/block/:userId` — block user
- `PATCH /api/users/me/ghost-mode` — ghost mode toggle
- `GET /api/users/me/recap` — weekly recap

### Justification
All additions implement features defined in the approved Airbuds blueprint but not yet documented in the initial openapi.yaml draft.