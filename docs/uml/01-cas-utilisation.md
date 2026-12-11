# Diagramme de cas d'utilisation

```mermaid
flowchart LR
  E["«acteur»<br/>Enseignant"]
  S["«acteur»<br/>Étudiant"]
  O["«système externe»<br/>Open Trivia DB"]
  subgraph QA["QuizArena (MVP)"]
    UC0(["S'authentifier"])
    UC1(["Créer un quiz et ses questions"])
    UC2(["Configurer barème et tirage"])
    UC3(["Importer des questions CSV/JSON"])
    UC4(["Importer depuis Open Trivia DB"])
    UC5(["Consulter le rapport d'importation"])
    UC6(["Passer un quiz chronométré"])
    UC7(["Corriger automatiquement"])
    UC8(["Consulter son résultat"])
    UC9(["Consulter le classement"])
  end
  E --- UC1
  E --- UC2
  E --- UC3
  E --- UC4
  E --- UC9
  S --- UC6
  S --- UC8
  S --- UC9
  UC4 --- O
  UC3 -. "«include»" .-> UC5
  UC4 -. "«include»" .-> UC5
  UC6 -. "«include»" .-> UC7
  UC1 -. "«include»" .-> UC0
  UC6 -. "«include»" .-> UC0
```

Mermaid n'a pas de type « use case » natif : il est représenté par un `flowchart` (ovales = cas d'utilisation).
