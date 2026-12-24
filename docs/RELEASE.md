# Publier Hotfix pour Android

Le [QR code permanent](hotfix-android.png) ouvre [Hotfix](https://predira.github.io/hotfix-releases/) dans Chrome. L’installation est une application web. L’icône du robot reste la même d’une version à l’autre. Les données de jeu restent sur l’appareil.

## Deux dépôts

- [Predira/hotfix](https://github.com/Predira/hotfix/tree/hotfix-v2) contient les sources de la V2, les médias, les tests et les outils. Les branches historiques `main` et `lob7-static` conservent l’édition de 2026 publiée sur LOB7.
- [Predira/hotfix-releases](https://github.com/Predira/hotfix-releases) diffuse les fichiers du jeu depuis la racine de `main` sur GitHub Pages. Chaque envoi sur cette branche déclenche la publication du site. Une modification dans la branche de développement seule n’affecte pas les tablettes.

## Préparer une version

Utiliser Node 24, Git et le compte GitHub personnel autorisé. Vérifier le compte actif pour GitHub et l’auteur Git avant tout envoi. La commande `gh api user --jq .login` affiche l’utilisateur authentifié. Si plusieurs comptes sont disponibles, sélectionner le bon pour le processus de publication et pour le gestionnaire d’identifiants Git. Aucun jeton n’est à inscrire dans les dépôts.

1. Mettre à jour `VERSION` dans `scripts/build-release.mjs`, compléter les tests et les notes de version. Exécuter `node tests/run.mjs`. Valider et pousser le commit source. Vérifier la révision sur GitHub et le résultat des tests.
2. Préparer un clone indépendant de `Predira/hotfix-releases`. Le chemin local utilisé ci-dessous est ignoré dans le dépôt source. La première fois, le créer avec `git clone https://github.com/Predira/hotfix-releases.git .qa/hotfix-releases`. Les fois suivantes, vérifier qu’il est propre, puis faire `git -C .qa/hotfix-releases pull --ff-only origin main`.
3. Depuis la racine des sources, exporter le commit validé. Un essai avec modifications locales indique `source: null` dans `release.json` et ne doit pas être publié.

```sh
node scripts/build-release.mjs .qa/hotfix-releases
git -C .qa/hotfix-releases status --short
git -C .qa/hotfix-releases diff --stat
```

Le script ne copie que les modules utilisés, les fichiers de présentation, le manifeste d’installation, les icônes, les ressources déclarées, les licences et le QR. S’il trouve un ancien fichier sans correspondance, vérifier sa provenance et son retrait avant de relancer. Le code de la version inclut le contenu des ressources, du HTML et du service worker. Un changement de version renouvelle ce code même si les niveaux sont identiques.

## Vérifier et livrer

Examiner les changements, puis créer un commit dans le dépôt de diffusion. Exemple pour la version 2.0.0, à adapter à la version à publier.

```sh
git -C .qa/hotfix-releases add -A
git -C .qa/hotfix-releases commit -m "Release Hotfix 2.0.0"
node scripts/check-release.mjs .qa/hotfix-releases
git -C .qa/hotfix-releases push origin main
```

Quand GitHub Pages a déployé le commit, vérifier le jeu public, le manifeste et les empreintes des fichiers. La vérification en ligne compare également les types et tailles des médias audio. Le service worker contrôle les octets de chaque ressource hors ligne, audio compris.

```sh
node scripts/check-release.mjs .qa/hotfix-releases --online
git -C .qa/hotfix-releases archive --format=zip --output=../Hotfix-2.0.0.zip HEAD
```

Créer ensuite une GitHub Release sur **le commit de diffusion vérifié**, avec le tag `v2.0.0`, les changements, le lien du jeu, le QR code et le ZIP. L’archive sert à conserver cette édition. La tablette utilise toujours l’adresse Pages.

## Vérifier sur tablette

1. Scanner le QR une fois. Dans Chrome, toucher **Installer** ou utiliser le menu ⋮ et l’option d’installation sur l’écran d’accueil.
2. Attendre **Prêt hors ligne**. Ouvrir une mission, préparer un patch, fermer et rouvrir le jeu en mode avion. Vérifier la reprise et jouer le cycle.
3. Lors de la prochaine publication, rouvrir le jeu en ligne ou le remettre au premier plan. La vérification se répète aussi toutes les cinq minutes si l’application est visible. Une mission ou une course déjà ouverte se poursuit. Le retour à l’accueil active la nouvelle version sans réinstallation.
4. Si une ressource manque ou ne correspond pas au manifeste, l’installation du nouveau cache échoue et la version qui fonctionne reste disponible. Réparer la publication et vérifier de nouveau au retour du réseau. Pour revenir à un comportement précédent, republier les sources corrigées avec un numéro de version supérieur.

Les profils, navigateurs et domaines ont leur propre stockage. La fonction **Exporter la sauvegarde** permet un transfert manuel. La suppression des données du site peut effacer la progression et les ressources hors ligne. Les courses en temps réel ne sont pas reprises.
