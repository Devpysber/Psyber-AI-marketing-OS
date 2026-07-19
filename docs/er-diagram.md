# ER Diagram — Psyber AI Marketing OS

```mermaid
erDiagram
    Organization ||--o{ User : has
    Organization ||--o{ Role : defines
    Organization ||--o{ Brand : owns
    Organization ||--o{ Subscription : holds
    Organization ||--o{ AuditLog : emits
    Organization ||--o{ Notification : receives
    Organization ||--o{ CrmPipeline : owns
    Organization ||--o{ ApiKey : issues

    User ||--o{ UserRole : assigned
    Role ||--o{ UserRole : assigned
    Role ||--o{ RolePermission : grants
    Permission ||--o{ RolePermission : in

    Brand ||--o{ BrandAsset : has
    Brand ||--|| BrandVoice : has
    Brand ||--o{ Competitor : tracks
    Brand ||--o{ SocialAccount : connects
    Brand ||--o{ ContentCalendar : owns
    Brand ||--o{ LandingPage : publishes
    Brand ||--o{ Form : owns
    Brand ||--o{ Image : has
    Brand ||--o{ Video : has
    Brand ||--o{ AiGeneration : produces

    ContentCalendar ||--o{ ContentPost : schedules
    ContentPost }o--|| SocialAccount : posts_to
    ContentPost ||--o{ Image : uses
    ContentPost ||--o{ Video : uses
    ContentPost ||--o{ AiGeneration : derived_from

    LandingPage ||--o{ Form : embeds
    Form ||--o{ Lead : captures
    Lead }o--o{ CrmPipeline : moves_through
    CrmPipeline ||--o{ PipelineStage : has
    PipelineStage ||--o{ Lead : holds

    Organization ||--o{ AnalyticsEvent : tracks
    Brand ||--o{ AnalyticsEvent : scopes

    Subscription ||--o{ Payment : billed
    Subscription }o--|| Plan : on
```

Every tenant-scoped model carries `organizationId`. Composite indexes lead with `organizationId` for partition-friendly access.
