---
title: Terminal de Git
icon: lucide/square-terminal
---

# Terminal de Git

Extensió de [Pymdown Blocks][blocks] que afig un __simulador de :simple-git: Git__ a la pàgina.
El simulador és una terminal que s'executa en el navegador: l'alumnat escriu ordres de Git i
cada pas de l'exercici es marca automàticament quan el repositori arriba a l'estat que demana
l'enunciat.

La pàgina continua sent estàtica, perquè tot s'executa en el client i el progrés es guarda en
el navegador (`localStorage`). Els missatges de Git es mostren en anglés, com en el Git real,
i la interfície, en valencià.

[blocks]: https://facelessuser.github.io/pymdown-extensions/extensions/blocks/

## Configuració

Cal afegir l'extensió `git_terminal` i excloure el bloc de `inline_blocks`:

```yaml title="properdocs.yml"
markdown_extensions:
  - inline_blocks:
      exclude_blocks: [html, git-terminal]
  - material_joapuiib.extensions.git_terminal
```

El tema carrega en totes les pàgines un carregador xicotet (`javascript/gitsim-loader.js`), que
només descarrega el simulador (uns 400 KB) si la pàgina conté un bloc `/// git-terminal` o una
pregunta `quiz-git`. L'editor Vim és un paquet a part que es descarrega la primera vegada que
s'obri `vi` o `vim`.

El simulador és compatible amb la navegació instantània (`navigation.instant`): en canviar de
pàgina, es desmunta la terminal de la pàgina anterior i es munten les de la pàgina nova.

## Sintaxi

El bloc `/// git-terminal` marca on va el simulador. L'argument és el títol de la terminal i les
opcions indiquen on es comproven els passos:

````markdown
/// git-terminal | Exercici: Branques
    id: branques
    repo: ~/bloc2_exercici
///

1. Crea un repositori de Git anomenat `bloc2_exercici`. <i data-check="repo()"></i>
2. Crea una branca `develop`. <i data-check="branch('develop')"></i>
````

- __`id`__: (opcional) identificador del progrés que es guarda en el navegador. Per defecte, la
    ruta de la pàgina (mode `page`) o la ruta i la posició del bloc (mode `inline`).
- __`repo`__: directori on es comproven els passos (`~/nom`). Sense `repo`, la terminal
    funciona però no comprova cap pas.
- __`repos`__: (opcional) altres repositoris que fan servir les comprovacions, amb el format
    `nom=ruta;nom=ruta`. Les funcions de cada repositori porten el nom davant:
    `clone.onBranch('main')`.
- __`files`__: (opcional) fitxers que es copien a la carpeta personal en obrir el simulador,
    amb el format `~/destí=url;~/destí=url`. La URL és relativa a la pàgina.
- __`mode`__: (opcional) on es mostra la terminal.

    ??? info "Valors de `mode`"

        | Valor    | Significat                                                                                   |
        |----------|----------------------------------------------------------------------------------------------|
        | `page`   | Per defecte. Una targeta obri un __panell fix__ a la dreta que comprova tots els passos de la pàgina. |
        | `inline` | La terminal va __dins del bloc__, amb un sistema de fitxers propi, i només comprova els passos del bloc. |

- __`hide_checks`__: (opcional) `true` comprova els passos però no en mostra el resultat: no
    hi ha marques en l'enunciat ni barra de progrés. S'utilitza en els exàmens.

!!! important "Els passos van marcats amb HTML perquè `attr_list` no pot afegir atributs als elements d'una llista."

### Mode de pàgina

En el mode `page`, el bloc mostra una targeta amb el progrés i el botó __Obri la terminal__. La
terminal s'obri en un panell lateral fix a la dreta de la finestra, que es pot moure a la part
inferior, amagar o redimensionar. En pantalles estretes, el panell sempre es mostra a la part
inferior. Els passos poden estar en qualsevol lloc de la pàgina, fora del bloc.

El contingut del bloc és el text de la targeta, en un color més suau; la negreta es manté en
el color del text i fa de títol. Sense contingut, la targeta només mostra el progrés i el botó.

