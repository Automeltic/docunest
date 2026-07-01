# Docunest - Zero-Effort API Documentation

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.0.0-blue.svg" alt="Version">
  <img src="https://img.shields.io/badge/Node-20+-green.svg" alt="Node">
  <img src="https://img.shields.io/badge/License-MIT-orange.svg" alt="License">
</p>

**Docunest** is a modern CLI tool and documentation portal that automatically extracts API definitions from code comments and annotations, compiles them into OpenAPI/Swagger specs, and publishes them to a live, collaborative documentation portal.

## Features

### CLI Tool
- **Smart Scanning**: Automatically scans source files for JSDoc and TypeScript decorator annotations
- **OpenAPI Generation**: Compiles annotations into valid OpenAPI 3.0.x specifications
- **Multiple Formats**: Output specs as JSON or YAML
- **Watch Mode**: Auto-regenerate specs on file changes during development
- **Easy Publishing**: One-command upload to Docunest portal

### Documentation Portal
- **Swagger UI**: Interactive API documentation viewer
- **Real-time Collaboration**: Multiple team members can edit specs simultaneously
- **Version Management**: Immutable version history with easy rollback
- **Inline Comments**: Review and discuss API endpoints with your team
- **Diff View**: Compare versions side-by-side

### CI/CD Integration
- **GitHub Actions**: Official `@docunest/action` for automated builds
- **Auto-Sync**: Every push triggers documentation rebuilds
- **Webhook Support**: Custom webhooks for notifications

## Quick Start

### Installation

```bash
# Install CLI globally
npm install -g @docunest/cli

# Or use with npx
npx docunest scan ./src
```

### CLI Usage

```bash
# Scan source files and generate OpenAPI spec
docunest scan ./src --output openapi.json

# Publish spec to Docunest portal
docunest publish openapi.json --project my-api --version 1.0.0

# Watch for changes and auto-publish
docunest watch ./src --project my-api --token YOUR_TOKEN

# Display version info
docunest version
```

### GitHub Actions

```yaml
# .github/workflows/docs.yml
name: API Documentation

on:
  push:
    branches: [main]

jobs:
  deploy-docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Publish API Documentation
        uses: ./.github/actions/docunest-action
        with:
          api-url: https://api.docunest.io
          token: ${{ secrets.DOCUNEST_TOKEN }}
          project-slug: my-api
          version: ${{ github.sha }}
          commit-sha: ${{ github.sha }}
```

## Annotation Syntax

### JSDoc Style

```typescript
/**
 * @get /users
 * @summary List all users
 * @description Returns a paginated list of all registered users
 * @tag Users
 * @operationId listUsers
 * @response 200 List of users
 * @response 401 Unauthorized
 */
async function getUsers(req, res) {
  // ...
}
```

### TypeScript Decorators

```typescript
@Controller('/users')
class UsersController {
  @Get('/')
  @Summary('List all users')
  @Tags('Users')
  async listUsers(req, res) {
    // ...
  }

  @Post('/')
  @Summary('Create a new user')
  @Response(201, 'User created')
  @Body()
  async createUser(req, res) {
    // ...
  }
}
```

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Developer     │────▶│   GitHub Repo   │────▶│  GitHub Actions │
│   writes code   │     │   pushes code   │     │  runs CLI       │
└─────────────────┘     └─────────────────┘     └────────┬────────┘
                                                         │
                                                         ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │◀────│   Backend API   │◀────│  CLI Scanner    │
│   Portal        │     │   (Express)     │     │  & Compiler     │
│   (React)       │────▶│   (WebSocket)   │     │  (Node.js)      │
└─────────────────┘     └─────────────────┘     └─────────────────┘
         │                      │
         │                      ▼
         │              ┌─────────────────┐
         │              │   PostgreSQL    │
         │              │   Database      │
         │              └─────────────────┘
         ▼
