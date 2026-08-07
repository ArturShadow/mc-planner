import { FormEvent, useState } from "react";
import type { ProjectModel, SurvivalType } from "../../models/project.model";
import type { CreateProjectInput, UpdateProjectInput } from "./projects.repository";
import { titleCaseDisplayName } from "../../utils/catalog-display";

interface ProjectsViewProps {
  projects: ProjectModel[];
  isLoading: boolean;
  error: string | null;
  onCreateProject: (input: CreateProjectInput) => Promise<void>;
  onUpdateProject: (projectId: number, input: UpdateProjectInput) => Promise<void>;
  onDeleteProject: (projectId: number) => Promise<void>;
  onOpenProject: (projectId: number) => void;
  onRetry: () => void;
}

export function ProjectsView({ projects, isLoading, error, onCreateProject, onUpdateProject, onDeleteProject, onOpenProject, onRetry }: ProjectsViewProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [survivalType, setSurvivalType] = useState<SurvivalType>("vanilla");
  const [minecraftVersion, setMinecraftVersion] = useState("");
  const [includeVanilla, setIncludeVanilla] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);

  function closeDialog(): void {
    if (isCreating) return;
    setIsDialogOpen(false);
    setProjectName("");
    setSurvivalType("vanilla");
    setMinecraftVersion("");
    setIncludeVanilla(true);
    setCreateError(null);
    setEditingProjectId(null);
  }

  function openCreateDialog(): void {
    setEditingProjectId(null); setProjectName(""); setSurvivalType("vanilla"); setMinecraftVersion("");
    setIncludeVanilla(true); setCreateError(null); setIsDialogOpen(true);
  }

  function openEditDialog(project: ProjectModel): void {
    setEditingProjectId(project.id); setProjectName(project.name); setSurvivalType(project.survivalType);
    setMinecraftVersion(project.minecraftVersion); setIncludeVanilla(project.includeVanilla);
    setCreateError(null); setIsDialogOpen(true);
  }

  async function submitProject(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!projectName.trim()) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      const input = { name: projectName, survivalType, minecraftVersion, includeVanilla: survivalType === "modpack" ? includeVanilla : true };
      if (editingProjectId === null) await onCreateProject(input); else await onUpdateProject(editingProjectId, input);
      setIsDialogOpen(false);
      setProjectName("");
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "Could not create the project.");
    } finally {
      setIsCreating(false);
    }
  }

  async function removeProject(project: ProjectModel): Promise<void> {
    if (!window.confirm(`Delete ${titleCaseDisplayName(project.name)} and all of its planning data?`)) return;
    setDeleteError(null);
    try {
      await onDeleteProject(project.id);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete the project.");
    }
  }

  return (
    <main className="projects-view">
      <header className="projects-view__header">
        <div><p className="projects-view__eyebrow">MC Planner</p><h1 className="projects-view__title">Projects</h1><p className="projects-view__subtitle">Plan your bases, production chains, and multiblock builds.</p></div>
        <button className="button button--primary" type="button" onClick={openCreateDialog}>New project</button>
      </header>

      {isLoading ? <section className="projects-view__message" aria-live="polite">Loading projects…</section> : error || deleteError ? (
        <section className="projects-view__message projects-view__message--error" role="alert"><p>{error ?? deleteError}</p>{error && <button className="button button--secondary" type="button" onClick={onRetry}>Try again</button>}</section>
      ) : projects.length ? (
        <section className="projects-view__grid" aria-label="Projects">{projects.map((project) => (
          <article className="project-card" key={project.id}>
            <button className="project-card__open" type="button" onClick={() => onOpenProject(project.id)}>
              <span className="project-card__icon" aria-hidden="true">◆</span><span className="project-card__body"><strong className="project-card__title">{titleCaseDisplayName(project.name)}</strong><span className="project-card__type">{projectTypeLabel(project.survivalType)}</span><span className="project-card__meta">{project.baseWidthChunks} × {project.baseHeightChunks} chunks{project.minecraftVersion ? ` · ${project.minecraftVersion}` : ""}</span></span><span className="project-card__arrow" aria-hidden="true">→</span>
            </button>
            <button className="project-card__edit" type="button" aria-label={`Edit ${titleCaseDisplayName(project.name)}`} title="Edit project" onClick={() => openEditDialog(project)}><i className="pi pi-pencil" aria-hidden="true" /></button>
            <button className="project-card__delete" type="button" aria-label={`Delete ${titleCaseDisplayName(project.name)}`} title="Delete project" onClick={() => void removeProject(project)}><i className="pi pi-trash" aria-hidden="true" /></button>
          </article>
        ))}</section>
      ) : (
        <section className="projects-view__empty" aria-labelledby="empty-projects-title"><div className="projects-view__empty-icon" aria-hidden="true">◆</div><h2 id="empty-projects-title">Start your first plan</h2><p>Create a project to map out your Minecraft world.</p><button className="button button--primary" type="button" onClick={openCreateDialog}>Create project</button></section>
      )}

      {isDialogOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={closeDialog}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="create-project-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="dialog__header"><div><p className="dialog__eyebrow">{editingProjectId === null ? "New world plan" : "Project settings"}</p><h2 id="create-project-title">{editingProjectId === null ? "Create project" : "Edit project"}</h2></div><button className="dialog__close" type="button" onClick={closeDialog} aria-label="Close dialog">×</button></div>
        <form className="dialog__form project-form" onSubmit={(event) => void submitProject(event)}><label className="field"><span className="field__label">Project name</span><input className="field__input" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="My survival world" autoFocus disabled={isCreating} /></label>
          <label className="field"><span className="field__label">Survival type</span><select className="field__input" value={survivalType} disabled={isCreating} onChange={(event) => setSurvivalType(event.target.value as SurvivalType)}><option value="vanilla">Vanilla</option><option value="technical_vanilla">Technical Vanilla</option><option value="modpack">Modpack</option></select></label>
          <label className="field"><span className="field__label">Minecraft version</span><input className="field__input" value={minecraftVersion} onChange={(event) => setMinecraftVersion(event.target.value)} placeholder="e.g. 1.21.1" disabled={isCreating} /></label>
          {survivalType === "modpack" && <label className="project-form__check"><input type="checkbox" checked={includeVanilla} onChange={(event) => setIncludeVanilla(event.target.checked)} disabled={isCreating} /> Include Vanilla catalog</label>}
          {createError && <p className="dialog__error" role="alert">{createError}</p>}<div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeDialog} disabled={isCreating}>Cancel</button><button className="button button--primary" type="submit" disabled={!projectName.trim() || isCreating}>{isCreating ? "Saving…" : editingProjectId === null ? "Create project" : "Save changes"}</button></div>
        </form>
      </section></div>}
    </main>
  );
}

function projectTypeLabel(type: SurvivalType): string {
  return { vanilla: "Vanilla", technical_vanilla: "Technical Vanilla", modpack: "Modpack" }[type];
}
