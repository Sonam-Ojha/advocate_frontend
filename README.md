# LegalWorkspace — web frontend

React 19 + TypeScript + Vite 8 + Tailwind 4. One project serving:

| Area | Path | Layout | Access |
| --- | --- | --- | --- |
| Public website | `/` | `PublicLayout` | everyone |
| Sign-in / registration | `/login`, `/register` | `AuthLayout` | everyone |
| Advocate portal | `/advocate/*` | `AdvocateLayout` | role `advocate` |
| Client portal | `/client/*` | `ClientLayout` | role `client` |
| Super Admin panel | `/admin/*` | `AdminLayout` | role `super_admin` |

Commands: `npm run dev` (http://localhost:5173), `npm test`, `npm run lint`,
`npm run typecheck`, `npm run build`. See the [root README](../README.md).
# advocate_frontend
