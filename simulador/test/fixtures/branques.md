# Exercici de prova: branques

Passos per a `test/checks.mjs` i `test/checkpoints.mjs` amb l'escenari `test/branques.sh`.

/// git-terminal | Branques
    id: branques
    repo: ~/bloc2_exercici

1. Crea el repositori.

    ///> check | repo()

2. Fes el primer _commit_ amb `llibres.txt`.

    ///> check | tracked('llibres.txt') && commits() >= 1

    ///# error | file('musica.txt') # Encara no has de crear `musica.txt`.

3. Crea la branca `musica` amb `musica.txt`.

    ///> check | inTree('musica', 'musica.txt')

4. Fusiona `musica` en `main`.

    ///> check | inTree('main', 'musica.txt')

5. Crea les branques `mes-llibres` i `mes-musica`.

    ///> check | branch('mes-llibres') && branch('mes-musica')

6. Fusiona les branques divergents.

    ///> check | isMerge('main') && message('main') === 'Fusió de branques divergents'

7. Provoca un conflicte en `llibres.txt`.

    ///> check | conflict('llibres.txt')

8. Resol el conflicte.

    ///> check | !merging() && isMerge('main') && contains('llibres.txt', 'El nom del vent')

    /// error | contains('llibres.txt', '<<<<<<<') && !conflict()
    Has marcat el fitxer com a resolt, però encara té marques de conflicte.
    ///

9. Crea les branques `series` i `pelicules`.

    ///> check | branch('series') && branch('pelicules')

10. Elimina-les.

    ///> check | !branch('series') && !branch('pelicules')

11. Reorganitza `series` sobre `main`.

    ///> check | inTree('series', 'pelicules.txt') && inTree('series', 'series.txt')

12. Fusiona `series` en `main`.

    ///> check | inTree('main', 'series.txt')

13. Provoca un conflicte durant la reorganització.

    ///> check | rebasing() && conflict('series.txt')

14. Acaba la reorganització i fusiona `series-drama`.

    ///> check | !rebasing() && includes('main', 'series-drama') && contains('series.txt', 'The Wire')

///
