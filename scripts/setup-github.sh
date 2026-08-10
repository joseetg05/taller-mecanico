#!/usr/bin/env bash
# Crea el repositorio en GitHub y un tablero de GitHub Projects (v2) con tareas semilla.
# Requisitos: gh CLI autenticado -> gh auth login ; gh auth refresh -s project,repo
set -e

REPO_NAME="taller-mecanico"
PROJECT_TITLE="Taller Mecánico - Kanban"

# 1) Commit inicial
git init -q
git add .
git commit -qm "chore: scaffold monorepo + base limpia de Next.js/PrimeReact" || true
git branch -M main

# 2) Crear el repo (privado) y hacer push
gh repo create "$REPO_NAME" --private --source=. --remote=origin --push
REPO_FULL=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
echo "Repositorio: $REPO_FULL"

# 3) Crear el proyecto (tablero Kanban)
gh project create --owner "@me" --title "$PROJECT_TITLE"
PROJ_NUM=$(gh project list --owner "@me" --format json \
  --jq ".projects[] | select(.title==\"$PROJECT_TITLE\") | .number")
echo "GitHub Project #$PROJ_NUM"

# 4) Crear issues y agregarlas al tablero
crear() {
  URL=$(gh issue create --repo "$REPO_FULL" --title "$1" --body "$2")
  gh project item-add "$PROJ_NUM" --owner "@me" --url "$URL"
  echo "  + $1"
}

crear "Configurar monorepo y herramientas" "Next.js 13 (App Router) + PrimeReact + TypeScript. Workspaces npm. (hecho)"
crear "Depurar la plantilla Sakai" "Quitar demos, uikit, blocks y temas extra; dejar shell de layout, dashboard, login y 404. (hecho)"
crear "Catalogo de pantallas" "data/pantallas.ts con las pantallas por modulo y los helpers pantallasACsv() / csvAPantallas()."
crear "Usuarios: lista (mock localStorage)" "DataTable con acciones editar/estado/eliminar."
crear "Usuarios: registrar/editar (mock)" "Formulario con rol y estado."
crear "Roles/Permisos: lista (mock)" "DataTable con roles y numero de pantallas."
crear "Roles/Permisos: registrar/editar (mock)" "Pantallas guardadas como CSV en un solo campo."
crear "Login mock + guardas por pantalla" "Autenticar contra el mock y restringir acceso segun las pantallas del rol. Hoy /auth/login solo redirige al dashboard."
crear "Backend NestJS: scaffold de la API" "Estructura por modulos, TypeORM, SQL Server."
crear "Entidades TypeORM: Usuarios y Roles" "Mapear a SQL Server y reemplazar el mock por la API."
crear "CI: GitHub Actions (build)" "Workflow basico de instalacion y build."

echo "Listo. Abre el tablero con: gh project view $PROJ_NUM --owner @me --web"
