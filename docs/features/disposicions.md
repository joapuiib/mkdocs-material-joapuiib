---
title: Disposicions
icon: lucide/table
---

# Disposicions

> Referència: [:lucide-external-link: Grids &mdash; MaterialX](https://jaywhj.github.io/mkdocs-materialx/reference/grids.html)

## Columnes

La disposició en columnes la proporciona la classe `.columns`.

??? info
    Internament és un contenidor flexbox amb les propietats següents:
    ```css
    .columns {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-around;
        align-items: center;
    }
    ```

```md
/// html | div.columns
| Columna 1 | Columna 2 |
|-----------|-----------|
| Contingut | Contingut |
| Contingut | Contingut |
| Contingut | Contingut |

![Placeholder](https://via.placeholder.com/150)
///
```
/// html | div.result
//// html | div.columns
| Columna 1 | Columna 2 |
|-----------|-----------|
| Contingut | Contingut |
| Contingut | Contingut |
| Contingut | Contingut |

![Placeholder](https://via.placeholder.com/150)
////
///

## Graelles

Un bloc `div.grid` distribueix els elements en columnes automàtiques, que s'adapten a l'amplada disponible. Per a fixar el nombre de columnes, s'afig la classe `grid-N`, on __N__ pot anar de 2 a 6. Les classes s'apliquen a qualsevol `div.grid`, no només a les `grid cards`, de manera que també serveixen per a targetes de [bloc amb etiqueta](bloc_amb_etiqueta.md#graella).

/// html | div.grid.grid-2
//// html | div.label-card.stacked[data-label="Columna 1"]
Primera columna de `grid-2`.
////

//// html | div.label-card.stacked[data-label="Columna 2"]
Segona columna de `grid-2`.
////
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.grid.grid-2
    //// html | div.label-card.stacked[data-label="Columna 1"]
    Primera columna de `grid-2`.
    ////

    //// html | div.label-card.stacked[data-label="Columna 2"]
    Segona columna de `grid-2`.
    ////
    ///
    ```

Amb `grid-4`, la mateixa estructura mostra quatre columnes en escriptori.

/// html | div.grid.grid-4
//// html | div.label-card.stacked[data-label="1"]
Primera.
////

//// html | div.label-card.stacked[data-label="2"]
Segona.
////

//// html | div.label-card.stacked[data-label="3"]
Tercera.
////

//// html | div.label-card.stacked[data-label="4"]
Quarta.
////
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.grid.grid-4
    //// html | div.label-card.stacked[data-label="1"]
    Primera.
    ////

    //// html | div.label-card.stacked[data-label="2"]
    Segona.
    ////
    ///
    ```

Les graelles de cartes de Material (`grid cards`) accepten les mateixes classes:

```md
<div class="grid cards grid-3" markdown>

- :lucide-git-branch: __Branques__
- :lucide-git-merge: __Fusions__
- :lucide-git-pull-request: __Pull requests__

</div>
```

### Opcions

Cada classe fixa el nombre de columnes en escriptori i el redueix en pantalles menudes.

| Classe   | Escriptori  | Tauleta (≤ 1100 px) | Mòbil (≤ 600 px) |
|----------|-------------|---------------------|------------------|
| `grid-2` | 2 columnes  | 2 columnes          | 1 columna        |
| `grid-3` | 3 columnes  | 2 columnes          | 1 columna        |
| `grid-4` | 4 columnes  | 2 columnes          | 1 columna        |
| `grid-5` | 5 columnes  | 2 columnes          | 1 columna        |
| `grid-6` | 6 columnes  | 2 columnes          | 1 columna        |