````markdown
/// git-terminal | Exercici: Branques
    id: branques
    repo: ~/bloc2_exercici

__Practica aquest exercici en el simulador de Git__

Escriu les ordres en la terminal del navegador. Cada pas es marca automàticament quan el
repositori arriba a l'estat que demana l'enunciat.
///
````

Totes les pàgines del lloc comparteixen el mateix sistema de fitxers. Per això, cada exercici
treballa en un directori diferent (`repo`).

### Mode en línia

El mode `inline` serveix per resoldre un exercici concret dins de la pàgina, per exemple en una
solució desplegable. El contingut del bloc és l'enunciat i la terminal es mostra just baix:

````markdown
/// git-terminal | Exercici 3
    mode: inline
    repo: ~/exercici3

1. Crea el repositori `exercici3`. <i data-check="repo()"></i>
2. Crea un _commit_ amb el fitxer `README.md`. <i data-check="inTree('HEAD', 'README.md')"></i>
///
````

??? example "Exemple: Terminal en línia"
    Aquesta terminal comprova els dos passos de l'enunciat anterior.

    /// git-terminal | Exercici 3
        mode: inline
        repo: ~/exercici3

    1. Crea el repositori `exercici3`. <i data-check="repo()"></i>
    2. Crea un _commit_ amb el fitxer `README.md`. <i data-check="inTree('HEAD', 'README.md')"></i>
    ///

Cada bloc en línia té el seu propi sistema de fitxers, historial i progrés, de manera que una
pàgina pot tindre diverses terminals sense que es barregen. A més, els passos de la pàgina
fora del bloc no es comproven en el mode en línia.

## Passos i comprovacions

Cada pas és un element de llista amb un marcador `<i data-check="...">` al final. L'atribut
conté una expressió de JavaScript que s'avalua contra l'estat del repositori després de cada
ordre. Les comprovacions miren l'__estat__ i no les ordres, així que qualsevol camí correcte
compleix el pas (`switch -c` o `checkout -b`, `add .` o `add fitxer`...).

Els passos són __seqüencials i persistents__: només s'avalua el primer pas pendent (i els
següents, si també es compleixen), i un pas completat queda marcat encara que l'estat canvie
després. En completar un pas, es guarda un punt de control: un clic en la icona del pas torna
el repositori a l'estat d'aquell moment.

El marcador accepta aquests atributs:

- __`data-check`__: expressió que ha de ser certa per completar el pas.
- __`data-key`__: (opcional) identificador del pas, perquè el progrés guardat no canvie si
    s'afigen passos abans d'aquest. Per defecte, la posició del pas.
- __`data-error`__: (opcional) expressió que detecta un error en el pas actual. Si és certa, el
    pas es marca amb una :lucide-circle-x: i no es completa fins que es corregeix.
- __`data-error-msg`__: (opcional) missatge que es mostra davall del pas i en la terminal quan
    es detecta l'error.

```html
<i data-check="merges('develop') === 0 && commits('develop') >= 5"
   data-error="merges('develop') > 0"
   data-error-msg="La branca develop té un commit de fusió: integra les branques amb git merge --squash."></i>
```

### Funcions de comprovació

Les rutes de fitxer són relatives al repositori i les referències accepten noms de branca,
etiquetes, `HEAD` i hash.

