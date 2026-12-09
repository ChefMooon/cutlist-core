import { optimizeBoards } from './board.js';
import { optimizeSheets } from './sheet.js';
import type { ProjectMaterialResult, ProjectProblem, ProjectResult } from './types.js';
import { validateProjectProblem } from './validate.js';

export function optimizeProject(problem: ProjectProblem): ProjectResult {
  const inputErrors = validateProjectProblem(problem);
  if (inputErrors.length) {
    return {
      materials: [],
      totalCost: 0,
      warnings: inputErrors.map(error => ({
        code: 'invalid-input',
        message: error.message,
        ...(error.partId ? { partId: error.partId } : {}),
      })),
      verification: { valid: false, errors: inputErrors },
    };
  }

  const materials: ProjectMaterialResult[] = problem.materials.map(material => {
    const nameField = material.name !== undefined ? { name: material.name } : {};
    if (material.kind === 'board') {
      return {
        id: material.id,
        ...nameField,
        kind: 'board',
        result: optimizeBoards(material.problem),
      };
    }
    return {
      id: material.id,
      ...nameField,
      kind: 'sheet',
      result: optimizeSheets(material.problem),
    };
  });

  return {
    materials,
    totalCost: materials.reduce((sum, material) => sum + material.result.totalCost, 0),
    warnings: materials.flatMap(material => material.result.warnings),
    verification: {
      valid: materials.every(material => material.result.verification.valid),
      errors: materials.flatMap(material => material.result.verification.errors),
    },
  };
}
