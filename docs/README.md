# CivicShield documentation

[Project home](../README.md) · [Public map](https://civicshield-pwa.vercel.app/) · [Release history](CHANGELOG.md)

## Explore the pilot

- [Project overview](PROJECT.md) covers the two cities, five roles, ticket lifecycle and deadlines.
- [Role walkthrough](DEMO.md#role-walkthrough) follows one case from submission to independent proof review. Start with the [preflight checklist](DEMO.md#preflight).
- [Phone acceptance](DEMO.md#physical-phone-acceptance) covers camera capture, location permissions and interrupted connections.

## Develop and test

| Task | Guide |
| --- | --- |
| Start an isolated copy | [Local development](DEVELOPMENT.md) |
| Trace a request from form to database | [Architecture](ARCHITECTURE.md#a-report-request-end-to-end) |
| Change a component | [Design system](ARCHITECTURE.md#design-system) and [interaction timing](ARCHITECTURE.md#interaction-timing) |
| Understand endpoints and errors | [API contracts](API_CONTRACTS.md) |
| Inspect tables, spatial routing and migrations | [Database](DATABASE.md) |
| Reproduce the automated checks | [Testing](TESTING.md) and [CI workflow](../.github/workflows/ci.yml) |

## Operate a deployment

- [Operator guide](V02_BACKEND.md) covers Google sign-in, [authority provisioning](V02_BACKEND.md#first-administrator-and-staff), [coverage and routing](V02_BACKEND.md#coverage-routing-and-quotas) and [media cleanup](V02_BACKEND.md#abandoned-uploads).
- [Security](SECURITY.md) explains access boundaries, evidence handling, public redaction and account removal.
- [Deployment](DEPLOYMENT.md) distinguishes upgrades from new installations and includes [backup and recovery](DEPLOYMENT.md#backup-and-recovery).

Use the [development archive](archive/README.md) for historical context. Its original setup instructions predate the current pilot.
