# MediRendezVous

Application mobile Expo/React Native de gestion de rendez-vous médicaux. Les données sont stockées dans Cloud Firestore et chaque compte ne peut consulter que ses propres enregistrements.

## Démarrage

Prérequis : Node.js 20.19 ou plus récent, npm et un projet Firebase.

```bash
cd React-native
npm install
cp .env.example .env
```

Renseignez les valeurs Firebase dans `.env`, puis démarrez le serveur :

```bash
npm start
```

Scannez le QR code avec Expo Go pour tester les écrans. Les connexions OAuth Google et GitHub nécessitent des identifiants OAuth correctement configurés ; pour Android, testez de préférence un development build ou l’APK EAS.

## Configuration Firebase

1. Dans Firebase Console, créez un projet et une application Web, puis copiez les paramètres dans `.env`.
2. Activez Email/Mot de passe, Google et GitHub dans **Authentication > Sign-in method**.
3. Pour Google, renseignez les identifiants client Web et Android dans `.env` (et iOS si nécessaire), puis ajoutez les empreintes SHA-1 Android demandées par Google Cloud pour l’application de production.
4. Pour GitHub, activez le flux d’appareil dans votre OAuth App GitHub. Ajoutez son Client ID dans `EXPO_PUBLIC_GITHUB_CLIENT_ID`, puis renseignez le Client ID et le secret dans le fournisseur GitHub de Firebase Console. Le secret GitHub ne doit jamais être ajouté à l’application.
5. Créez la base Cloud Firestore en mode production et publiez les règles du fichier `firestore.rules` :

```bash
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules
```

Les cinq collections sont créées au premier enregistrement : `patients`, `medecins`, `specialites`, `cabinets` et `rendezvous`. Chaque document porte un `ownerId` égal à l’UID Firebase du compte.

## Générer l’APK Android

Connectez-vous à Expo et associez le projet EAS une seule fois :

```bash
npx eas-cli login
npx eas-cli init
```

Puis lancez le build de test, défini en distribution interne au format APK :

```bash
npm run build:android:preview
```

EAS fournit un lien de téléchargement de l’APK à la fin du build. Ce build distant nécessite un compte Expo et une configuration EAS valide.

## Diagrammes

Les diagrammes de classes des cinq collections sont dans [`docs/diagrammes.md`](docs/diagrammes.md).

## Données de santé

Cette version est un prototype pédagogique. Avant tout usage réel, vérifiez les obligations applicables aux données de santé (hébergement certifié, consentement, durée de conservation, journalisation et droits d’accès) dans votre pays. N’y stockez pas de données réelles tant que ces exigences ne sont pas satisfaites.
