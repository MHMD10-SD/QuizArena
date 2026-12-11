# Déploiement et composants

```mermaid
flowchart LR
  subgraph C["«device» Poste client"]
    B["«execution environment» Navigateur<br/>SPA React"]
  end
  subgraph V["«node» Vercel"]
    ST["«artifact» Build Vite (statique)"]
  end
  subgraph R["«node» Render (Web Service gratuit)"]
    RT["«component» Routes"] --> SV["«component» Services"] --> MD["«component» Modèles SQLAlchemy"]
  end
  subgraph N["«node» Neon"]
    DB[("PostgreSQL")]
  end
  OT["«système externe» opentdb.com"]
  B -- "HTTPS (fichiers statiques)" --- ST
  B -- "HTTPS / REST + JWT" --- RT
  MD -- "TLS / PostgreSQL" --- DB
  SV -- "HTTPS (timeout court)" --- OT
```

Mermaid n'a pas de type « déploiement » natif : nœuds et composants sont représentés par des sous-graphes.
