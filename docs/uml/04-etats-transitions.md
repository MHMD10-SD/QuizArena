# États-transitions : cycle de vie d'une Tentative

```mermaid
stateDiagram-v2
  [*] --> EN_COURS : démarrer [aucune tentative existante]
  EN_COURS --> SOUMISE : soumettre [maintenant <= échéance]
  EN_COURS --> REJETEE : soumettre [maintenant > échéance]
  EN_COURS --> EXPIREE : consulter [maintenant > échéance]
  SOUMISE --> CORRIGEE : corriger
  CORRIGEE --> [*]
  REJETEE --> [*]
  EXPIREE --> [*]
```

- Échéance = `started_at + duree_max + marge_reseau`.
- Toute transition absente du diagramme est interdite (ex. : CORRIGEE vers EN_COURS) et renvoie 409.
- EXPIREE est appliqué à la lecture de la tentative : pas besoin de tâche planifiée.
