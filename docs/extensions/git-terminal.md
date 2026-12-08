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
/// git-terminal | Exercici 2
    id: exercici2
    repo: ~/exercici2
///

1. Crea el repositori `exercici2`.

    ///> check | repo()

2. Configura el teu nom i correu amb `git config --global` i crea un _commit_ amb el fitxer
    `README.md`.

    ///> check | inTree('HEAD', 'README.md')

3. Crea una branca `develop`.

    ///> check | branch('develop')
````

- __`id`__: (opcional) identificador del progrés que es guarda en el navegador. Per defecte, la
    ruta de la pàgina (mode `page`) o la ruta i la posició del bloc (mode `inline`).
- __`fs`__: (opcional) identificador del sistema de fitxers, de l'historial d'ordres i del
    directori actual. Per defecte, el valor d'`id`. Vegeu [Sistema de fitxers](#sistema-de-fitxers).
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
        | `inline` | La terminal va __dins del bloc__ i només comprova els passos del bloc.                       |

- __`hide_checks`__: (opcional) `true` comprova els passos però no en mostra el resultat: no
    hi ha marques en l'enunciat ni barra de progrés. S'utilitza en els exàmens.

### Mode de pàgina

En el mode `page`, el bloc mostra una targeta amb el progrés i el botó __Obri la terminal__. La
terminal s'obri en un panell lateral fix a la dreta de la finestra, que es pot moure a la part
inferior, amagar o redimensionar. En pantalles estretes, el panell sempre es mostra a la part
inferior. Els passos poden estar en qualsevol lloc de la pàgina, fora del bloc.

El contingut del bloc és el text de la targeta, en un color més suau; la negreta es manté en
el color del text i fa de títol. Sense contingut, la targeta només mostra el progrés i el botó.

````markdown
/// git-terminal | Exercici 2
    id: exercici2
    repo: ~/exercici2

__Practica aquest exercici en el simulador de Git__

Escriu les ordres en la terminal del navegador. Cada pas es marca automàticament quan el
repositori arriba a l'estat que demana l'enunciat.
///
````

??? example "Exemple: Terminal de pàgina"
    La targeta obri la terminal en el panell lateral, que comprova els passos següents.

    /// git-terminal | Exercici 2
        id: exercici2
        repo: ~/exercici2

    __Practica aquest exercici en el simulador de Git__

    Escriu les ordres en la terminal del navegador. Cada pas es marca automàticament quan el
    repositori arriba a l'estat que demana l'enunciat.
    ///

    1. Crea el repositori `exercici2`.

        ///> check | repo()

    2. Configura el teu nom i correu amb `git config --global` i crea un _commit_ amb el fitxer
        `README.md`.

        ///> check | inTree('HEAD', 'README.md')

    3. Crea una branca `develop`.

        ///> check | branch('develop')

### Mode en línia

El mode `inline` serveix per resoldre un exercici concret dins de la pàgina, per exemple en una
solució desplegable. El contingut del bloc és l'enunciat i la terminal es mostra just baix:

````markdown
/// git-terminal | Exercici 3
    mode: inline
    repo: ~/exercici3

1. Crea el repositori `exercici3`.

    ///> check | repo()

2. Crea un _commit_ amb el fitxer `README.md`.

    ///> check | inTree('HEAD', 'README.md')
///
````

??? example "Exemple: Terminal en línia"
    Aquesta terminal comprova els dos passos de l'enunciat anterior.

    /// git-terminal | Exercici 3
        mode: inline
        repo: ~/exercici3

    1. Crea el repositori `exercici3`.

        ///> check | repo()

    2. Crea un _commit_ amb el fitxer `README.md`.

        ///> check | inTree('HEAD', 'README.md')
    ///

Cada bloc en línia té el seu propi progrés i, per defecte, el seu propi sistema de fitxers, de
manera que una pàgina pot tindre diverses terminals sense que es barregen. A més, els passos de
la pàgina fora del bloc no es comproven en el mode en línia.

### Sistema de fitxers

Cada exercici té el seu __sistema de fitxers__, amb l'historial d'ordres i el directori actual,
que es guarda en el navegador. Així, els exercicis no es barregen encara que treballen en el
mateix directori, i reiniciar-ne un no afecta els altres.

Quan un exercici continua el repositori d'un altre, tots dos indiquen el mateix valor de `fs`.
El progrés continua sent el de cada exercici, perquè depén d'`id`:

````markdown
/// git-terminal | Exercici 4: Remots
    id: remots
    fs: bloc3
    repo: ~/bloc3_exercici
///
````

La configuració global de Git (`~/.gitconfig`) és la mateixa en totes les terminals del lloc:
el que es configura amb `git config --global` (`user.name`, `user.email`, àlies...) es manté en
la resta de pàgines i blocs en línia.

## Passos i comprovacions

Cada pas és un element de llista que conté un bloc `///> check`. L'argument del bloc és una
expressió de JavaScript que s'avalua contra l'estat del repositori després de cada ordre. Les comprovacions miren l'__estat__ i no les ordres, així que qualsevol camí correcte
compleix el pas (`switch -c` o `checkout -b`, `add .` o `add fitxer`...).

