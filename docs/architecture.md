# Request lifecycle

```mermaid
flowchart LR
 Browser[React and TanStack Query] -->|same origin| API[Express]
 API --> Guard[Session and role checks]
 Guard --> Service[Domain operations]
 Service --> Prisma --> PostgreSQL
 Service --> S3
```

The UI never supplies an authenticated actor ID. Express resolves an opaque session to a user and checks access before performing each operation. The client invalidates cached views after writes. See [schema](../prisma/schema.prisma) for keys and [decisions](decisions.md) for consistency boundaries.
