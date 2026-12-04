## git revert
git config --global user.name "Alumne"
git config --global user.email "alumne@example.com"
git config --global init.defaultBranch main
mkdir rv && cd rv && git init -q
echo "a" > f.txt && git add . && git commit -qm "Inicial"
echo "b" >> f.txt && git commit -qam "B"
echo "c" > g.txt && git add . && git commit -qm "C"
echo "d" > h.txt && git add . && git commit -qm "D"
## Revert simple (obri l'editor)
@editor Revert "D"\n\nDesfà D
git revert HEAD
git log --oneline
ls
## --no-edit
git revert --no-edit HEAD~2
cat f.txt
git log -1
## Rang: del més recent al més antic
echo "e" > e.txt && git add . && git commit -qm "E"
echo "f" > e.txt && git commit -qam "F"
git revert --no-edit HEAD~2..HEAD
git log --oneline -4
ls
## Conflicte, continuar
echo "x" >> f.txt && git commit -qam "X"
git revert --no-edit HEAD~9
git status
echo "a" > f.txt
git add f.txt
git revert --continue
git log --oneline -2
## Conflicte, avortar
echo "y" >> f.txt && git commit -qam "Y"
git revert --no-edit HEAD~1
git revert --abort
git status -s
git log --oneline -1
## Fusió amb -m
git switch -qc tema
echo "t" > t.txt && git add . && git commit -qm "T"
git switch -q main
git merge -q --no-ff --no-edit tema
git revert --no-edit HEAD
git revert --no-edit -m 1 HEAD
ls
git log -1
## Errors
git revert
git revert --continue
git revert -m 1 HEAD~2
git status -s
