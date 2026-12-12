---
trigger: model_decision
description: Automatizar versionamento SemVer, atualização do CHANGELOG.md, commit no padrão Conventional Commits, criação de tag anotada e push para o GitHub quando o usuário solicitar atualizar a versão, commitar ou publicar uma release do projeto.
---

# Regra de Versionamento e Release (SIG Salvação)

Ao receber uma solicitação para atualizar a versão do projeto, gerar release ou publicar alterações no GitHub, siga exatamente esta sequência:

## 1. Definir a nova versão (SemVer)
- Consulte a versão atual em `js/config.js` (`APP_VERSION`) e a última tag Git (`git tag --sort=-v:refname | Select-Object -First 5`).
- Escolha o incremento conforme [Semantic Versioning](https://semver.org/lang/pt-BR/):
  - **PATCH (`x.y.Z`)**: correções de bugs, ajustes visuais pequenos, refatorações sem novas funcionalidades.
  - **MINOR (`x.Y.0`)**: novas funcionalidades compatíveis com a base atual.
  - **MAJOR (`X.0.0`)**: mudanças incompatíveis no formato de dados ou comportamento estrutural.

## 2. Sincronizar a versão nos arquivos do projeto
Atualize a nova versão em todos os locais onde ela é mantida:
- `js/config.js`: `export const APP_VERSION = "X.Y.Z";`
- `sw.js`: `const CACHE_NAME = "sig-salvacao-vX.Y.Z";`
- `index.html`: `<span class="versao-app version" id="appVersao">vX.Y.Z</span>`
- `README.md`: `Versão atual: **vX.Y.Z**`

## 3. Atualizar o `CHANGELOG.md`
- Adicione uma nova seção **no topo** (logo abaixo do cabeçalho), **preservando integralmente todo o histórico anterior**.
- Siga o formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/):
  ```markdown
  ## [X.Y.Z] - AAAA-MM-DD

  ### Adicionado
  - ...

  ### Alterado
  - ...

  ### Corrigido
  - ...

  ### Removido
  - ...
  ```
- Inclua apenas as subseções aplicáveis às mudanças reais da release.

## 4. Validar antes de commitar
- Execute `node --check` nos arquivos JavaScript modificados.
- Confira `git status` e `git diff --stat` para garantir que nenhum arquivo temporário ou não relacionado será incluído.

## 5. Commit no padrão Conventional Commits
Use o prefixo adequado (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `style:`, `perf:`):
```powershell
git add -A
git commit -m "<tipo>(<escopo-opcional>): <resumo objetivo em português> (vX.Y.Z)"
```
*(Quando houver escopo específico, ex.: `feat(editor): criar e redimensionar polígonos (v1.7.0)` ou `fix(storage): corrigir carregamento automático (v1.6.2)`.)*

## 6. Tag anotada e envio ao GitHub
- Crie uma tag anotada com o prefixo `v`:
  ```powershell
  git tag -a vX.Y.Z -m "Release vX.Y.Z - <resumo curto>"
  ```
- Envie o commit e a tag para `origin main`:
  ```powershell
  git push origin main --follow-tags
  ```

## 7. Resumo final
Informe ao usuário:
- A versão anterior e a nova versão (`vX.Y.Z`).
- O hash do commit e o nome da tag criada.
- A confirmação do `git push origin main --follow-tags`.
