/**
 * Export CSV lisible directement par Excel / LibreOffice en français :
 * séparateur « ; », virgule décimale, fin de ligne CRLF et BOM UTF-8 (accents corrects).
 */

export type CsvValue = string | number | boolean | Date | null | undefined;

export interface CsvColumn<T> {
    header: string;
    value: (row: T) => CsvValue;
}

const SEPARATOR = ';';
const BOM = '﻿';

/** Formate une valeur pour une cellule (sans les guillemets). */
export function formatCsvValue(value: CsvValue): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(value).replace('.', ',') : '';
    if (typeof value === 'boolean') return value ? 'oui' : 'non';
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return '';
        const p = (n: number) => String(n).padStart(2, '0');
        return `${p(value.getDate())}/${p(value.getMonth() + 1)}/${value.getFullYear()} ${p(value.getHours())}:${p(value.getMinutes())}`;
    }
    // Neutralise les formules (injection CSV) : =, +, -, @, tabulation, retour chariot en tête
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function quote(cell: string): string {
    return /[";\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
    const lines = [
        columns.map((c) => quote(c.header)).join(SEPARATOR),
        ...rows.map((row) => columns.map((c) => quote(formatCsvValue(c.value(row)))).join(SEPARATOR)),
    ];
    return BOM + lines.join('\r\n') + '\r\n';
}

/** Nom de fichier sûr : « suivi-classe-demo-etudiants-2026-12-09.csv ». */
export function csvFilename(...parts: string[]): string {
    const slug = parts
        .join('-')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return `${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
}

export function downloadCsv(filename: string, content: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