Els passos són __seqüencials i persistents__: només s'avalua el primer pas pendent (i els
següents, si també es compleixen), i un pas completat queda marcat encara que l'estat canvie
després. En completar un pas, es guarda un punt de control: un clic en la icona del pas torna
el repositori a l'estat d'aquell moment.

Els blocs van dins de l'element de la llista, separats per una línia en blanc del text del pas:
sense aquesta línia, el primer bloc es llegeix com a part del text.

- __`///> check | expressió`__: expressió que ha de ser certa per completar el pas.
- __`///# error | expressió # missatge`__: (opcional) error que es comprova mentre el pas és
    l'actual. Si l'expressió és certa, el pas es marca amb una :lucide-circle-x: i no es completa
    fins que es corregeix. El missatge, en Markdown, es mostra davall del pas i en la terminal.
    Un pas pot tindre diversos errors: es mostra el primer que es compleix.

````markdown
1. Integra les branques en `develop` sense fer cap _commit_ de fusió.

    ///> check | merges('develop') === 0 && commits('develop') >= 5

    ///# error | merges('develop') > 0 # La branca `develop` té un _commit_ de fusió: integra les branques amb `git merge --squash`.
````

Si el missatge necessita més d'una línia, el bloc `error` també es pot escriure en la forma
de diverses línies, amb la condició com a argument i el missatge com a contingut:

````markdown
    /// error | merges('develop') > 0
    La branca `develop` té un _commit_ de fusió.

    Integra les branques amb `git merge --squash`.
    ///
````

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
- __Graf__: l'interruptor __Graf__ mostra els _commits_ i les branques del repositori al costat
    de la terminal, que sempre es veu.
- __Pestanyes__: el botó :material-plus: o ++alt+t++ obri una altra terminal sobre els mateixos
    fitxers, per exemple per treballar en un clon i en el repositori original alhora. Cada
    pestanya té el seu directori actual i totes comparteixen l'historial d'ordres. ++alt+1++…++alt+9++
    canvia de pestanya, i ++alt+w++ o `exit` la tanca.

    > Les dreceres de les pestanyes del navegador (++ctrl+t++, ++ctrl+shift+t++, ++ctrl+w++) no
    > es poden utilitzar: el navegador no les passa a la pàgina.
- __Autocompletat__: la tecla ++tab++ completa ordres, branques, fitxers, les opcions llargues de
    les ordres de Git (`--squash`) i les claus de `git config` (`user.name`).
- __Editors__: `nano` i `code` obrin un editor senzill, i `vi` o `vim`, un editor Vim.
- __Paginador__: les eixides llargues (`log`, `diff`) s'obrin en un paginador com `less`.
- __Descàrrega__: el botó de descàrrega genera un `.tgz` amb el repositori i un fitxer
    `<repo>-historial.txt` amb les ordres executades i els passos completats.

## Autenticació amb GitHub

Com en el GitHub real, abans de publicar canvis cal configurar l'accés. La configuració
es manté en totes les terminals del lloc.

| Ordre                                  | Efecte                                                               |
|----------------------------------------|----------------------------------------------------------------------|
| `gh auth login`                        | Inicia sessió i configura les URL __HTTPS__                          |
| `gh auth login --git-protocol ssh`     | Inicia sessió, crea una clau __SSH__ si cal i la registra en GitHub  |
| `gh auth setup-git`                    | Fa que Git use la sessió de `gh` amb les URL HTTPS                   |
| `gh auth status`                       | Mostra la sessió activa                                              |
| `gh auth logout`                       | Tanca la sessió. Les claus SSH registrades continuen funcionant      |
| `ssh-keygen -t ed25519 -C <correu>`    | Crea una parella de claus en `~/.ssh`                                |
| `gh ssh-key add ~/.ssh/id_ed25519.pub` | Registra la clau pública en GitHub (cal haver iniciat sessió)        |
| `ssh -T git@github.com`                | Comprova l'accés per SSH                                             |

`gh auth login` i `ssh-keygen` són interactius, com els reals: els menús es recorren amb les
fletxes i es confirmen amb ++enter++, i ++ctrl+c++ cancel·la. Les claus són simulades.

Només queda configurat el protocol de l'últim `gh auth login`: després d'iniciar sessió amb SSH,
publicar en un remot amb URL HTTPS falla, i a l'inrevés. Per canviar-ho, cal tornar a iniciar sessió o
canviar la URL amb `git remote set-url`.

Sense l'accés configurat:

- `git push` falla amb les URL de GitHub.
- `git clone`, `git fetch` i `git pull` d'un repositori públic funcionen amb HTTPS, però no amb
    SSH. En un repositori privat fallen amb totes dues.
- Les ordres `gh repo` demanen iniciar sessió.

Els remots locals (una ruta a un altre repositori) no necessiten autenticació.

## Ús en un examen

Dins d'un bloc [`/// exam`](exam.md), la pregunta `quiz-git` mostra una terminal en línia.
Vegeu [Pregunta de Git](exam.md#pregunta-de-git).
