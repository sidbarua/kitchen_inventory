export interface DuplicateCandidateGroup {
  normalizedName: string;
  displayName: string;
  rowNumbers: number[];
}

export interface ColumnMappingSummary {
  nameColumn: string | null;
  categoryColumn: string | null;
  statusColumn: string | null;
  primaryLocationColumn: string | null;
  secondaryLocationColumn: string | null;
  extraArtefactColumns: string[];
}

export interface ImportMigrationReport {
  fileName: string;
  fileHash: string;
  sheetName: string;
  totalSourceRows: number;
  successfullyImportedRows: number;
  invalidRowsCount: number;
  duplicateCandidateGroups: DuplicateCandidateGroup[];
  duplicateCandidateRowCount: number;
  missingCategoryRows: number[];
  missingLocationRows: number[];
  recordsRequiringReviewRows: number[];
  ignoredArtefacts: Array<{ rowNumber: number; column: string; value: string }>;
  columnMapping: ColumnMappingSummary;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  fileHash: string;
  sheetName: string;
  importedAt: string;
  report: ImportMigrationReport;
}