| Funció                                   | Retorna                                                            |
|------------------------------------------|--------------------------------------------------------------------|
| `exists()`, `repo()`                     | El directori existeix / és un repositori de Git                    |
| `dir(p)`, `file(p)`                      | Hi ha un directori / fitxer en el directori de treball             |
| `content(p)`, `contains(p, text)`        | Contingut del fitxer / el fitxer conté `text`                      |
| `lines(p)`, `files(patró)`               | Línies no buides / fitxers que coincideixen amb `*` i `?`          |
| `clean()`                                | No hi ha canvis, fitxers nous ni conflictes                        |
| `staged(p)`, `modified(p)`, `untracked(p)` | El fitxer està preparat / modificat / sense seguiment (sense `p`, qualsevol) |
| `tracked(p)`, `ignored(p)`, `dirty(p)`   | En l'índex / ignorat / amb canvis sense confirmar                  |
| `conflict(p)`, `merging()`, `rebasing()` | Hi ha conflictes / una fusió o un _rebase_ a mitges                |
| `config(clau)`                           | Valor de la configuració del repositori                            |
| `remoteUrl(nom)`, `remoteIs(nom, 'usuari/repo')` | URL del remot / el remot apunta a un repositori de GitHub  |
| `upstream(branca)`, `remoteBranch(nom)`  | Branca remota associada (`origin/main`) / existeix la branca remota |
| `head()`, `onBranch(nom)`, `detached()`  | Branca actual / s'està en la branca / `HEAD` separat               |
| `branch(nom)`, `branches()`              | Existeix la branca / llista de branques locals                     |
| `tag(nom)`, `tagMessage(nom)`            | Existeix l'etiqueta / missatge de l'etiqueta anotada               |
| `oid(ref)`, `same(a, b)`                 | Hash de la referència / totes dues apunten al mateix _commit_      |
| `commits(ref)`, `ahead(a, b)`            | _Commits_ de la història / _commits_ de `a` que no són en `b`      |
| `includes(a, b)`                         | `b` és avantpassat de `a`                                          |
| `isMerge(ref)`, `parents(ref)`, `merges(ref)` | És una fusió / nombre de pares / fusions en la història       |
| `message(ref)`, `linear(ref, base)`      | Missatge del _commit_ / cap fusió entre `base` i `ref`             |
| `inTree(ref, p)`, `changes(ref, p)`      | El fitxer és en el _commit_ / el _commit_ el modifica              |
| `changedSince(ref, base, p)`             | Algun _commit_ de `ref` que no és en `base` modifica el fitxer     |
| `commitWith(...paths)`                   | Algun _commit_ modifica exactament aquests fitxers                 |

## Funcionalitats de la terminal

La terminal inclou una _shell_ mínima i una implementació de Git sobre
[:octicons-link-external-16: isomorphic-git](https://isomorphic-git.org/) – isomorphic-git:

- __Ordres de Git__: `init`, `config`, `status`, `add`, `rm`, `mv`, `commit`, `restore`,
    `reset`, `diff`, `log` (amb `--graph`), `show`, `branch`, `switch`, `checkout`, `merge`
    (amb conflictes), `rebase`, `tag`, `cherry-pick`, `revert`, `remote`, `fetch`, `push`, `pull` i `clone`,
    amb remots simulats de GitHub.
- __Graf__: el botó __Graf__ mostra els _commits_ i les branques del repositori al costat
    de la terminal, que sempre es veu.
- __Autocompletat__: la tecla ++tab++ completa ordres, branques, fitxers, les opcions llargues de
    les ordres de Git (`--squash`) i les claus de `git config` (`user.name`).
- __Editors__: `nano` i `code` obrin un editor senzill, i `vi` o `vim`, un editor Vim.
- __Paginador__: les eixides llargues (`log`, `diff`) s'obrin en un paginador com `less`.
- __Descàrrega__: el botó de descàrrega genera un `.tgz` amb el repositori i un fitxer
    `<repo>-historial.txt` amb les ordres executades i els passos completats.

!!! warning "L'alumnat pot modificar el progrés i l'historial guardats en el navegador: no són una prova fiable de la feina feta."

## Ús en un examen

Dins d'un bloc [`/// exam`](exam.md), la pregunta `quiz-git` mostra una terminal en línia.
Vegeu [Pregunta de Git](exam.md#pregunta-de-git).

## Desenvolupament

El codi font del simulador està en la carpeta `simulador/` del repositori del tema i no es
publica amb el paquet. Després de canviar-lo, cal tornar a generar el paquet:

```bash
cd simulador
npm install
npm test          # escenaris d'ordres amb Node
npm run build     # genera material_joapuiib/templates/javascript/gitsim.js
```
