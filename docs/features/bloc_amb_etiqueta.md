---
title: Bloc amb etiqueta
icon: lucide/panel-left
---

# Bloc amb etiqueta

Targeta amb una columna a l'esquerra per a una etiqueta (_Part 1_, _Pràctica_, _Exercici_...) i el contingut a la dreta. És útil per a índexs d'unitat i per a separar parts d'una mateixa pàgina.

## Etiqueta personalitzada

L'atribut `data-label` defineix el text de la columna esquerra.

/// html | div.label-card[data-label="Teoria"]
### Un títol dins del bloc
Text lliure amb un [enllaç](#), `codi` i qualsevol altre contingut Markdown.
///

/// html | div.label-card[data-label="Pràctica"]
Etiqueta personalitzada amb l'atribut `data-label`.
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card[data-label="Teoria"]
    ### Un títol dins del bloc
    Text lliure amb un [enllaç](#), `codi` i qualsevol altre contingut Markdown.
    ///

    /// html | div.label-card[data-label="Pràctica"]
    Etiqueta personalitzada amb l'atribut `data-label`.
    ///
    ```

## Etiqueta numerada

Sense `data-label`, l'etiqueta és _Part N_, numerada automàticament.

/// html | div.label-card
Primer bloc sense etiqueta: _Part 1_.
///

/// html | div.label-card
Segon bloc sense etiqueta: _Part 2_.
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card
    Primer bloc sense etiqueta: _Part 1_.
    ///

    /// html | div.label-card
    Segon bloc sense etiqueta: _Part 2_.
    ///
    ```

## Bloc ressaltat

La classe `accent` ressalta el bloc amb una barra a l'esquerra.

/// html | div.label-card.accent[data-label="Pràctica"]
Bloc ressaltat amb el color primari.
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card.accent[data-label="Pràctica"]
    Bloc ressaltat amb el color primari.
    ///
    ```

## Colors

Les classes `success`, `info` i `error` canvien el color de l'etiqueta i de la barra. Per defecte es fa servir el color primari.

/// html | div.label-card.accent.success[data-label="Resolt"]
Bloc ressaltat amb el color d'èxit.
///

/// html | div.label-card.info[data-label="Nota"]
Bloc informatiu, sense barra.
///

/// html | div.label-card.error[data-label="Error"]
Bloc amb el color d'error.
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card.accent.success[data-label="Resolt"]
    Bloc ressaltat amb el color d'èxit.
    ///

    /// html | div.label-card.info[data-label="Nota"]
    Bloc informatiu, sense barra.
    ///

    /// html | div.label-card.error[data-label="Error"]
    Bloc amb el color d'error.
    ///
    ```

## Recursos

Un paràgraf que comença amb un enllaç amb icona es mostra com una fila de recurs, i tota la fila és clicable.

/// html | div.label-card[data-label="Recursos"]
[:lucide-file-text: Apunts de la unitat](#)

[:lucide-flask-conical: Exercici: Branques](#)
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card[data-label="Recursos"]
    [:lucide-file-text: Apunts de la unitat](#)

    [:lucide-flask-conical: Exercici: Branques](#)
    ///
    ```

## Graella

La classe `stacked` posa l'etiqueta com a capçalera damunt del contingut. Combinada amb un bloc `grid`, permet mostrar diverses targetes en columnes.

/// html | div.grid
//// html | div.label-card.stacked[data-label="Bloc 1"]
__Introducció__

- Instal·lació.
- Configuració.
////

//// html | div.label-card.stacked[data-label="Bloc 2"]
__Branques__

- Creació de branques.
- Fusió de branques.
////
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.grid
    //// html | div.label-card.stacked[data-label="Bloc 1"]
    __Introducció__

    - Instal·lació.
    - Configuració.
    ////

    //// html | div.label-card.stacked[data-label="Bloc 2"]
    __Branques__

    - Creació de branques.
    - Fusió de branques.
    ////
    ///
    ```

### Capçalera amb títol

La classe `titled` fa que el primer element del bloc (un títol o un enllaç) ocupe el lloc de l'etiqueta, en lloc de `data-label`. Així l'etiqueta pot ser un enllaç. Sola, el títol es mostra a la columna esquerra; amb `stacked`, com a capçalera.

/// html | div.grid
//// html | div.label-card.stacked.titled
:simple-git: [Introducció](#)

- Instal·lació.
- Configuració.
////

//// html | div.label-card.stacked.titled
:lucide-git-branch: [Branques](#)

- Creació de branques.
- Fusió de branques.
////
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.grid
    //// html | div.label-card.stacked.titled
    :simple-git: [Introducció](#)

    - Instal·lació.
    - Configuració.
    ////
    ///
    ```

## Ressaltat en passar el ratolí

La classe `hover` augmenta l'ombra del bloc i mostra una vora suau del mateix color que l'etiqueta
quan el ratolí passa per damunt o quan un enllaç del bloc rep el focus. Combinada amb `titled`,
si el títol és un enllaç, tot el bloc és clicable.

/// html | div.label-card.hover[data-label="Recursos"]
[:lucide-file-text: Apunts de la unitat](#)
///

??? example ":simple-markdown: Markdown"
    ```md
    /// html | div.label-card.hover[data-label="Recursos"]
    [:lucide-file-text: Apunts de la unitat](#)
    ///
    ```

## Opcions

| Opció                      | Descripció                                                   |
| -------------------------- | ------------------------------------------------------------ |
| `data-label`               | Text de l'etiqueta. Si no hi és, es mostra _Part N_ numerat. |
| `stacked`                  | Posa l'etiqueta com a capçalera damunt del contingut.        |
| `titled`                   | El primer element fa d'etiqueta (pot ser un enllaç), en lloc de `data-label`. |
| `accent`                   | Ressalta el bloc amb una barra a l'esquerra.                 |
| `hover`                    | Augmenta l'ombra i mostra una vora suau en passar el ratolí. |
| `success`, `info`, `error` | Canvien el color de l'etiqueta i de la barra.                |
