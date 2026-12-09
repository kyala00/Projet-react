# Diagrammes de classes Firestore

Les identifiants de documents Firestore sont les clés primaires. `ownerId`, `createdAt` et `updatedAt` sont des champs communs gérés par l’application.

## Patients

```mermaid
classDiagram
  class Patient {
    +string id
    +string ownerId
    +string prenom
    +string nom
    +string email
    +string telephone
    +date dateNaissance
    +string genre
    +timestamp createdAt
    +timestamp updatedAt
  }
  Patient "1" --> "0..*" RendezVous : reserve
  class RendezVous {
    +string id
    +string patientId
    +string medecinId
    +date date
    +string heure
    +string statut
  }
```

## Médecins

```mermaid
classDiagram
  class Medecin {
    +string id
    +string ownerId
    +string prenom
    +string nom
    +string email
    +string telephone
    +string specialiteId
    +string cabinetId
    +timestamp createdAt
    +timestamp updatedAt
  }
  Medecin "1" --> "0..*" RendezVous : assure
  Medecin "0..*" --> "0..1" Specialite : exerce
  Medecin "0..*" --> "0..1" Cabinet : consulte
  class RendezVous {
    +string id
    +string patientId
    +string medecinId
    +date date
    +string heure
    +string statut
  }
  class Specialite {
    +string id
    +string nom
  }
  class Cabinet {
    +string id
    +string nom
    +string adresse
    +string ville
  }
```

## Spécialités

```mermaid
classDiagram
  class Specialite {
    +string id
    +string ownerId
    +string nom
    +string description
    +timestamp createdAt
    +timestamp updatedAt
  }
  Specialite "1" --> "0..*" Medecin : regroupe
  class Medecin {
    +string id
    +string prenom
    +string nom
    +string specialiteId
  }
```

## Cabinets

```mermaid
classDiagram
  class Cabinet {
    +string id
    +string ownerId
    +string nom
    +string adresse
    +string ville
    +string telephone
    +timestamp createdAt
    +timestamp updatedAt
  }
  Cabinet "1" --> "0..*" Medecin : accueille
  class Medecin {
    +string id
    +string prenom
    +string nom
    +string cabinetId
  }
```

## Rendez-vous

```mermaid
classDiagram
  class RendezVous {
    +string id
    +string ownerId
    +string patientId
    +string medecinId
    +date date
    +string heure
    +string motif
    +string statut
    +timestamp createdAt
    +timestamp updatedAt
  }
  RendezVous "0..*" --> "1" Patient : concerne
  RendezVous "0..*" --> "1" Medecin : est assure par
  class Patient {
    +string id
    +string prenom
    +string nom
  }
  class Medecin {
    +string id
    +string prenom
    +string nom
  }
```