┌─────────────────┐
│   Swagger UI    │
│   Viewer        │
└─────────────────┘
```

## Project Structure

```
docunest/
├── packages/
│   ├── cli/              # CLI tool
│   │   ├── src/
│   │   │   ├── commands/  # CLI commands (scan, publish, watch)
│   │   │   ├── parser/    # JSDoc & decorator parsers
│   │   │   └── compiler/  # OpenAPI spec compiler
│   │   └── package.json
│   │
│   ├── api/              # Backend API server
│   │   ├── src/
│   │   │   ├── routes/    # Express routes
│   │   │   ├── middleware/# Auth, rate limiting
│   │   │   ├── websocket/  # Socket.io handlers
│   │   │   └── prisma/    # Database schema
│   │   └── package.json
│   │
│   └── frontend/         # React frontend
│       ├── src/
│       │   ├── pages/     # Route pages
│       │   ├── components/# React components
│       │   ├── stores/    # Zustand state
│       │   └── lib/       # Utilities
│       └── package.json
│
├── .github/
│   ├── workflows/         # CI/CD pipelines
│   └── actions/          # GitHub Actions
│
├── docker-compose.yml    # Local development
├── .env.example          # Environment template
└── package.json         # Workspace root
```

## Configuration

### Environment Variables

```bash
# .env
DATABASE_URL=postgresql://user:pass@localhost:5432/docunest
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret-key-min-32-chars
GITHUB_CLIENT_ID=your-github-app-client-id
GITHUB_CLIENT_SECRET=your-github-app-client-secret
FRONTEND_URL=http://localhost:5173
API_URL=http://localhost:3001
```

### CLI Options

| Option | Description | Default |
|--------|-------------|---------|
| `--output, -o` | Output file path | `openapi.json` |
| `--format, -f` | Output format (json/yaml) | `json` |
| `--type, -t` | File types to scan | `ts,js` |
| `--include` | Additional glob patterns | - |
| `--exclude` | Patterns to exclude | - |

## API Reference

### REST Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/v1/projects` | List all projects |
| `POST` | `/api/v1/projects` | Create a project |
| `GET` | `/api/v1/projects/:slug` | Get project details |
| `PUT` | `/api/v1/projects/:slug` | Update project |
| `DELETE` | `/api/v1/projects/:slug` | Delete project |
| `GET` | `/api/v1/projects/:slug/versions` | List versions |
| `POST` | `/api/v1/projects/:slug/versions` | Publish new version |
| `GET` | `/api/v1/projects/:slug/versions/:version` | Get version details |
| `GET` | `/api/v1/projects/:slug/versions/:version/diff` | Compare versions |
| `GET` | `/api/v1/projects/:slug/versions/:version/comments` | List comments |
| `POST` | `/api/v1/projects/:slug/versions/:version/comments` | Add comment |
| `POST` | `/api/v1/auth/login` | Login |
| `POST` | `/api/v1/auth/logout` | Logout |
| `GET` | `/api/v1/auth/me` | Get current user |

### WebSocket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `doc:join` | Client → Server | Join document room |
| `doc:leave` | Client → Server | Leave document room |
| `doc:update` | Bidirectional | Send/receive edits |
| `doc:presence` | Server → Client | Collaborator cursors |
| `comment:new` | Server → Client | New comment notification |
| `version:published` | Server → Client | Version published event |

## Development

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+ (optional, for caching)

### Local Setup

```bash
# Clone the repository
git clone https://github.com/your-org/docunest.git
cd docunest

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# Edit .env with your configuration

# Start databases
docker-compose up postgres redis

# Generate Prisma client
npm run db:generate --workspace=@docunest/api

# Run migrations
npm run db:push --workspace=@docunest/api

# Start development servers
npm run dev
```

### Testing

```bash
# Run all tests
npm test

# Run CLI tests
npm test --workspace=@docunest/cli

# Run API tests
npm test --workspace=@docunest/api
```

## Deployment

### Docker Compose (Development)

```bash
docker-compose up -d
```

### Production

```bash
# Build images
docker-compose -f docker-compose.yml build

# Deploy
docker-compose -f docker-compose.yml up -d
```

### Cloud Platforms

- **Frontend**: Vercel, Netlify
- **Backend**: AWS ECS, Google Cloud Run
- **Database**: Cloud SQL (PostgreSQL), Amazon RDS
- **Cache**: Redis Cloud, ElastiCache

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT License - see [LICENSE](LICENSE) for details.

## Support

- Documentation: https://docs.docunest.io
- Issues: https://github.com/your-org/docunest/issues
- Email: support@docunest.io
